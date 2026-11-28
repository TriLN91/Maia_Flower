"""Yêu cầu tư vấn sự kiện (lead): khách gửi không cần tài khoản, chủ shop xử lý.

Yêu cầu KHÔNG giữ hoa, KHÔNG phải booking. Trạng thái `quotation_sent`, `confirmed`,
`completed` do hệ thống đặt khi gửi báo giá / tạo dự án / hoàn thành dự án.
"""

from datetime import date, datetime
from typing import Literal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError, NotFoundError
from app.models import (
    EventCategory,
    EventInquiry,
    EventInquiryActivity,
    EventPackage,
    EventService,
    InquiryStatus,
    StaffUser,
)
from app.schemas.events import InquiryAdminCreate, InquiryCreate, InquiryUpdate
from app.services.events.common import (
    apply_patch,
    ensure_exists,
    ilike_any,
    new_code,
    new_token,
    page,
)

S = InquiryStatus

# Bước chuyển nhân viên được làm bằng tay
MANUAL: dict[InquiryStatus, set[InquiryStatus]] = {
    S.NEW: {S.CONTACTED, S.CONSULTATION, S.REJECTED, S.CANCELLED, S.ARCHIVED},
    S.CONTACTED: {S.CONSULTATION, S.NEGOTIATION, S.REJECTED, S.CANCELLED, S.ARCHIVED},
    S.CONSULTATION: {S.CONTACTED, S.NEGOTIATION, S.REJECTED, S.CANCELLED, S.ARCHIVED},
    S.QUOTATION_SENT: {S.NEGOTIATION, S.REJECTED, S.CANCELLED},
    S.NEGOTIATION: {S.CONSULTATION, S.REJECTED, S.CANCELLED},
    S.CONFIRMED: set(),  # đi theo dự án (hoàn thành / hủy dự án)
    S.COMPLETED: {S.ARCHIVED},
    # Mở lại yêu cầu đã từ chối / hủy (khách quay lại)
    S.REJECTED: {S.CONTACTED, S.ARCHIVED},
    S.CANCELLED: {S.CONTACTED, S.ARCHIVED},
    S.ARCHIVED: set(),
}
# Không lập báo giá cho yêu cầu ở các trạng thái này
CLOSED = {S.CONFIRMED, S.COMPLETED, S.REJECTED, S.CANCELLED, S.ARCHIVED}
# Gửi báo giá thì đẩy yêu cầu sang quotation_sent nếu đang ở các bước trước
BEFORE_QUOTE = {S.NEW, S.CONTACTED, S.CONSULTATION, S.NEGOTIATION}


def log(
    session: AsyncSession,
    inquiry_id: int,
    kind: str,
    *,
    actor: StaffUser | None = None,
    note: str | None = None,
    data: dict | None = None,
    from_status: str | None = None,
    to_status: str | None = None,
) -> None:
    session.add(
        EventInquiryActivity(
            inquiry_id=inquiry_id,
            kind=kind,
            note=note,
            data=data,
            from_status=from_status,
            to_status=to_status,
            actor_id=actor.id if actor else None,
        )
    )


def set_status(
    session: AsyncSession,
    inquiry: EventInquiry,
    to: InquiryStatus,
    *,
    actor: StaffUser | None = None,
    note: str | None = None,
) -> None:
    """Đổi trạng thái + ghi lịch sử (không kiểm tra quy tắc — dùng cho bước hệ thống)."""
    if inquiry.status == to:
        return
    log(
        session,
        inquiry.id,
        "status",
        actor=actor,
        note=note,
        from_status=inquiry.status.value,
        to_status=to.value,
    )
    inquiry.status = to


