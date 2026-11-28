"""Báo giá sự kiện có phiên bản.

- Mỗi hồ sơ (`EventQuotation`) có nhiều phiên bản; chỉ phiên bản mới nhất ở trạng thái
  `draft` được sửa. Gửi rồi là cố định — muốn đổi thì `revise` tạo phiên bản mới, phiên bản cũ
  chuyển `revised` và vẫn được lưu nguyên vẹn.
- Tổng tiền luôn do server tính lại từ các dòng (không nhận tổng từ client).
- Báo giá không giữ hoa. Chấp nhận báo giá cũng chưa giữ hoa — xem `stock.py`.
"""

from datetime import date, datetime, time, timedelta
from typing import Literal

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import get_settings
from app.core.errors import AppError, ConflictError, NotFoundError
from app.models import (
    BouquetTemplate,
    EventCategory,
    EventLineFlower,
    EventPackage,
    EventProject,
    EventQuotation,
    EventQuotationLine,
    EventQuotationVersion,
    EventService,
    FlowerType,
    InquiryStatus,
    LineKind,
    QuotationStatus,
    StaffUser,
)
from app.schemas.events import LineIn, LinePatch, QuotationCreate, VersionPatch
from app.services.delivery_slots import shop_tz
from app.services.events import inquiries
from app.services.events.common import apply_patch, ensure_exists, ilike_any, new_code, new_token

Q = QuotationStatus
OPEN_FOR_DECISION = {Q.SENT, Q.VIEWED}

# Trường header được chép khi tạo phiên bản mới
_HEADER = (
    "customer_name",
    "customer_phone",
    "customer_email",
    "business_name",
    "event_title",
    "category_id",
    "event_starts_at",
    "event_ends_at",
    "venue_name",
    "venue_address",
    "discount_amount",
    "tax_pct",
    "deposit_pct",
    "payment_terms",
    "valid_until",
    "conditions",
    "customer_notes",
    "internal_notes",
)


# =====================================================================
# Tính tiền
# =====================================================================
def _round_pct(amount: int, pct: int) -> int:
    """Làm tròn nửa lên tới đồng (số nguyên, không dùng float)."""
    return (amount * pct + 50) // 100


def recalc(version: EventQuotationVersion) -> None:
    for line in version.lines:
        line.line_total = line.quantity * line.unit_price
    version.subtotal = sum(line.line_total for line in version.lines)
    if version.discount_amount > version.subtotal:
        raise AppError(
            "Discount cannot exceed the subtotal",
            code="DISCOUNT_TOO_LARGE",
            extra={"subtotal": version.subtotal, "discount_amount": version.discount_amount},
        )
    version.tax_amount = _round_pct(version.subtotal - version.discount_amount, version.tax_pct)
    version.total = version.subtotal - version.discount_amount + version.tax_amount
    version.deposit_amount = _round_pct(version.total, version.deposit_pct)


# =====================================================================
# Dòng báo giá
# =====================================================================
async def _build_line(session: AsyncSession, data: LineIn, position: int) -> EventQuotationLine:
    if data.service_id is not None:
        await ensure_exists(session, EventService, data.service_id, "Event service")
    flowers = data.flowers
    if data.template_id is not None:
        template = await session.scalar(
            select(BouquetTemplate).where(BouquetTemplate.id == data.template_id)
        )
        if template is None:
            raise NotFoundError("Bouquet template not found", extra={"id": data.template_id})
        if flowers is None:
            await session.refresh(template, ["items"])
            flowers = [
                {"flower_type_id": i.flower_type_id, "stems_per_unit": i.quantity}
                for i in template.items
            ]
    flower_rows = [f if isinstance(f, dict) else f.model_dump() for f in flowers or []]
    if flower_rows:
        ids = {f["flower_type_id"] for f in flower_rows}
        found = set(await session.scalars(select(FlowerType.id).where(FlowerType.id.in_(ids))))
        if missing := sorted(ids - found):
            raise AppError(
                "Unknown flower types", code="UNKNOWN_FLOWER_TYPE", extra={"ids": missing}
            )
    return EventQuotationLine(
        position=position,
        kind=data.kind,
        description=data.description,
        area=data.area,
        service_id=data.service_id,
        template_id=data.template_id,
        quantity=data.quantity,
        unit_label=data.unit_label,
        unit_price=data.unit_price,
        line_total=data.quantity * data.unit_price,
        note=data.note,
        flowers=[EventLineFlower(**f) for f in flower_rows],
    )


