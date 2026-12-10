"""Thư viện ảnh: kiểm tra, lưu, liệt kê, tìm nơi đang dùng, xóa an toàn."""

import hashlib
from collections import defaultdict
from collections.abc import Sequence

from sqlalchemy import Text, cast, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.errors import AppError, ConflictError, NotFoundError
from app.models import BouquetTemplate, EventPackage, EventService, FlowerType, MediaAsset
from app.schemas.media import MediaOut, MediaUsage

MAX_BYTES = 5 * 1024 * 1024  # trình duyệt đã nén WebP; 5 MB chỉ để chặn file bất thường
PATH = "/api/v1/media/"


def sniff_type(data: bytes) -> str | None:
    """Xác định loại ảnh theo byte đầu file — không tin Content-Type do client gửi.
    Chỉ nhận ảnh raster phổ biến (không SVG: SVG chứa được script)."""
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


def url_for(asset_id: int) -> str:
    return f"{get_settings().public_base_url}{PATH}{asset_id}"


def media_id_of(url: str | None) -> int | None:
    """`.../api/v1/media/12` -> 12 (không phân biệt host: dev và production khác nhau)."""
    if not url or PATH not in url:
        return None
    tail = url.rsplit(PATH, 1)[1]
    return int(tail) if tail.isdigit() else None


async def usages(session: AsyncSession) -> dict[int, list[MediaUsage]]:
    """Ảnh nào đang được mẫu bó / loại hoa / dịch vụ / gói nào dùng."""
    out: dict[int, list[MediaUsage]] = defaultdict(list)
    for model, kind in ((BouquetTemplate, "template"), (FlowerType, "flower_type")):
        rows = await session.execute(
            select(model.id, model.name, model.image_url).where(model.image_url.like(f"%{PATH}%"))
        )
        for rid, name, url in rows:
            if (mid := media_id_of(url)) is not None:
                out[mid].append(MediaUsage(kind=kind, id=rid, name=name))
    for model, kind in ((EventService, "event_service"), (EventPackage, "event_package")):
        rows = await session.execute(
            select(model.id, model.name, model.image_urls).where(
                cast(model.image_urls, Text).like(f"%{PATH}%")
            )
        )
        for rid, name, urls in rows:
            for mid in {media_id_of(u) for u in urls or []} - {None}:
                out[mid].append(MediaUsage(kind=kind, id=rid, name=name))
    return out


def to_out(asset: MediaAsset, used: list[MediaUsage] | None = None) -> MediaOut:
    return MediaOut(
        id=asset.id,
        url=url_for(asset.id),
        content_type=asset.content_type,
        size_bytes=asset.size_bytes,
        width=asset.width,
        height=asset.height,
        original_name=asset.original_name,
        alt=asset.alt,
        created_at=asset.created_at,
        used_by=used or [],
    )


async def list_media(
    session: AsyncSession, limit: int, offset: int
) -> tuple[Sequence[MediaAsset], int]:
    total = await session.scalar(select(func.count()).select_from(MediaAsset)) or 0
    rows = (
        await session.scalars(
            select(MediaAsset).order_by(MediaAsset.id.desc()).limit(limit).offset(offset)
        )
    ).all()
    return rows, total


async def get_media(session: AsyncSession, asset_id: int) -> MediaAsset:
    asset = await session.get(MediaAsset, asset_id)
    if asset is None:
        raise NotFoundError("Image not found", extra={"id": asset_id})
    return asset


async def create_media(
    session: AsyncSession,
    data: bytes,
    *,
    original_name: str | None,
    alt: str,
    width: int | None,
    height: int | None,
    actor_id: int | None,
) -> MediaAsset:
    if not data:
        raise AppError("Empty file", code="EMPTY_FILE")
    if len(data) > MAX_BYTES:
        raise AppError(
            "Image is too large",
            code="FILE_TOO_LARGE",
            status_code=413,
            extra={"max_bytes": MAX_BYTES},
        )
    content_type = sniff_type(data)
    if content_type is None:
        raise AppError("Only JPEG, PNG or WebP images are accepted", code="UNSUPPORTED_IMAGE")
    digest = hashlib.sha256(data).hexdigest()
    existing = await session.scalar(select(MediaAsset).where(MediaAsset.sha256 == digest))
    if existing is not None:
        return existing  # cùng nội dung -> dùng lại, không lưu bản sao
    asset = MediaAsset(
        content_type=content_type,
        data=data,
        size_bytes=len(data),
        width=width if width and 0 < width <= 20_000 else None,
        height=height if height and 0 < height <= 20_000 else None,
        sha256=digest,
        original_name=(original_name or "")[:255] or None,
        alt=alt.strip()[:300],
        created_by_id=actor_id,
    )
    session.add(asset)
    await session.commit()
    await session.refresh(asset)
    return asset


async def update_alt(session: AsyncSession, asset_id: int, alt: str) -> MediaAsset:
    asset = await get_media(session, asset_id)
    asset.alt = alt.strip()
    await session.commit()
    await session.refresh(asset)
    return asset


async def delete_media(session: AsyncSession, asset_id: int) -> None:
    """Chỉ xóa ảnh không còn ai dùng; đang dùng thì trả danh sách nơi dùng để gỡ trước."""
    asset = await get_media(session, asset_id)
    used = (await usages(session)).get(asset_id, [])
    if used:
        raise ConflictError(
            "Image is still in use",
            code="IN_USE",
            extra={"used_by": [u.model_dump() for u in used]},
        )
    await session.delete(asset)
    await session.commit()
