"""API công khai cho dịch vụ hoa sự kiện: xem catalog, gửi yêu cầu, xem / phản hồi báo giá.

Không cần tài khoản. Khách chỉ truy cập được yêu cầu / báo giá của mình qua link bí mật
(token ngẫu nhiên 256 bit); không bao giờ thấy ghi chú nội bộ, phân công, công thức cành.
"""

from collections.abc import Sequence
from typing import Annotated

from fastapi import APIRouter, Path, Query, status

from app.api.deps import SessionDep
from app.core.errors import AppError
from app.core.rate_limit import enforce, limit_by_ip
from app.models import EventCategory, EventPackage, EventService, PackageType
from app.schemas.common import Page
from app.schemas.events import (
    CategoryOut,
    DecisionIn,
    InquiryCreate,
    InquiryCreatedOut,
    InquiryPublicOut,
    PackagePublicOut,
    PublicLineOut,
    QuotationPublicOut,
    ServicePublicOut,
)
from app.services.events import catalog, inquiries, quotations
from app.services.forecasting import local_today
from app.services.inventory import utcnow

router = APIRouter(prefix="/shop/events", tags=["shop: events"])
Token = Annotated[str, Path(min_length=20, max_length=64)]
Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0)]


@router.get("/categories", response_model=list[CategoryOut])
async def categories(session: SessionDep) -> Sequence[EventCategory]:
    return await catalog.list_categories(session, include_inactive=False)


@router.get("/services", response_model=Page[ServicePublicOut])
async def services(
    session: SessionDep,
    category: Annotated[str | None, Query(max_length=140, description="Slug danh mục")] = None,
    event_type: Annotated[str | None, Query(max_length=140)] = None,
    q: Annotated[str | None, Query(max_length=100)] = None,
    sort: catalog.ServiceSort = "display_order",
    limit: Limit = 50,
    offset: Offset = 0,
) -> Page[ServicePublicOut]:
    items, total = await catalog.list_services(
        session,
        public=True,
        category_slug=category,
        event_type=event_type,
        q=q,
        sort=sort,
        limit=limit,
        offset=offset,
    )
    return Page(
        items=[ServicePublicOut.model_validate(x) for x in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/services/{slug}", response_model=ServicePublicOut)
async def service(session: SessionDep, slug: Annotated[str, Path(max_length=140)]) -> EventService:
    return await catalog.get_public_service(session, slug)


@router.get("/packages", response_model=Page[PackagePublicOut])
async def packages(
    session: SessionDep,
    category: Annotated[str | None, Query(max_length=140)] = None,
    package_type: PackageType | None = None,
    sort: catalog.PackageSort = "display_order",
    limit: Limit = 50,
    offset: Offset = 0,
) -> Page[PackagePublicOut]:
    items, total = await catalog.list_packages(
        session,
        public=True,
        category_slug=category,
        package_type=package_type,
        sort=sort,
        limit=limit,
        offset=offset,
    )
    return Page(
        items=[PackagePublicOut.model_validate(x) for x in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.get("/packages/{slug}", response_model=PackagePublicOut)
async def package(session: SessionDep, slug: Annotated[str, Path(max_length=140)]) -> EventPackage:
    return await catalog.get_public_package(session, slug)


@router.post(
    "/inquiries",
    dependencies=[limit_by_ip("event-inquiry", 5, 10 * 60)],
    response_model=InquiryCreatedOut,
    status_code=status.HTTP_201_CREATED,
)
async def create_inquiry(session: SessionDep, body: InquiryCreate) -> InquiryCreatedOut:
    """Gửi yêu cầu tư vấn hoa sự kiện. Chỉ tên + SĐT là bắt buộc. Trả về link theo dõi."""
    if body.website:  # trường bẫy bot bị điền
        raise AppError("Invalid submission", code="INVALID_SUBMISSION")
    await enforce(f"event-inquiry:phone:{body.customer_phone}", 3, 60 * 60)
    now = utcnow()
    inquiry = await inquiries.create_inquiry(session, body, now, local_today(now))
    return InquiryCreatedOut(
        code=inquiry.code, tracking_token=inquiry.tracking_token, status=inquiry.status
    )


@router.get(
    "/inquiries/track/{token}",
    dependencies=[limit_by_ip("event-track", 60, 60)],
    response_model=InquiryPublicOut,
)
async def track_inquiry(session: SessionDep, token: Token):
    return await inquiries.get_by_token(session, token)


def _public_quotation(quotation, version) -> QuotationPublicOut:
    return QuotationPublicOut.model_validate(
        {
            **{
                f: getattr(version, f)
                for f in QuotationPublicOut.model_fields
                if f not in {"number", "lines", "can_respond"}
            },
            "number": quotation.number,
            "lines": [PublicLineOut.model_validate(ln) for ln in version.lines],
            "can_respond": version.status in quotations.OPEN_FOR_DECISION
            and version.version == quotation.current_version,
        }
    )


@router.get(
    "/quotations/{token}",
    dependencies=[limit_by_ip("event-quote-view", 60, 60)],
    response_model=QuotationPublicOut,
)
async def view_quotation(session: SessionDep, token: Token) -> QuotationPublicOut:
    """Khách mở link báo giá (lần đầu sẽ đánh dấu `viewed`)."""
    now = utcnow()
    quotation, version = await quotations.view_public(session, token, local_today(now), now)
    return _public_quotation(quotation, version)


@router.post(
    "/quotations/{token}/accept",
    dependencies=[limit_by_ip("event-quote-decide", 10, 60)],
    response_model=QuotationPublicOut,
)
async def accept_quotation(
    session: SessionDep, token: Token, body: DecisionIn
) -> QuotationPublicOut:
    now = utcnow()
    await quotations.decide_public(session, token, True, body.note, local_today(now), now)
    version = await quotations.version_by_token(session, token)
    quotation = await quotations.get_quotation(session, version.quotation_id)
    return _public_quotation(quotation, next(v for v in quotation.versions if v.id == version.id))


@router.post(
    "/quotations/{token}/reject",
    dependencies=[limit_by_ip("event-quote-decide", 10, 60)],
    response_model=QuotationPublicOut,
)
async def reject_quotation(
    session: SessionDep, token: Token, body: DecisionIn
) -> QuotationPublicOut:
    now = utcnow()
    await quotations.decide_public(session, token, False, body.note, local_today(now), now)
    version = await quotations.version_by_token(session, token)
    quotation = await quotations.get_quotation(session, version.quotation_id)
    return _public_quotation(quotation, next(v for v in quotation.versions if v.id == version.id))