async def _lines_from_package(session: AsyncSession, package_id: int) -> list[LineIn]:
    package = await ensure_exists(session, EventPackage, package_id, "Event package")
    out: list[LineIn] = []
    for item in package.items:
        unit_price = 0
        kind = LineKind.SERVICE
        if item.template_id is not None:
            template = await session.get(BouquetTemplate, item.template_id)
            unit_price = template.price if template else 0
            kind = LineKind.ARRANGEMENT
        elif item.service_id is not None:
            service = await session.get(EventService, item.service_id)
            unit_price = (service.starting_price or 0) if service else 0
        out.append(
            LineIn(
                kind=kind,
                description=item.description,
                area=item.area,
                service_id=item.service_id,
                template_id=item.template_id,
                quantity=item.quantity,
                unit_label=item.unit_label,
                unit_price=unit_price,
                note="Tùy chọn" if item.is_optional else None,
            )
        )
    return out


# =====================================================================
# Đọc
# =====================================================================
async def get_quotation(session: AsyncSession, quotation_id: int) -> EventQuotation:
    quotation = await session.scalar(
        select(EventQuotation)
        .where(EventQuotation.id == quotation_id)
        .execution_options(populate_existing=True)
    )
    if quotation is None:
        raise NotFoundError("Quotation not found")
    return quotation


async def lock_quotation(session: AsyncSession, quotation_id: int) -> EventQuotation:
    quotation = await session.scalar(
        select(EventQuotation)
        .where(EventQuotation.id == quotation_id)
        .with_for_update(of=EventQuotation)
        .execution_options(populate_existing=True)
    )
    if quotation is None:
        raise NotFoundError("Quotation not found")
    return quotation


def latest(quotation: EventQuotation) -> EventQuotationVersion:
    return max(quotation.versions, key=lambda v: v.version)


def _draft(quotation: EventQuotation) -> EventQuotationVersion:
    version = latest(quotation)
    if version.status != Q.DRAFT:
        raise AppError(
            "Only a draft version can be edited — revise the quotation to change it",
            code="QUOTATION_LOCKED",
            extra={"version": version.version, "status": version.status.value},
        )
    return version


async def project_id_for(session: AsyncSession, quotation_id: int) -> int | None:
    return await session.scalar(
        select(EventProject.id).where(EventProject.quotation_id == quotation_id)
    )


QuotationSort = Literal["-created_at", "created_at", "event_starts_at"]


async def list_quotations(
    session: AsyncSession,
    *,
    status: list[QuotationStatus] | None = None,
    inquiry_id: int | None = None,
    q: str | None = None,
    sort: QuotationSort = "-created_at",
    limit: int = 20,
    offset: int = 0,
) -> tuple[list[tuple[EventQuotation, EventQuotationVersion]], int]:
    from sqlalchemy import func

    cond = [EventQuotationVersion.version == EventQuotation.current_version]
    if status:
        cond.append(EventQuotation.status.in_(status))
    if inquiry_id is not None:
        cond.append(EventQuotation.inquiry_id == inquiry_id)
    search = ilike_any(
        q,
        EventQuotation.number,
        EventQuotationVersion.customer_name,
        EventQuotationVersion.customer_phone,
        EventQuotationVersion.business_name,
        EventQuotationVersion.event_title,
    )
    if search is not None:
        cond.append(search)
    base = (
        select(EventQuotation, EventQuotationVersion)
        .join(EventQuotationVersion, EventQuotationVersion.quotation_id == EventQuotation.id)
        .where(*cond)
    )
    total = await session.scalar(select(func.count()).select_from(base.subquery()))
    order = {
        "-created_at": EventQuotation.created_at.desc(),
        "created_at": EventQuotation.created_at.asc(),
        "event_starts_at": EventQuotationVersion.event_starts_at.asc().nulls_last(),
    }[sort]
    rows = (
        await session.execute(base.order_by(order, EventQuotation.id).limit(limit).offset(offset))
    ).all()
    return [(qt, v) for qt, v in rows], total or 0


