"""Dự án sự kiện: tạo từ báo giá đã chấp nhận, vòng đời, hậu cần, phân công, thanh toán."""

from dataclasses import dataclass
from datetime import datetime
from typing import Literal

from sqlalchemy import and_, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError, ConflictError, NotFoundError
from app.models import (
    EventPayment,
    EventPaymentKind,
    EventProject,
    EventProjectActivity,
    EventStaffAssignment,
    InquiryStatus,
    ProjectStatus,
    QuotationStatus,
    StaffRole,
    StaffUser,
    StockStatus,
)
from app.schemas.events import AssignmentIn, ConvertIn, PaymentIn, ProjectPatch
from app.services.events import inquiries, quotations
from app.services.events.common import apply_patch, ensure_exists, ilike_any, new_code, page

P = ProjectStatus
ACTIVE = {P.CONFIRMED, P.PLANNING, P.PREPARING, P.READY, P.DELIVERING, P.SETUP, P.TEARDOWN}


@dataclass(frozen=True)
class Rule:
    owner_only: bool = False
    needs_stock: bool = False  # phải giữ hoa xong mới được chuyển
    release_stock: bool = False


TRANSITIONS: dict[tuple[ProjectStatus, ProjectStatus], Rule] = {
    (P.CONFIRMED, P.PLANNING): Rule(owner_only=True),
    (P.CONFIRMED, P.PREPARING): Rule(needs_stock=True),
    (P.PLANNING, P.PREPARING): Rule(needs_stock=True),
    (P.PREPARING, P.READY): Rule(),
    (P.READY, P.DELIVERING): Rule(),
    (P.DELIVERING, P.SETUP): Rule(),
    (P.SETUP, P.TEARDOWN): Rule(),  # chỉ khi teardown_required
    (P.SETUP, P.COMPLETED): Rule(),  # chỉ khi không cần tháo dỡ
    (P.TEARDOWN, P.COMPLETED): Rule(),
    # Hủy trước khi hoa rời shop: nhả hoa về đúng lô
    (P.CONFIRMED, P.CANCELLED): Rule(owner_only=True, release_stock=True),
    (P.PLANNING, P.CANCELLED): Rule(owner_only=True, release_stock=True),
    (P.PREPARING, P.CANCELLED): Rule(owner_only=True, release_stock=True),
    (P.READY, P.CANCELLED): Rule(owner_only=True, release_stock=True),
}


def log(
    session: AsyncSession,
    project_id: int,
    kind: str,
    *,
    actor: StaffUser | None = None,
    note: str | None = None,
    data: dict | None = None,
    from_status: str | None = None,
    to_status: str | None = None,
) -> None:
    session.add(
        EventProjectActivity(
            project_id=project_id,
            kind=kind,
            note=note,
            data=data,
            from_status=from_status,
            to_status=to_status,
            actor_id=actor.id if actor else None,
        )
    )


# =====================================================================
# Tiền
# =====================================================================
PaymentState = Literal["unpaid", "partial", "deposit_paid", "paid", "overpaid"]


def amount_paid(project: EventProject) -> int:
    paid = 0
    for p in project.payments:
        paid += -p.amount if p.kind == EventPaymentKind.REFUND else p.amount
    return paid


def payment_state(project: EventProject) -> PaymentState:
    paid = amount_paid(project)
    if paid <= 0:
        return "unpaid"
    if paid > project.total_amount:
        return "overpaid"
    if paid == project.total_amount:
        return "paid"
    if project.deposit_required and paid >= project.deposit_required:
        return "deposit_paid"
    return "partial"


def deposit_satisfied(project: EventProject) -> bool:
    return project.deposit_required == 0 or amount_paid(project) >= project.deposit_required


# =====================================================================
# Đọc
# =====================================================================
async def get_project(session: AsyncSession, project_id: int) -> EventProject:
    project = await session.scalar(
        select(EventProject)
        .where(EventProject.id == project_id)
        .execution_options(populate_existing=True)
    )
    if project is None:
        raise NotFoundError("Event project not found")
    return project


async def lock_project(session: AsyncSession, project_id: int) -> EventProject:
    project = await session.scalar(
        select(EventProject)
        .where(EventProject.id == project_id)
        .with_for_update(of=EventProject)
        .execution_options(populate_existing=True)
    )
    if project is None:
        raise NotFoundError("Event project not found")
    return project