async def _validate_refs(session: AsyncSession, data) -> None:
    fields = data.model_dump(exclude_unset=True)
    if fields.get("category_id") is not None:
        cat = await ensure_exists(session, EventCategory, fields["category_id"], "Event category")
        if not cat.is_active:
            raise AppError("Event category is inactive", code="INACTIVE_CATEGORY")
    if fields.get("package_id") is not None:
        pkg = await ensure_exists(session, EventPackage, fields["package_id"], "Event package")
        if not pkg.is_active:
            raise AppError("Event package is not available", code="INACTIVE_PACKAGE")
    ids = set(fields.get("requested_service_ids") or [])
    if ids:
        found = set(
            await session.scalars(
                select(EventService.id).where(
                    EventService.id.in_(ids), EventService.is_active.is_(True)
                )
            )
        )
        if missing := sorted(ids - found):
            raise AppError(
                "Unknown services requested",
                code="UNKNOWN_SERVICE",
                extra={"service_ids": missing},
            )


def _check_event_date(event_date: date | None, today: date) -> None:
    if event_date is not None and event_date < today:
        raise AppError("Event date is in the past", code="EVENT_DATE_PAST")


async def create_inquiry(
    session: AsyncSession,
    data: InquiryCreate | InquiryAdminCreate,
    now: datetime,
    today: date,
    actor: StaffUser | None = None,
) -> EventInquiry:
    await _validate_refs(session, data)
    _check_event_date(data.event_date, today)
    values = data.model_dump(exclude={"website", "source"}, exclude_none=True)
    inquiry = EventInquiry(
        **values,
        code=await new_code(session, EventInquiry.code, "EV", now),
        tracking_token=new_token(),
        status=S.NEW,
        source=getattr(data, "source", "web"),
        assigned_to_id=None,
    )
    session.add(inquiry)
    await session.flush()
    log(session, inquiry.id, "created", actor=actor, to_status=S.NEW.value)
    await session.commit()
    return await get_inquiry(session, inquiry.id)


async def get_inquiry(session: AsyncSession, inquiry_id: int) -> EventInquiry:
    inquiry = await session.scalar(
        select(EventInquiry)
        .where(EventInquiry.id == inquiry_id)
        .execution_options(populate_existing=True)
    )
    if inquiry is None:
        raise NotFoundError("Inquiry not found")
    return inquiry


async def lock_inquiry(session: AsyncSession, inquiry_id: int) -> EventInquiry:
    inquiry = await session.scalar(
        select(EventInquiry)
        .where(EventInquiry.id == inquiry_id)
        .with_for_update(of=EventInquiry)
        .execution_options(populate_existing=True)
    )
    if inquiry is None:
        raise NotFoundError("Inquiry not found")
    return inquiry


async def get_by_token(session: AsyncSession, token: str) -> EventInquiry:
    inquiry = await session.scalar(select(EventInquiry).where(EventInquiry.tracking_token == token))
    if inquiry is None:
        raise NotFoundError("Inquiry not found")
    return inquiry


InquirySort = Literal["-created_at", "created_at", "event_date", "-event_date"]


async def list_inquiries(
    session: AsyncSession,
    *,
    status: list[InquiryStatus] | None = None,
    category_id: int | None = None,
    assigned_to_id: int | None = None,
    event_from: date | None = None,
    event_to: date | None = None,
    q: str | None = None,
    sort: InquirySort = "-created_at",
    limit: int = 20,
    offset: int = 0,
) -> tuple[list[EventInquiry], int]:
    stmt = select(EventInquiry)
    if status:
        stmt = stmt.where(EventInquiry.status.in_(status))
    if category_id is not None:
        stmt = stmt.where(EventInquiry.category_id == category_id)
    if assigned_to_id is not None:
        stmt = stmt.where(EventInquiry.assigned_to_id == assigned_to_id)
    if event_from is not None:
        stmt = stmt.where(EventInquiry.event_date >= event_from)
    if event_to is not None:
        stmt = stmt.where(EventInquiry.event_date <= event_to)
    search = ilike_any(
        q,
        EventInquiry.code,
        EventInquiry.customer_name,
        EventInquiry.customer_phone,
        EventInquiry.customer_email,
        EventInquiry.business_name,
        EventInquiry.venue_name,
    )
    if search is not None:
        stmt = stmt.where(search)
    order = {
        "-created_at": (EventInquiry.created_at.desc(),),
        "created_at": (EventInquiry.created_at.asc(),),
        "event_date": (EventInquiry.event_date.asc().nulls_last(),),
        "-event_date": (EventInquiry.event_date.desc().nulls_last(),),
    }[sort]
    return await page(session, stmt.order_by(*order, EventInquiry.id), limit, offset)