# =====================================================================
# Ghi
# =====================================================================
async def create_quotation(
    session: AsyncSession, actor: StaffUser, data: QuotationCreate, now: datetime
) -> EventQuotation:
    header = data.model_dump(
        exclude={"inquiry_id", "package_id", "lines", "customer_name", "customer_phone"},
        exclude_none=True,
    )
    inquiry = None
    if data.inquiry_id is not None:
        inquiry = await inquiries.lock_inquiry(session, data.inquiry_id)
        if inquiry.status in inquiries.CLOSED:
            raise AppError(
                f"Inquiry is {inquiry.status.value} — reopen it before quoting",
                code="INQUIRY_CLOSED",
            )
        starts = None
        if inquiry.event_date is not None:
            starts = datetime.combine(
                inquiry.event_date, inquiry.event_time or time(9), tzinfo=shop_tz()
            )
        defaults = {
            "customer_email": inquiry.customer_email,
            "business_name": inquiry.business_name,
            "category_id": inquiry.category_id,
            "event_starts_at": starts,
            "venue_name": inquiry.venue_name,
            "venue_address": inquiry.venue_address,
        }
        header = {**{k: v for k, v in defaults.items() if v is not None}, **header}
    name = data.customer_name or (inquiry.customer_name if inquiry else None)
    phone = data.customer_phone or (inquiry.customer_phone if inquiry else None)
    if not name or not phone:
        raise AppError(
            "customer_name and customer_phone are required without an inquiry",
            code="CUSTOMER_REQUIRED",
        )
    if header.get("category_id") is not None:
        await ensure_exists(session, EventCategory, header["category_id"], "Event category")
    _check_window(header.get("event_starts_at"), header.get("event_ends_at"))

    lines_in = list(data.lines)
    if data.package_id is not None:
        lines_in = await _lines_from_package(session, data.package_id) + lines_in
    lines = [await _build_line(session, line, i) for i, line in enumerate(lines_in)]

    version = EventQuotationVersion(
        version=1,
        status=Q.DRAFT,
        customer_name=name,
        customer_phone=phone,
        created_by_id=actor.id,
        **header,
        lines=lines,
    )
    version.discount_amount = version.discount_amount or 0
    version.tax_pct = version.tax_pct or 0
    version.deposit_pct = version.deposit_pct or 0
    recalc(version)
    quotation = EventQuotation(
        number=await new_code(session, EventQuotation.number, "BG", now),
        inquiry_id=inquiry.id if inquiry else None,
        status=Q.DRAFT,
        current_version=1,
        created_by_id=actor.id,
        versions=[version],
    )
    session.add(quotation)
    await session.flush()
    if inquiry is not None:
        inquiries.log(
            session,
            inquiry.id,
            "quotation",
            actor=actor,
            note=f"Created quotation {quotation.number}",
            data={"quotation_id": quotation.id},
        )
    await session.commit()
    return await get_quotation(session, quotation.id)


def _check_window(starts: datetime | None, ends: datetime | None) -> None:
    if starts is not None and ends is not None and ends <= starts:
        raise AppError("event_ends_at must be after event_starts_at", code="INVALID_EVENT_WINDOW")


async def update_draft(
    session: AsyncSession, quotation_id: int, data: VersionPatch
) -> EventQuotation:
    quotation = await lock_quotation(session, quotation_id)
    version = _draft(quotation)
    changes = data.model_dump(exclude_unset=True)
    if changes.get("category_id") is not None:
        await ensure_exists(session, EventCategory, changes["category_id"], "Event category")
    apply_patch(
        version,
        changes,
        required={"customer_name", "customer_phone", "discount_amount", "tax_pct", "deposit_pct"},
    )
    _check_window(version.event_starts_at, version.event_ends_at)
    recalc(version)
    await session.commit()
    return await get_quotation(session, quotation_id)


async def replace_lines(
    session: AsyncSession, quotation_id: int, lines: list[LineIn]
) -> EventQuotation:
    quotation = await lock_quotation(session, quotation_id)
    version = _draft(quotation)
    new_lines = [await _build_line(session, line, i) for i, line in enumerate(lines)]
    version.lines.clear()
    await session.flush()
    version.lines.extend(new_lines)
    recalc(version)
    await session.commit()
    return await get_quotation(session, quotation_id)


async def add_line(session: AsyncSession, quotation_id: int, line: LineIn) -> EventQuotation:
    quotation = await lock_quotation(session, quotation_id)
    version = _draft(quotation)
    position = max((ln.position for ln in version.lines), default=-1) + 1
    version.lines.append(await _build_line(session, line, position))
    recalc(version)
    await session.commit()
    return await get_quotation(session, quotation_id)


def _find_line(version: EventQuotationVersion, line_id: int) -> EventQuotationLine:
    for line in version.lines:
        if line.id == line_id:
            return line
    raise NotFoundError("Quotation line not found in the draft version")