ProjectSort = Literal["event_starts_at", "-event_starts_at", "-created_at"]


async def list_projects(
    session: AsyncSession,
    *,
    status: list[ProjectStatus] | None = None,
    starts_from: datetime | None = None,
    starts_to: datetime | None = None,
    assigned_staff_id: int | None = None,
    q: str | None = None,
    sort: ProjectSort = "event_starts_at",
    limit: int = 20,
    offset: int = 0,
) -> tuple[list[EventProject], int]:
    stmt = select(EventProject)
    if status:
        stmt = stmt.where(EventProject.status.in_(status))
    if starts_from is not None:
        stmt = stmt.where(EventProject.event_starts_at >= starts_from)
    if starts_to is not None:
        stmt = stmt.where(EventProject.event_starts_at < starts_to)
    if assigned_staff_id is not None:
        stmt = stmt.where(
            EventProject.id.in_(
                select(EventStaffAssignment.project_id).where(
                    EventStaffAssignment.staff_id == assigned_staff_id
                )
            )
        )
    search = ilike_any(
        q,
        EventProject.code,
        EventProject.title,
        EventProject.customer_name,
        EventProject.customer_phone,
        EventProject.business_name,
        EventProject.venue_name,
    )
    if search is not None:
        stmt = stmt.where(search)
    order = {
        "event_starts_at": EventProject.event_starts_at.asc(),
        "-event_starts_at": EventProject.event_starts_at.desc(),
        "-created_at": EventProject.created_at.desc(),
    }[sort]
    return await page(session, stmt.order_by(order, EventProject.id), limit, offset)


# =====================================================================
# Tạo từ báo giá
# =====================================================================
async def convert(
    session: AsyncSession, actor: StaffUser, quotation_id: int, data: ConvertIn, now: datetime
) -> EventProject:
    """Chuyển báo giá đã chấp nhận thành dự án. Khóa hồ sơ báo giá + UNIQUE trên phiên bản
    → bấm hai lần / hai người cùng bấm cũng chỉ ra một dự án."""
    quotation = await quotations.lock_quotation(session, quotation_id)
    quotations.ensure_not_converted(await quotations.project_id_for(session, quotation_id))
    version = next((v for v in quotation.versions if v.status == QuotationStatus.ACCEPTED), None)
    if version is None:
        raise AppError(
            "Only an accepted quotation can be converted to a project",
            code="QUOTATION_NOT_ACCEPTED",
            extra={"status": quotation.status.value},
        )
    if version.event_starts_at is None:
        raise AppError("The quotation has no event date", code="EVENT_DATE_REQUIRED")

    project = EventProject(
        code=await new_code(session, EventProject.code, "DA", now),
        quotation_id=quotation.id,
        quotation_version_id=version.id,
        inquiry_id=quotation.inquiry_id,
        status=P.CONFIRMED,
        stock_status=StockStatus.NONE,
        customer_name=version.customer_name,
        customer_phone=version.customer_phone,
        customer_email=version.customer_email,
        business_name=version.business_name,
        title=data.title or version.event_title or f"Sự kiện của {version.customer_name}",
        category_id=version.category_id,
        event_starts_at=version.event_starts_at,
        event_ends_at=version.event_ends_at,
        venue_name=version.venue_name,
        venue_address=version.venue_address,
        contact_person=data.contact_person or version.customer_name,
        contact_phone=data.contact_phone or version.customer_phone,
        teardown_required=data.teardown_required,
        total_amount=version.total,
        deposit_required=version.deposit_amount,
        customer_notes=version.customer_notes,
    )
    session.add(project)
    try:
        await session.flush()
    except IntegrityError:
        await session.rollback()
        raise ConflictError(
            "This quotation was already converted to a project", code="ALREADY_CONVERTED"
        ) from None
    log(
        session,
        project.id,
        "created",
        actor=actor,
        to_status=P.CONFIRMED.value,
        data={"quotation": quotation.number, "version": version.version},
    )
    if quotation.inquiry_id is not None:
        inquiry = await inquiries.lock_inquiry(session, quotation.inquiry_id)
        inquiries.set_status(
            session,
            inquiry,
            InquiryStatus.CONFIRMED,
            actor=actor,
            note=f"Project {project.code} created",
        )
    await session.commit()
    return await get_project(session, project.id)


