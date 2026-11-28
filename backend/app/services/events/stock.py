"""Giữ hoa cho dự án sự kiện — dùng CHUNG sổ kho và FEFO với đơn lẻ.

Chính sách (xem docs/EVENTS.md):
1. Yêu cầu tư vấn và báo giá KHÔNG giữ hoa.
2. Chỉ dự án (báo giá đã chấp nhận + đã chuyển thành dự án) ở trạng thái confirmed / planning /
   preparing mới được giữ.
3. Phải đủ tiền cọc (`deposit_required`), trừ khi chủ shop chủ động bỏ qua (ghi lịch sử).
4. Chỉ giữ trong `EVENT_RESERVE_WINDOW_DAYS` ngày trước giờ bắt đầu: hoa mau hỏng, giữ quá sớm
   vừa khóa hàng của khách lẻ vừa không còn tươi tới ngày sự kiện.
5. Lô được chọn phải còn hạn tới khi sự kiện kết thúc; all-or-nothing — thiếu một loại thì
   không giữ gì và trả về danh sách cần nhập thêm.
6. Mọi thay đổi tồn kho đi qua `apply_movement` (RESERVE / RELEASE có `event_project_id`),
   khóa lô theo đúng thứ tự (flower_type_id, expected_expiry_at, id) như checkout → không bán
   trùng, không deadlock với đơn lẻ.
"""

from collections import defaultdict
from datetime import datetime, timedelta

from sqlalchemy import delete, func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.errors import AppError
from app.models import (
    Batch,
    EventAllocation,
    EventLineFlower,
    EventProject,
    EventQuotationLine,
    FlowerType,
    MovementType,
    ProjectStatus,
    StaffUser,
    StockStatus,
)
from app.schemas.events import FlowerRequirementOut, RequirementsOut
from app.services.events import projects
from app.services.inventory import apply_movement
from app.services.reservations import _lock_sellable_batches, _raise_if_short, sellable_filter

RESERVABLE = {ProjectStatus.CONFIRMED, ProjectStatus.PLANNING, ProjectStatus.PREPARING}
# Hoa đã rời shop / đã dùng -> không nhả về kho nữa
RELEASABLE = RESERVABLE | {ProjectStatus.READY}
DEFAULT_EVENT_HOURS = 6


def deliver_by(project: EventProject) -> datetime:
    """Hoa phải còn tươi tới lúc sự kiện kết thúc."""
    return project.event_ends_at or project.event_starts_at + timedelta(hours=DEFAULT_EVENT_HOURS)


async def required_stems(session: AsyncSession, project: EventProject) -> dict[int, int]:
    rows = (
        await session.execute(
            select(
                EventLineFlower.flower_type_id,
                func.sum(EventLineFlower.stems_per_unit * EventQuotationLine.quantity),
            )
            .join(EventQuotationLine, EventQuotationLine.id == EventLineFlower.line_id)
            .where(EventQuotationLine.version_id == project.quotation_version_id)
            .group_by(EventLineFlower.flower_type_id)
        )
    ).all()
    return {fid: int(total) for fid, total in rows}


async def has_flower_requirements(session: AsyncSession, project: EventProject) -> bool:
    return bool(await required_stems(session, project))


async def reserved_stems(session: AsyncSession, project_id: int) -> dict[int, int]:
    rows = (
        await session.execute(
            select(EventAllocation.flower_type_id, func.sum(EventAllocation.quantity))
            .where(EventAllocation.project_id == project_id)
            .group_by(EventAllocation.flower_type_id)
        )
    ).all()
    return {fid: int(total) for fid, total in rows}


def _blockers(project: EventProject, now: datetime) -> list[str]:
    out = []
    if project.status not in RESERVABLE:
        out.append(f"PROJECT_{project.status.value.upper()}")
    if project.stock_status == StockStatus.RESERVED:
        out.append("ALREADY_RESERVED")
    if not projects.deposit_satisfied(project):
        out.append("DEPOSIT_REQUIRED")
    window = timedelta(days=get_settings().event_reserve_window_days)
    if project.event_starts_at - now > window:
        out.append("RESERVE_TOO_EARLY")
    if project.event_starts_at <= now:
        out.append("EVENT_STARTED")
    return out


async def requirements(session: AsyncSession, project_id: int, now: datetime) -> RequirementsOut:
    project = await projects.get_project(session, project_id)
    need = await required_stems(session, project)
    have = await reserved_stems(session, project_id)
    by = deliver_by(project)
    fids = sorted(set(need) | set(have))
    available = (
        dict(
            (
                await session.execute(
                    select(Batch.flower_type_id, func.sum(Batch.quantity_available))
                    .where(Batch.flower_type_id.in_(fids), *sellable_filter(by))
                    .group_by(Batch.flower_type_id)
                )
            ).all()
        )
        if fids
        else {}
    )
    names = (
        dict(
            (
                await session.execute(
                    select(FlowerType.id, FlowerType.name).where(FlowerType.id.in_(fids))
                )
            ).all()
        )
        if fids
        else {}
    )
    lines = []
    for fid in fids:
        required, reserved = need.get(fid, 0), have.get(fid, 0)
        still = max(0, required - reserved)
        avail = int(available.get(fid) or 0)
        lines.append(
            FlowerRequirementOut(
                flower_type_id=fid,
                name=names.get(fid, "?"),
                required=required,
                reserved=reserved,
                still_needed=still,
                available_fresh=avail,
                shortage=max(0, still - avail),
            )
        )
    blockers = _blockers(project, now)
    if not need:
        blockers.append("NO_FLOWER_REQUIREMENTS")
    if any(line.shortage for line in lines):
        blockers.append("OUT_OF_STOCK")
    return RequirementsOut(
        project_id=project.id,
        deliver_by=by,
        stock_status=project.stock_status,
        lines=lines,
        can_reserve=not blockers,
        blockers=blockers,
    )


