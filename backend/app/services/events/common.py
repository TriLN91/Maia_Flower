"""Tiện ích dùng chung cho mảng sự kiện."""

import secrets
from datetime import datetime
from typing import Any

from sqlalchemy import Select, func, or_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError, ConflictError, NotFoundError
from app.services.checkout import CODE_ALPHABET
from app.services.delivery_slots import shop_tz


def apply_patch(obj: Any, changes: dict[str, Any], required: set[str]) -> None:
    """Gán các trường PATCH; chặn gửi null cho trường bắt buộc."""
    for field, value in changes.items():
        if value is None and field in required:
            raise AppError(f"Field '{field}' cannot be null", code="NULL_NOT_ALLOWED")
        setattr(obj, field, value)


async def commit_unique(session: AsyncSession, what: str) -> None:
    try:
        await session.commit()
    except IntegrityError:
        await session.rollback()
        raise ConflictError(f"{what} already exists", code="DUPLICATE") from None


async def new_code(session: AsyncSession, column, prefix: str, now: datetime) -> str:
    """Mã dễ đọc qua điện thoại: EV-261129-7K2Q (yêu cầu), BG-… (báo giá), DA-… (dự án)."""
    day = now.astimezone(shop_tz()).strftime("%y%m%d")
    for _ in range(10):
        code = f"{prefix}-{day}-" + "".join(secrets.choice(CODE_ALPHABET) for _ in range(4))
        if await session.scalar(select(func.count()).where(column == code)) == 0:
            return code
    raise ConflictError("Could not allocate a code, please retry", code="RETRY")


def new_token() -> str:
    return secrets.token_urlsafe(32)


async def ensure_exists(session: AsyncSession, model, obj_id: int | None, label: str):
    if obj_id is None:
        return None
    obj = await session.get(model, obj_id, populate_existing=True)
    if obj is None:
        raise NotFoundError(f"{label} not found", extra={"id": obj_id})
    return obj


async def page(session: AsyncSession, stmt: Select, limit: int, offset: int) -> tuple[list, int]:
    """Trả về (một trang, tổng số dòng khớp điều kiện)."""
    total = await session.scalar(select(func.count()).select_from(stmt.order_by(None).subquery()))
    rows = (await session.scalars(stmt.limit(limit).offset(offset))).unique().all()
    return list(rows), total or 0


def ilike_any(q: str | None, *columns):
    """Điều kiện tìm kiếm không phân biệt hoa thường trên nhiều cột (None nếu q rỗng)."""
    if not q or not q.strip():
        return None
    pattern = "%" + q.strip().replace("\\", "\\\\").replace("%", r"\%").replace("_", r"\_") + "%"
    return or_(*(c.ilike(pattern, escape="\\") for c in columns))
