"""Yêu cầu tư vấn & báo giá sự kiện — chỉ chủ shop (dữ liệu khách hàng, ngân sách, giá)."""

from datetime import date
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.api.deps import CurrentOwner, SessionDep
from app.api.v1.admin_event_projects import project_admin_out
from app.models import EventInquiry, EventInquiryActivity, InquiryStatus, QuotationStatus
from app.schemas.common import Page
from app.schemas.events import (
    ActivityOut,
    AssignIn,
    ConvertIn,
    DecisionIn,
    InquiryAdminCreate,
    InquiryAdminOut,
    InquiryStatusIn,
    InquirySummaryOut,
    InquiryUpdate,
    LineIn,
    LinePatch,
    LinesReplace,
    NoteIn,
    ProjectAdminOut,
    QuotationCreate,
    QuotationOut,
    QuotationSummaryOut,
    SendIn,
    VersionPatch,
)
from app.services.events import inquiries, projects, quotations
from app.services.forecasting import local_today
from app.services.inventory import utcnow

router = APIRouter(prefix="/admin/events")
Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0)]
Search = Annotated[str | None, Query(max_length=100)]


def _today() -> date:
    return local_today(utcnow())


# =====================================================================
# Yêu cầu tư vấn
# =====================================================================
@router.get("/inquiries", response_model=Page[InquirySummaryOut], tags=["admin: event inquiries"])
async def list_inquiries(
    session: SessionDep,
    _: CurrentOwner,
    status_: Annotated[list[InquiryStatus] | None, Query(alias="status")] = None,
    category_id: int | None = None,
    assigned_to_id: int | None = None,
    event_from: date | None = None,
    event_to: date | None = None,
    q: Search = None,
    sort: inquiries.InquirySort = "-created_at",
    limit: Limit = 20,
    offset: Offset = 0,
) -> Page[InquirySummaryOut]:
    """Lọc theo trạng thái (lặp `status=` cho nhiều giá trị), danh mục, người phụ trách,
    khoảng ngày sự kiện; tìm theo mã / tên / SĐT / email / doanh nghiệp / địa điểm."""
    items, total = await inquiries.list_inquiries(
        session,
        status=status_,
        category_id=category_id,
        assigned_to_id=assigned_to_id,
        event_from=event_from,
        event_to=event_to,
        q=q,
        sort=sort,
        limit=limit,
        offset=offset,
    )
    return Page(
        items=[InquirySummaryOut.model_validate(x) for x in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.post(
    "/inquiries",
    response_model=InquiryAdminOut,
    status_code=status.HTTP_201_CREATED,
    tags=["admin: event inquiries"],
)
async def create_inquiry(
    session: SessionDep, owner: CurrentOwner, body: InquiryAdminCreate
) -> EventInquiry:
    """Nhập yêu cầu nhận qua điện thoại / Zalo / tại shop."""
    return await inquiries.create_inquiry(session, body, utcnow(), _today(), actor=owner)


@router.get(
    "/inquiries/{inquiry_id}", response_model=InquiryAdminOut, tags=["admin: event inquiries"]
)
async def get_inquiry(session: SessionDep, _: CurrentOwner, inquiry_id: int) -> EventInquiry:
    return await inquiries.get_inquiry(session, inquiry_id)


@router.patch(
    "/inquiries/{inquiry_id}", response_model=InquiryAdminOut, tags=["admin: event inquiries"]
)
async def update_inquiry(
    session: SessionDep, owner: CurrentOwner, inquiry_id: int, body: InquiryUpdate
) -> EventInquiry:
    return await inquiries.update_inquiry(session, owner, inquiry_id, body, _today())


@router.post(
    "/inquiries/{inquiry_id}/status",
    response_model=InquiryAdminOut,
    tags=["admin: event inquiries"],
)
async def change_inquiry_status(
    session: SessionDep, owner: CurrentOwner, inquiry_id: int, body: InquiryStatusIn
) -> EventInquiry:
    """new → contacted → consultation → negotiation; từ chối / hủy / lưu trữ; mở lại.
    `quotation_sent`, `confirmed`, `completed` do hệ thống đặt."""
    return await inquiries.change_status(session, owner, inquiry_id, body.to_status, body.note)


@router.post(
    "/inquiries/{inquiry_id}/assign",
    response_model=InquiryAdminOut,
    tags=["admin: event inquiries"],
)
async def assign_inquiry(
    session: SessionDep, owner: CurrentOwner, inquiry_id: int, body: AssignIn
) -> EventInquiry:
    return await inquiries.assign(session, owner, inquiry_id, body.staff_id)


@router.post(
    "/inquiries/{inquiry_id}/notes",
    response_model=ActivityOut,
    status_code=status.HTTP_201_CREATED,
    tags=["admin: event inquiries"],
)
async def add_inquiry_note(
    session: SessionDep, owner: CurrentOwner, inquiry_id: int, body: NoteIn
) -> EventInquiryActivity:
    """Ghi chú nội bộ — không bao giờ hiện cho khách."""
    return await inquiries.add_note(session, owner, inquiry_id, body.note)


@router.get(
    "/inquiries/{inquiry_id}/history",
    response_model=list[ActivityOut],
    tags=["admin: event inquiries"],
)
async def inquiry_history(
    session: SessionDep, _: CurrentOwner, inquiry_id: int
) -> list[EventInquiryActivity]:
    return await inquiries.history(session, inquiry_id)


# =====================================================================
# Báo giá
# =====================================================================
async def _out(session: SessionDep, quotation) -> QuotationOut:
    out = QuotationOut.model_validate(quotation)
    out.project_id = await quotations.project_id_for(session, quotation.id)
    return out


@router.get(
    "/quotations", response_model=Page[QuotationSummaryOut], tags=["admin: event quotations"]
)
async def list_quotations(
    session: SessionDep,
    _: CurrentOwner,
    status_: Annotated[list[QuotationStatus] | None, Query(alias="status")] = None,
    inquiry_id: int | None = None,
    q: Search = None,
    sort: quotations.QuotationSort = "-created_at",
    limit: Limit = 20,
    offset: Offset = 0,
) -> Page[QuotationSummaryOut]:
    rows, total = await quotations.list_quotations(
        session, status=status_, inquiry_id=inquiry_id, q=q, sort=sort, limit=limit, offset=offset
    )
    return Page(
        items=[
            QuotationSummaryOut(
                id=qt.id,
                number=qt.number,
                inquiry_id=qt.inquiry_id,
                status=qt.status,
                current_version=qt.current_version,
                customer_name=v.customer_name,
                event_title=v.event_title,
                event_starts_at=v.event_starts_at,
                total=v.total,
                valid_until=v.valid_until,
                created_at=qt.created_at,
            )
            for qt, v in rows
        ],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.post(
    "/quotations",
    response_model=QuotationOut,
    status_code=status.HTTP_201_CREATED,
    tags=["admin: event quotations"],
)
async def create_quotation(
    session: SessionDep, owner: CurrentOwner, body: QuotationCreate
) -> QuotationOut:
    """Từ yêu cầu (`inquiry_id`) hoặc độc lập; có thể khởi tạo dòng từ một gói (`package_id`)."""
    return await _out(session, await quotations.create_quotation(session, owner, body, utcnow()))


@router.get(
    "/quotations/{quotation_id}", response_model=QuotationOut, tags=["admin: event quotations"]
)
async def get_quotation(session: SessionDep, _: CurrentOwner, quotation_id: int) -> QuotationOut:
    """Kèm toàn bộ phiên bản (lịch sử sửa đổi)."""
    return await _out(session, await quotations.get_quotation(session, quotation_id))


@router.patch(
    "/quotations/{quotation_id}", response_model=QuotationOut, tags=["admin: event quotations"]
)
async def update_quotation(
    session: SessionDep, _: CurrentOwner, quotation_id: int, body: VersionPatch
) -> QuotationOut:
    """Sửa phiên bản nháp (đã gửi thì 409 QUOTATION_LOCKED — dùng /revise)."""
    return await _out(session, await quotations.update_draft(session, quotation_id, body))


@router.put(
    "/quotations/{quotation_id}/lines",
    response_model=QuotationOut,
    tags=["admin: event quotations"],
)
async def replace_lines(
    session: SessionDep, _: CurrentOwner, quotation_id: int, body: LinesReplace
) -> QuotationOut:
    return await _out(session, await quotations.replace_lines(session, quotation_id, body.lines))


@router.post(
    "/quotations/{quotation_id}/lines",
    response_model=QuotationOut,
    status_code=status.HTTP_201_CREATED,
    tags=["admin: event quotations"],
)
async def add_line(
    session: SessionDep, _: CurrentOwner, quotation_id: int, body: LineIn
) -> QuotationOut:
    return await _out(session, await quotations.add_line(session, quotation_id, body))


@router.patch(
    "/quotations/{quotation_id}/lines/{line_id}",
    response_model=QuotationOut,
    tags=["admin: event quotations"],
)
async def update_line(
    session: SessionDep, _: CurrentOwner, quotation_id: int, line_id: int, body: LinePatch
) -> QuotationOut:
    return await _out(session, await quotations.update_line(session, quotation_id, line_id, body))


@router.delete(
    "/quotations/{quotation_id}/lines/{line_id}",
    response_model=QuotationOut,
    tags=["admin: event quotations"],
)
async def delete_line(
    session: SessionDep, _: CurrentOwner, quotation_id: int, line_id: int
) -> QuotationOut:
    return await _out(session, await quotations.delete_line(session, quotation_id, line_id))


@router.post(
    "/quotations/{quotation_id}/send",
    response_model=QuotationOut,
    tags=["admin: event quotations"],
)
async def send_quotation(
    session: SessionDep, owner: CurrentOwner, quotation_id: int, body: SendIn
) -> QuotationOut:
    """Khóa phiên bản nháp, cấp link cho khách (`public_token`), đặt hạn hiệu lực."""
    q = await quotations.send(session, owner, quotation_id, body.valid_until, _today(), utcnow())
    return await _out(session, q)


@router.post(
    "/quotations/{quotation_id}/revise",
    response_model=QuotationOut,
    status_code=status.HTTP_201_CREATED,
    tags=["admin: event quotations"],
)
async def revise_quotation(
    session: SessionDep, owner: CurrentOwner, quotation_id: int
) -> QuotationOut:
    """Tạo phiên bản nháp mới; phiên bản đã gửi được giữ nguyên (trạng thái `revised`)."""
    return await _out(session, await quotations.revise(session, owner, quotation_id))


@router.post(
    "/quotations/{quotation_id}/accept",
    response_model=QuotationOut,
    tags=["admin: event quotations"],
)
async def accept_quotation(
    session: SessionDep, owner: CurrentOwner, quotation_id: int, body: DecisionIn
) -> QuotationOut:
    """Ghi nhận khách đồng ý qua điện thoại / gặp trực tiếp."""
    q = await quotations.accept(session, quotation_id, body.note, owner, _today(), utcnow())
    return await _out(session, q)


@router.post(
    "/quotations/{quotation_id}/reject",
    response_model=QuotationOut,
    tags=["admin: event quotations"],
)
async def reject_quotation(
    session: SessionDep, owner: CurrentOwner, quotation_id: int, body: DecisionIn
) -> QuotationOut:
    q = await quotations.reject(session, quotation_id, body.note, owner, _today(), utcnow())
    return await _out(session, q)


@router.post(
    "/quotations/{quotation_id}/convert",
    response_model=ProjectAdminOut,
    status_code=status.HTTP_201_CREATED,
    tags=["admin: event quotations"],
)
async def convert_quotation(
    session: SessionDep, owner: CurrentOwner, quotation_id: int, body: ConvertIn
) -> ProjectAdminOut:
    """Báo giá đã chấp nhận → dự án sự kiện (mỗi báo giá chỉ một dự án). Chưa giữ hoa."""
    project = await projects.convert(session, owner, quotation_id, body, utcnow())
    return project_admin_out(project)
