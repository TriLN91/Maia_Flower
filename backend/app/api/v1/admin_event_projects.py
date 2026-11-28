"""Dự án sự kiện.

- Chủ shop: toàn quyền, thấy cả tiền.
- Thợ bó / giao hàng: xem thông tin vận hành (không có giá, thanh toán, ghi chú nội bộ),
  xem danh sách hoa cần chuẩn bị, chuyển các bước chuẩn bị → giao → dựng → hoàn thành.
"""

from datetime import date, datetime, time, timedelta
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.api.deps import CurrentOwner, CurrentStaff, SessionDep
from app.models import (
    EventAllocation,
    EventProject,
    EventProjectActivity,
    EventStaffAssignment,
    ProjectStatus,
    StaffRole,
)
from app.schemas.common import Page
from app.schemas.events import (
    ActivityOut,
    AllocationOut,
    AssignmentIn,
    AssignmentOut,
    NoteIn,
    PaymentIn,
    ProjectAdminOut,
    ProjectOpsOut,
    ProjectPatch,
    ProjectStatusIn,
    ProjectSummaryOut,
    ReleaseIn,
    RequirementsOut,
    ReserveIn,
)
from app.services.delivery_slots import shop_tz
from app.services.events import projects, stock
from app.services.inventory import utcnow

router = APIRouter(prefix="/admin/events/projects", tags=["admin: event projects"])
Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0)]


def project_admin_out(project: EventProject) -> ProjectAdminOut:
    paid = projects.amount_paid(project)
    return ProjectAdminOut.model_validate(project).model_copy(
        update={
            "amount_paid": paid,
            "balance_due": max(0, project.total_amount - paid),
            "payment_state": projects.payment_state(project),
        }
    )


def _out(project: EventProject, is_owner: bool) -> ProjectAdminOut | ProjectOpsOut:
    return project_admin_out(project) if is_owner else ProjectOpsOut.model_validate(project)