async def update_line(
    session: AsyncSession, quotation_id: int, line_id: int, data: LinePatch
) -> EventQuotation:
    quotation = await lock_quotation(session, quotation_id)
    version = _draft(quotation)
    line = _find_line(version, line_id)
    changes = data.model_dump(exclude_unset=True)
    flowers = changes.pop("flowers", None)
    apply_patch(line, changes, required={"kind", "description", "quantity", "unit_price"})
    if flowers is not None:
        ids = [f["flower_type_id"] for f in flowers]
        if len(ids) != len(set(ids)):
            raise AppError("Each flower type may appear only once per line", code="DUPLICATE")
        found = set(await session.scalars(select(FlowerType.id).where(FlowerType.id.in_(ids))))
        if missing := sorted(set(ids) - found):
            raise AppError(
                "Unknown flower types", code="UNKNOWN_FLOWER_TYPE", extra={"ids": missing}
            )
        line.flowers.clear()
        await session.flush()
        line.flowers.extend(EventLineFlower(**f) for f in flowers)
    recalc(version)
    await session.commit()
    return await get_quotation(session, quotation_id)


async def delete_line(session: AsyncSession, quotation_id: int, line_id: int) -> EventQuotation:
    quotation = await lock_quotation(session, quotation_id)
    version = _draft(quotation)
    version.lines.remove(_find_line(version, line_id))
    recalc(version)
    await session.commit()
    return await get_quotation(session, quotation_id)


async def send(
    session: AsyncSession,
    actor: StaffUser,
    quotation_id: int,
    valid_until: date | None,
    today: date,
    now: datetime,
) -> EventQuotation:
    quotation = await lock_quotation(session, quotation_id)
    version = _draft(quotation)
    if not version.lines:
        raise AppError("Add at least one line before sending", code="QUOTATION_EMPTY")
    if version.event_starts_at is None:
        raise AppError("Set the event date/time before sending", code="EVENT_DATE_REQUIRED")
    if version.event_starts_at <= now:
        raise AppError("Event date is in the past", code="EVENT_DATE_PAST")
    valid = (
        valid_until
        or version.valid_until
        or today + timedelta(days=get_settings().event_quote_valid_days)
    )
    if valid < today:
        raise AppError("valid_until is in the past", code="INVALID_VALID_UNTIL")
    recalc(version)
    version.valid_until = valid
    version.status = Q.SENT
    version.sent_at = now
    version.public_token = new_token()
    quotation.status = Q.SENT
    if quotation.inquiry_id is not None:
        inquiry = await inquiries.lock_inquiry(session, quotation.inquiry_id)
        if inquiry.status in inquiries.BEFORE_QUOTE:
            inquiries.set_status(
                session,
                inquiry,
                InquiryStatus.QUOTATION_SENT,
                actor=actor,
                note=f"Sent {quotation.number} v{version.version}",
            )
    await session.commit()
    return await get_quotation(session, quotation_id)


async def revise(session: AsyncSession, actor: StaffUser, quotation_id: int) -> EventQuotation:
    """Tạo phiên bản nháp mới từ phiên bản mới nhất. Phiên bản cũ được giữ nguyên nội dung."""
    quotation = await lock_quotation(session, quotation_id)
    current = latest(quotation)
    if current.status == Q.DRAFT:
        raise AppError("The latest version is still a draft — edit it", code="ALREADY_DRAFT")
    if current.status == Q.ACCEPTED:
        raise AppError(
            "An accepted quotation cannot be revised — it is the signed agreement",
            code="QUOTATION_ACCEPTED",
        )
    if current.status in OPEN_FOR_DECISION:
        current.status = Q.REVISED
    new = EventQuotationVersion(
        quotation_id=quotation.id,
        version=current.version + 1,
        status=Q.DRAFT,
        created_by_id=actor.id,
        valid_until=None,
        **{f: getattr(current, f) for f in _HEADER if f != "valid_until"},
        lines=[
            EventQuotationLine(
                position=ln.position,
                kind=ln.kind,
                description=ln.description,
                area=ln.area,
                service_id=ln.service_id,
                template_id=ln.template_id,
                quantity=ln.quantity,
                unit_label=ln.unit_label,
                unit_price=ln.unit_price,
                line_total=ln.line_total,
                note=ln.note,
                flowers=[
                    EventLineFlower(
                        flower_type_id=f.flower_type_id, stems_per_unit=f.stems_per_unit
                    )
                    for f in ln.flowers
                ],
            )
            for ln in current.lines
        ],
    )
    recalc(new)
    session.add(new)
    quotation.current_version = new.version
    quotation.status = Q.DRAFT
    if quotation.inquiry_id is not None:
        inquiry = await inquiries.lock_inquiry(session, quotation.inquiry_id)
        if inquiry.status == InquiryStatus.QUOTATION_SENT:
            inquiries.set_status(
                session, inquiry, InquiryStatus.NEGOTIATION, actor=actor, note="Quotation revised"
            )
    await session.commit()
    return await get_quotation(session, quotation_id)