# =====================================================================
# Cập nhật & vòng đời
# =====================================================================
def _check_windows(p: EventProject) -> None:
    pairs = [
        ("event", p.event_starts_at, p.event_ends_at),
        ("delivery", p.delivery_starts_at, p.delivery_ends_at),
        ("setup", p.setup_starts_at, p.setup_ends_at),
        ("teardown", p.teardown_starts_at, p.teardown_ends_at),
    ]
    for name, start, end in pairs:
        if start is not None and end is not None and end <= start:
            raise AppError(f"{name} end must be after its start", code="INVALID_WINDOW")
    if p.delivery_starts_at and p.delivery_starts_at > p.event_starts_at:
        raise AppError("Delivery must start before the event", code="INVALID_WINDOW")
    if p.setup_ends_at and p.setup_ends_at > p.event_starts_at:
        raise AppError("Setup must finish before the event starts", code="INVALID_WINDOW")
    if p.teardown_starts_at and p.teardown_starts_at < (p.event_ends_at or p.event_starts_at):
        raise AppError("Teardown must start after the event", code="INVALID_WINDOW")


async def update_project(
    session: AsyncSession, actor: StaffUser, project_id: int, data: ProjectPatch
) -> EventProject:
    project = await lock_project(session, project_id)
    if project.status in (P.COMPLETED, P.CANCELLED):
        raise AppError("Closed projects cannot be edited", code="PROJECT_CLOSED")
    changes = data.model_dump(exclude_unset=True)
    if "event_starts_at" in changes and project.stock_status == StockStatus.RESERVED:
        # Lô đã giữ được chọn theo hạn dùng tới giờ sự kiện cũ — đổi giờ phải giữ lại
        raise AppError(
            "Release reserved flowers before moving the event date",
            code="STOCK_RESERVED",
        )
    apply_patch(project, changes, required={"title", "event_starts_at", "teardown_required"})
    _check_windows(project)
    if changes:
        log(session, project.id, "updated", actor=actor, data={"fields": sorted(changes)})
    await session.commit()
    return await get_project(session, project_id)


async def transition(
    session: AsyncSession,
    actor: StaffUser,
    project_id: int,
    to: ProjectStatus,
    note: str | None,
) -> EventProject:
    from app.services.events import stock  # tránh vòng import

    project = await lock_project(session, project_id)
    rule = TRANSITIONS.get((project.status, to))
    if rule is None:
        allowed = sorted(t.value for (f, t) in TRANSITIONS if f == project.status)
        raise AppError(
            f"Cannot change project from {project.status.value} to {to.value}",
            code="INVALID_TRANSITION",
            extra={"from": project.status.value, "allowed": allowed},
        )
    if rule.owner_only and actor.role != StaffRole.OWNER:
        raise AppError("Owner permission required", code="FORBIDDEN", status_code=403)
    if (project.status, to) == (P.SETUP, P.TEARDOWN) and not project.teardown_required:
        raise AppError("This project has no teardown", code="NO_TEARDOWN")
    if (project.status, to) == (P.SETUP, P.COMPLETED) and project.teardown_required:
        raise AppError("Finish teardown before completing", code="TEARDOWN_REQUIRED")
    if rule.needs_stock and project.stock_status != StockStatus.RESERVED:
        if await stock.has_flower_requirements(session, project):
            raise AppError(
                "Reserve the flowers for this project before preparing",
                code="STOCK_NOT_RESERVED",
            )
    if rule.release_stock and project.stock_status == StockStatus.RESERVED:
        await stock.release_allocations(session, project, actor, reason=f"Project {to.value}")
    if to == P.CANCELLED:
        project.cancelled_reason = note
    log(
        session,
        project.id,
        "status",
        actor=actor,
        note=note,
        from_status=project.status.value,
        to_status=to.value,
    )
    project.status = to
    if project.inquiry_id is not None and to in (P.COMPLETED, P.CANCELLED):
        inquiry = await inquiries.lock_inquiry(session, project.inquiry_id)
        inquiries.set_status(
            session,
            inquiry,
            InquiryStatus.COMPLETED if to == P.COMPLETED else InquiryStatus.CANCELLED,
            actor=actor,
            note=f"Project {project.code} {to.value}",
        )
    await session.commit()
    return await get_project(session, project_id)


