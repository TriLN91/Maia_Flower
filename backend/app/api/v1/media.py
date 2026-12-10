from typing import Annotated

from fastapi import APIRouter, File, Form, Header, Query, Response, UploadFile, status
from sqlalchemy import select

from app.api.deps import CurrentOwner, CurrentStaff, SessionDep
from app.core.errors import NotFoundError
from app.models import MediaAsset
from app.schemas.common import Page
from app.schemas.media import MediaOut, MediaUpdate
from app.services import media

router = APIRouter()


# ---------- Quản trị: thư viện ảnh ----------
@router.get("/admin/media", response_model=Page[MediaOut], tags=["admin: media"])
async def list_media(
    session: SessionDep,
    _: CurrentStaff,
    limit: Annotated[int, Query(ge=1, le=200)] = 60,
    offset: Annotated[int, Query(ge=0)] = 0,
) -> Page[MediaOut]:
    rows, total = await media.list_media(session, limit, offset)
    used = await media.usages(session)
    return Page(
        items=[media.to_out(a, used.get(a.id)) for a in rows],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.post(
    "/admin/media",
    response_model=MediaOut,
    status_code=status.HTTP_201_CREATED,
    tags=["admin: media"],
)
async def upload_media(
    session: SessionDep,
    owner: CurrentOwner,
    file: Annotated[UploadFile, File(description="JPEG, PNG hoặc WebP, tối đa 5 MB")],
    alt: Annotated[str, Form(max_length=300)] = "",
    width: Annotated[int | None, Form()] = None,
    height: Annotated[int | None, Form()] = None,
) -> MediaOut:
    # Đọc tối đa MAX_BYTES + 1 để không nạp file khổng lồ vào bộ nhớ
    data = await file.read(media.MAX_BYTES + 1)
    asset = await media.create_media(
        session,
        data,
        original_name=file.filename,
        alt=alt,
        width=width,
        height=height,
        actor_id=owner.id,
    )
    used = await media.usages(session)
    return media.to_out(asset, used.get(asset.id))


@router.patch("/admin/media/{asset_id}", response_model=MediaOut, tags=["admin: media"])
async def update_media(
    session: SessionDep, _: CurrentOwner, asset_id: int, body: MediaUpdate
) -> MediaOut:
    asset = await media.update_alt(session, asset_id, body.alt)
    used = await media.usages(session)
    return media.to_out(asset, used.get(asset.id))


@router.delete(
    "/admin/media/{asset_id}", status_code=status.HTTP_204_NO_CONTENT, tags=["admin: media"]
)
async def delete_media(session: SessionDep, _: CurrentOwner, asset_id: int) -> None:
    await media.delete_media(session, asset_id)


# ---------- Công khai: phục vụ ảnh ----------
@router.get("/media/{asset_id}", tags=["shop: media"], response_class=Response)
async def serve_media(
    session: SessionDep,
    asset_id: int,
    if_none_match: Annotated[str | None, Header()] = None,
) -> Response:
    row = (
        await session.execute(
            select(MediaAsset.sha256, MediaAsset.content_type).where(MediaAsset.id == asset_id)
        )
    ).first()
    if row is None:
        raise NotFoundError("Image not found", extra={"id": asset_id})
    etag = f'"{row.sha256}"'
    # Nội dung một id không bao giờ đổi (sửa = tải ảnh mới) -> cache vĩnh viễn
    headers = {"Cache-Control": "public, max-age=31536000, immutable", "ETag": etag}
    if if_none_match == etag:
        return Response(status_code=status.HTTP_304_NOT_MODIFIED, headers=headers)
    data = await session.scalar(select(MediaAsset.data).where(MediaAsset.id == asset_id))
    return Response(
        content=data,
        media_type=row.content_type,
        headers={**headers, "X-Content-Type-Options": "nosniff"},
    )