def _expire_if_due(quotation: EventQuotation, version: EventQuotationVersion, today: date) -> bool:
    if version.status in OPEN_FOR_DECISION and version.valid_until and version.valid_until < today:
        version.status = Q.EXPIRED
        if version.version == quotation.current_version:
            quotation.status = Q.EXPIRED
        return True
    return False


async def _decide(
    session: AsyncSession,
    quotation_id: int,
    version_no: int | None,
    accept: bool,
    note: str | None,
    actor: StaffUser | None,
    today: date,
    now: datetime,
) -> EventQuotation:
    quotation = await lock_quotation(session, quotation_id)
    version = latest(quotation)
    if version_no is not None and version.version != version_no:
        raise AppError(
            "This quotation has been replaced by a newer version", code="QUOTATION_SUPERSEDED"
        )
    if _expire_if_due(quotation, version, today):
        await session.commit()
        raise AppError("This quotation has expired", code="QUOTATION_EXPIRED")
    if version.status not in OPEN_FOR_DECISION:
        raise AppError(
            f"Quotation is {version.status.value} and cannot be "
            + ("accepted" if accept else "rejected"),
            code="INVALID_TRANSITION",
        )
    version.status = Q.ACCEPTED if accept else Q.REJECTED
    version.decided_at = now
    version.decision_note = note
    quotation.status = version.status
    if quotation.inquiry_id is not None:
        inquiries.log(
            session,
            quotation.inquiry_id,
            "quotation",
            actor=actor,
            note=f"{quotation.number} v{version.version} "
            + ("accepted" if accept else "rejected")
            + (" by customer" if actor is None else ""),
            data={"quotation_id": quotation.id, "note": note},
        )
    await session.commit()
    return await get_quotation(session, quotation_id)


async def accept(session, quotation_id, note, actor, today, now) -> EventQuotation:
    return await _decide(session, quotation_id, None, True, note, actor, today, now)


async def reject(session, quotation_id, note, actor, today, now) -> EventQuotation:
    return await _decide(session, quotation_id, None, False, note, actor, today, now)


# ---------------------------------------------------------------- khách (qua link)
async def version_by_token(session: AsyncSession, token: str) -> EventQuotationVersion:
    version = await session.scalar(
        select(EventQuotationVersion).where(EventQuotationVersion.public_token == token)
    )
    if version is None:
        raise NotFoundError("Quotation not found")
    return version


async def view_public(
    session: AsyncSession, token: str, today: date, now: datetime
) -> tuple[EventQuotation, EventQuotationVersion]:
    version = await version_by_token(session, token)
    version_id, quotation_id = version.id, version.quotation_id
    quotation = await lock_quotation(session, quotation_id)
    version = next(v for v in quotation.versions if v.id == version_id)
    changed = _expire_if_due(quotation, version, today)
    if version.status == Q.SENT and version.version == quotation.current_version:
        version.status = Q.VIEWED
        version.viewed_at = now
        quotation.status = Q.VIEWED
        changed = True
    if changed:
        await session.commit()
    else:
        await session.rollback()
    # Nạp lại sau commit/rollback (object đã bị expire, async không tự lazy-load được)
    quotation = await get_quotation(session, quotation_id)
    return quotation, next(v for v in quotation.versions if v.id == version_id)


async def decide_public(
    session: AsyncSession, token: str, accept_: bool, note: str | None, today: date, now: datetime
) -> EventQuotation:
    version = await version_by_token(session, token)
    return await _decide(
        session, version.quotation_id, version.version, accept_, note, None, today, now
    )


async def expire_overdue(session: AsyncSession, today: date) -> int:
    """Job: đánh dấu hết hạn các báo giá đã gửi mà quá `valid_until`."""
    ids = (
        await session.scalars(
            select(EventQuotationVersion.quotation_id).where(
                EventQuotationVersion.status.in_(OPEN_FOR_DECISION),
                EventQuotationVersion.valid_until < today,
            )
        )
    ).all()
    count = 0
    for qid in set(ids):
        quotation = await lock_quotation(session, qid)
        for version in quotation.versions:
            count += _expire_if_due(quotation, version, today)
        await session.commit()
    return count


def ensure_not_converted(project_id: int | None) -> None:
    if project_id is not None:
        raise ConflictError(
            "This quotation was already converted to a project",
            code="ALREADY_CONVERTED",
            extra={"project_id": project_id},
        )