async def reserve(
    session: AsyncSession,
    actor: StaffUser,
    project_id: int,
    now: datetime,
    *,
    override_deposit: bool = False,
    note: str | None = None,
) -> EventProject:
    project = await projects.lock_project(session, project_id)
    blockers = [
        b for b in _blockers(project, now) if not (override_deposit and b == "DEPOSIT_REQUIRED")
    ]
    if blockers:
        raise AppError(
            "Flowers cannot be reserved for this project now",
            code=blockers[0],
            status_code=409,
            extra={"blockers": blockers},
        )
    demand = await required_stems(session, project)
    if not demand:
        raise AppError("The accepted quotation has no flower lines", code="NO_FLOWER_REQUIREMENTS")

    by = deliver_by(project)
    grouped = await _lock_sellable_batches(session, sorted(demand), by)
    await _raise_if_short(session, demand, grouped)  # OUT_OF_STOCK + danh sách thiếu
    taken: list[tuple[Batch, int]] = []
    for fid, need in sorted(demand.items()):
        for batch in grouped[fid]:  # đã sắp FEFO
            if need == 0:
                break
            qty = min(need, batch.quantity_available)
            taken.append((batch, qty))
            need -= qty
    for batch, qty in taken:
        session.add(
            EventAllocation(
                project_id=project.id,
                batch_id=batch.id,
                flower_type_id=batch.flower_type_id,
                quantity=qty,
            )
        )
        await apply_movement(
            session,
            batch,
            MovementType.RESERVE,
            -qty,
            reason=f"Event {project.code}",
            actor=actor,
            event_project_id=project.id,
        )
    project.stock_status = StockStatus.RESERVED
    projects.log(
        session,
        project.id,
        "stock",
        actor=actor,
        note=note,
        data={
            "action": "reserve",
            "stems": dict(sorted((str(k), v) for k, v in demand.items())),
            "override_deposit": override_deposit and not projects.deposit_satisfied(project),
        },
    )
    await session.commit()
    return await projects.get_project(session, project_id)


async def release_allocations(
    session: AsyncSession, project: EventProject, actor: StaffUser | None, reason: str
) -> int:
    """Trả hoa về đúng lô đã lấy (RELEASE) và xóa phân bổ. Caller đã khóa dự án. KHÔNG commit."""
    allocations = (
        await session.scalars(
            select(EventAllocation).where(EventAllocation.project_id == project.id)
        )
    ).all()
    per_batch: dict[int, int] = defaultdict(int)
    for a in allocations:
        per_batch[a.batch_id] += a.quantity
    if per_batch:
        batches = (
            await session.scalars(
                select(Batch)
                .where(Batch.id.in_(per_batch))
                .order_by(Batch.flower_type_id, Batch.expected_expiry_at, Batch.id)
                .with_for_update(of=Batch)
                .execution_options(populate_existing=True)
            )
        ).all()
        for batch in batches:
            await apply_movement(
                session,
                batch,
                MovementType.RELEASE,
                per_batch[batch.id],
                reason=f"Release event {project.code}: {reason}",
                actor=actor,
                event_project_id=project.id,
            )
        await session.execute(
            delete(EventAllocation).where(EventAllocation.project_id == project.id)
        )
    project.stock_status = StockStatus.RELEASED
    projects.log(
        session,
        project.id,
        "stock",
        actor=actor,
        note=reason,
        data={"action": "release", "stems": sum(per_batch.values())},
    )
    return sum(per_batch.values())


async def release(
    session: AsyncSession, actor: StaffUser, project_id: int, reason: str
) -> EventProject:
    project = await projects.lock_project(session, project_id)
    if project.stock_status != StockStatus.RESERVED:
        raise AppError("No flowers are reserved for this project", code="NOT_RESERVED")
    if project.status not in RELEASABLE:
        raise AppError(
            "Flowers have already left the shop for this project",
            code="STOCK_IN_USE",
            extra={"status": project.status.value},
        )
    await release_allocations(session, project, actor, reason)
    await session.commit()
    return await projects.get_project(session, project_id)


async def list_allocations(session: AsyncSession, project_id: int) -> list[EventAllocation]:
    await projects.get_project(session, project_id)
    return list(
        (
            await session.scalars(
                select(EventAllocation)
                .where(EventAllocation.project_id == project_id)
                .order_by(EventAllocation.flower_type_id, EventAllocation.id)
            )
        ).all()
    )


async def upcoming_unreserved_demand(
    session: AsyncSession, start: datetime, end: datetime
) -> dict[int, int]:
    """Số cành các dự án SẮP diễn ra trong [start, end) cần nhưng chưa giữ — dùng cho gợi ý
    nhập hàng (sự kiện là nhu cầu đã biết, không nằm trong dự báo bán lẻ)."""
    rows = (
        await session.execute(
            select(
                EventLineFlower.flower_type_id,
                func.sum(EventLineFlower.stems_per_unit * EventQuotationLine.quantity),
            )
            .join(EventQuotationLine, EventQuotationLine.id == EventLineFlower.line_id)
            .join(
                EventProject,
                EventProject.quotation_version_id == EventQuotationLine.version_id,
            )
            .where(
                EventProject.status.in_(RESERVABLE),
                EventProject.stock_status != StockStatus.RESERVED,
                EventProject.event_starts_at >= start,
                EventProject.event_starts_at < end,
            )
            .group_by(EventLineFlower.flower_type_id)
        )
    ).all()
    return {fid: int(total) for fid, total in rows}