@router.get("", response_model=Page[ProjectSummaryOut])
async def list_projects(
    session: SessionDep,
    user: CurrentStaff,
    status_: Annotated[list[ProjectStatus] | None, Query(alias="status")] = None,
    date_from: Annotated[date | None, Query(description="Ngày sự kiện từ (giờ VN)")] = None,
    date_to: Annotated[date | None, Query(description="Ngày sự kiện đến hết ngày (giờ VN)")] = None,
    mine: Annotated[bool, Query(description="Chỉ dự án mình được phân công")] = False,
    q: Annotated[str | None, Query(max_length=100)] = None,
    sort: projects.ProjectSort = "event_starts_at",
    limit: Limit = 20,
    offset: Offset = 0,
) -> Page[ProjectSummaryOut]:
    tz = shop_tz()
    items, total = await projects.list_projects(
        session,
        status=status_,
        starts_from=datetime.combine(date_from, time.min, tzinfo=tz) if date_from else None,
        starts_to=datetime.combine(date_to, time.min, tzinfo=tz) + timedelta(days=1)
        if date_to
        else None,
        assigned_staff_id=user.id if mine else None,
        q=q,
        sort=sort,
        limit=limit,
        offset=offset,
    )
    is_owner = user.role == StaffRole.OWNER
    return Page(
        items=[
            ProjectSummaryOut(
                id=p.id,
                code=p.code,
                status=p.status,
                stock_status=p.stock_status,
                title=p.title,
                customer_name=p.customer_name,
                event_starts_at=p.event_starts_at,
                venue_name=p.venue_name,
                total_amount=p.total_amount if is_owner else None,
                payment_state=projects.payment_state(p) if is_owner else None,
            )
            for p in items
        ],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/{project_id}", response_model=ProjectAdminOut | ProjectOpsOut)
async def get_project(
    session: SessionDep, user: CurrentStaff, project_id: int
) -> ProjectAdminOut | ProjectOpsOut:
    """Chủ shop nhận bản đầy đủ; thợ nhận bản vận hành (không có tiền / ghi chú nội bộ)."""
    project = await projects.get_project(session, project_id)
    return _out(project, user.role == StaffRole.OWNER)


@router.patch("/{project_id}", response_model=ProjectAdminOut)
async def update_project(
    session: SessionDep, owner: CurrentOwner, project_id: int, body: ProjectPatch
) -> ProjectAdminOut:
    """Hậu cần (giờ giao, dựng, tháo dỡ, vận chuyển), liên hệ, ghi chú."""
    return project_admin_out(await projects.update_project(session, owner, project_id, body))


@router.post("/{project_id}/status", response_model=ProjectAdminOut | ProjectOpsOut)
async def change_status(
    session: SessionDep, user: CurrentStaff, project_id: int, body: ProjectStatusIn
) -> ProjectAdminOut | ProjectOpsOut:
    """confirmed → planning → preparing → ready → delivering → setup → (teardown) → completed.
    Hủy (chủ shop) trước khi hoa rời shop sẽ tự nhả hoa về kho."""
    project = await projects.transition(session, user, project_id, body.to_status, body.note)
    return _out(project, user.role == StaffRole.OWNER)


@router.get("/{project_id}/history", response_model=list[ActivityOut])
async def history(
    session: SessionDep, _: CurrentOwner, project_id: int
) -> list[EventProjectActivity]:
    return await projects.history(session, project_id)


@router.post("/{project_id}/notes", response_model=ActivityOut, status_code=status.HTTP_201_CREATED)
async def add_note(
    session: SessionDep, owner: CurrentOwner, project_id: int, body: NoteIn
) -> EventProjectActivity:
    return await projects.add_note(session, owner, project_id, body.note)


# ---------- Phân công ----------
@router.post(
    "/{project_id}/assignments",
    response_model=AssignmentOut,
    status_code=status.HTTP_201_CREATED,
)
async def add_assignment(
    session: SessionDep, owner: CurrentOwner, project_id: int, body: AssignmentIn
) -> EventStaffAssignment:
    """409 STAFF_CONFLICT nếu người đó đã được phân công trùng giờ ở dự án khác."""
    return await projects.add_assignment(session, owner, project_id, body)


@router.delete("/{project_id}/assignments/{assignment_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_assignment(
    session: SessionDep, owner: CurrentOwner, project_id: int, assignment_id: int
) -> None:
    await projects.remove_assignment(session, owner, project_id, assignment_id)


# ---------- Thanh toán ----------
@router.post(
    "/{project_id}/payments", response_model=ProjectAdminOut, status_code=status.HTTP_201_CREATED
)
async def record_payment(
    session: SessionDep, owner: CurrentOwner, project_id: int, body: PaymentIn
) -> ProjectAdminOut:
    """Ghi nhận tiền cọc / tất toán / hoàn tiền (chuyển khoản, tiền mặt…)."""
    project = await projects.record_payment(session, owner, project_id, body, utcnow())
    return project_admin_out(project)


# ---------- Hoa ----------
@router.get("/{project_id}/stock", response_model=RequirementsOut)
async def stock_requirements(
    session: SessionDep, _: CurrentStaff, project_id: int
) -> RequirementsOut:
    """Cần bao nhiêu cành mỗi loại, đã giữ bao nhiêu, kho còn bao nhiêu cành tươi tới hết
    sự kiện, thiếu bao nhiêu (cần nhập) và các lý do chưa giữ được."""
    return await stock.requirements(session, project_id, utcnow())


@router.get("/{project_id}/stock/allocations", response_model=list[AllocationOut])
async def stock_allocations(
    session: SessionDep, _: CurrentStaff, project_id: int
) -> list[EventAllocation]:
    """Lấy hoa từ lô nào (để thợ chuẩn bị)."""
    return await stock.list_allocations(session, project_id)


@router.post("/{project_id}/stock/reserve", response_model=ProjectAdminOut)
async def reserve_stock(
    session: SessionDep, owner: CurrentOwner, project_id: int, body: ReserveIn
) -> ProjectAdminOut:
    """Giữ hoa (FEFO, all-or-nothing) qua sổ kho. Cần đủ cọc (trừ khi `override_deposit`)
    và trong cửa sổ N ngày trước sự kiện."""
    project = await stock.reserve(
        session,
        owner,
        project_id,
        utcnow(),
        override_deposit=body.override_deposit,
        note=body.note,
    )
    return project_admin_out(project)


@router.post("/{project_id}/stock/release", response_model=ProjectAdminOut)
async def release_stock(
    session: SessionDep, owner: CurrentOwner, project_id: int, body: ReleaseIn
) -> ProjectAdminOut:
    """Trả hoa đã giữ về đúng các lô (vd. dời ngày sự kiện)."""
    return project_admin_out(await stock.release(session, owner, project_id, body.reason))