# =====================================================================
# Phân công (chặn trùng lịch)
# =====================================================================
async def add_assignment(
    session: AsyncSession, actor: StaffUser, project_id: int, data: AssignmentIn
) -> EventStaffAssignment:
    project = await lock_project(session, project_id)
    if project.status not in ACTIVE:
        raise AppError("Project is closed", code="PROJECT_CLOSED")
    # Khóa dòng nhân viên: hai lần phân công cùng người chạy lần lượt -> kiểm tra trùng chính xác
    staff = await session.scalar(
        select(StaffUser).where(StaffUser.id == data.staff_id).with_for_update(of=StaffUser)
    )
    if staff is None:
        raise NotFoundError("Staff member not found")
    if not staff.is_active:
        raise AppError("Staff member is inactive", code="INACTIVE_STAFF")
    clashes = (
        await session.execute(
            select(EventStaffAssignment, EventProject.code)
            .join(EventProject, EventProject.id == EventStaffAssignment.project_id)
            .where(
                EventStaffAssignment.staff_id == data.staff_id,
                EventProject.status.in_(ACTIVE),
                and_(
                    EventStaffAssignment.starts_at < data.ends_at,
                    EventStaffAssignment.ends_at > data.starts_at,
                ),
            )
        )
    ).all()
    if clashes:
        raise ConflictError(
            "Staff member is already assigned at that time",
            code="STAFF_CONFLICT",
            extra={
                "conflicts": [
                    {
                        "project": code,
                        "starts_at": a.starts_at.isoformat(),
                        "ends_at": a.ends_at.isoformat(),
                    }
                    for a, code in clashes
                ]
            },
        )
    assignment = EventStaffAssignment(project_id=project.id, **data.model_dump())
    session.add(assignment)
    await session.flush()
    log(
        session,
        project.id,
        "staff",
        actor=actor,
        data={"assigned": data.staff_id, "role": data.role},
    )
    await session.commit()
    await session.refresh(assignment)
    return assignment


async def remove_assignment(
    session: AsyncSession, actor: StaffUser, project_id: int, assignment_id: int
) -> None:
    project = await lock_project(session, project_id)
    assignment = await session.get(EventStaffAssignment, assignment_id)
    if assignment is None or assignment.project_id != project.id:
        raise NotFoundError("Assignment not found")
    log(session, project.id, "staff", actor=actor, data={"removed": assignment.staff_id})
    await session.delete(assignment)
    await session.commit()


# =====================================================================
# Thanh toán (đặt cọc / tất toán / hoàn tiền)
# =====================================================================
async def record_payment(
    session: AsyncSession, actor: StaffUser, project_id: int, data: PaymentIn, now: datetime
) -> EventProject:
    project = await lock_project(session, project_id)
    if data.kind == EventPaymentKind.REFUND and data.amount > amount_paid(project):
        raise AppError("Refund exceeds the amount paid", code="REFUND_TOO_LARGE")
    if data.kind != EventPaymentKind.REFUND and project.status == P.CANCELLED:
        raise AppError("Project is cancelled", code="PROJECT_CLOSED")
    payment = EventPayment(
        project_id=project.id,
        kind=data.kind,
        amount=data.amount,
        method=data.method,
        reference=data.reference,
        received_at=data.received_at or now,
        note=data.note,
        recorded_by_id=actor.id,
    )
    session.add(payment)
    log(
        session,
        project.id,
        "payment",
        actor=actor,
        data={"kind": data.kind.value, "amount": data.amount, "method": data.method},
    )
    await session.commit()
    return await get_project(session, project_id)


async def history(session: AsyncSession, project_id: int) -> list[EventProjectActivity]:
    await get_project(session, project_id)
    return list(
        (
            await session.scalars(
                select(EventProjectActivity)
                .where(EventProjectActivity.project_id == project_id)
                .order_by(EventProjectActivity.id)
            )
        ).all()
    )


async def add_note(
    session: AsyncSession, actor: StaffUser, project_id: int, note: str
) -> EventProjectActivity:
    await ensure_exists(session, EventProject, project_id, "Event project")
    activity = EventProjectActivity(
        project_id=project_id, kind="note", note=note, actor_id=actor.id
    )
    session.add(activity)
    await session.commit()
    await session.refresh(activity)
    return activity