async def update_inquiry(
    session: AsyncSession, actor: StaffUser, inquiry_id: int, data: InquiryUpdate, today: date
) -> EventInquiry:
    inquiry = await lock_inquiry(session, inquiry_id)
    if inquiry.status == S.ARCHIVED:
        raise AppError("Archived inquiries cannot be edited", code="INQUIRY_ARCHIVED")
    changes = data.model_dump(exclude_unset=True)
    await _validate_refs(session, data)
    if "event_date" in changes:
        _check_event_date(changes["event_date"], today)
    apply_patch(
        inquiry,
        changes,
        required={
            "customer_name",
            "customer_phone",
            "contact_preference",
            "requested_service_ids",
            "reference_image_urls",
        },
    )
    if (
        inquiry.budget_min is not None
        and inquiry.budget_max is not None
        and inquiry.budget_max < inquiry.budget_min
    ):
        raise AppError("budget_max must be >= budget_min", code="INVALID_BUDGET")
    if changes:
        log(session, inquiry.id, "updated", actor=actor, data={"fields": sorted(changes)})
    await session.commit()
    return await get_inquiry(session, inquiry_id)


async def change_status(
    session: AsyncSession,
    actor: StaffUser,
    inquiry_id: int,
    to: InquiryStatus,
    note: str | None,
) -> EventInquiry:
    inquiry = await lock_inquiry(session, inquiry_id)
    allowed = MANUAL.get(inquiry.status, set())
    if to not in allowed:
        raise AppError(
            f"Cannot change inquiry from {inquiry.status.value} to {to.value}",
            code="INVALID_TRANSITION",
            extra={"from": inquiry.status.value, "allowed": sorted(s.value for s in allowed)},
        )
    set_status(session, inquiry, to, actor=actor, note=note)
    await session.commit()
    return await get_inquiry(session, inquiry_id)


async def assign(
    session: AsyncSession, actor: StaffUser, inquiry_id: int, staff_id: int | None
) -> EventInquiry:
    inquiry = await lock_inquiry(session, inquiry_id)
    if staff_id is not None:
        staff = await ensure_exists(session, StaffUser, staff_id, "Staff member")
        if not staff.is_active:
            raise AppError("Staff member is inactive", code="INACTIVE_STAFF")
    log(
        session,
        inquiry.id,
        "assigned",
        actor=actor,
        data={"from": inquiry.assigned_to_id, "to": staff_id},
    )
    inquiry.assigned_to_id = staff_id
    await session.commit()
    return await get_inquiry(session, inquiry_id)


async def add_note(
    session: AsyncSession, actor: StaffUser, inquiry_id: int, note: str
) -> EventInquiryActivity:
    await get_inquiry(session, inquiry_id)
    activity = EventInquiryActivity(
        inquiry_id=inquiry_id, kind="note", note=note, actor_id=actor.id
    )
    session.add(activity)
    await session.commit()
    await session.refresh(activity)
    return activity


async def history(session: AsyncSession, inquiry_id: int) -> list[EventInquiryActivity]:
    await get_inquiry(session, inquiry_id)
    return list(
        (
            await session.scalars(
                select(EventInquiryActivity)
                .where(EventInquiryActivity.inquiry_id == inquiry_id)
                .order_by(EventInquiryActivity.id)
            )
        ).all()
    )
