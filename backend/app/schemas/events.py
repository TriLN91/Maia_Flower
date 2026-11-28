"""Schema cho mảng dịch vụ hoa sự kiện / B2B."""

from datetime import date, datetime, time
from typing import Annotated, Literal

from pydantic import AfterValidator, BaseModel, ConfigDict, Field, model_validator

from app.models.events import (
    ContactPreference,
    EventPaymentKind,
    InquiryStatus,
    LineKind,
    PackageType,
    PricingModel,
    ProjectStatus,
    QuotationStatus,
    StockStatus,
)
from app.schemas.catalog import Phone, Slug
from app.schemas.common import ImageUrl, Money, Name

Text500 = Annotated[str, Field(max_length=500)]
Text2000 = Annotated[str, Field(max_length=2000)]
Text5000 = Annotated[str, Field(max_length=5000)]
Email = Annotated[
    str,
    AfterValidator(lambda v: v.strip().lower()),
    Field(max_length=255, pattern=r"^\s*[^@\s]+@[^@\s]+\.[^@\s]+\s*$"),
]
ShortLabel = Annotated[str, Field(min_length=1, max_length=40)]
ImageList = Annotated[list[ImageUrl], Field(max_length=10)]


def _strip(v: str | None) -> str | None:
    return v.strip() or None if isinstance(v, str) else v


# =====================================================================
# Danh mục
# =====================================================================
class CategoryCreate(BaseModel):
    name: Name
    slug: Slug | None = None
    description: Text2000 = ""
    display_order: Annotated[int, Field(ge=0, le=10_000)] = 0
    is_active: bool = True


class CategoryUpdate(BaseModel):
    name: Name | None = None
    slug: Slug | None = None
    description: Text2000 | None = None
    display_order: Annotated[int, Field(ge=0, le=10_000)] | None = None
    is_active: bool | None = None


class CategoryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str
    description: str
    display_order: int
    is_active: bool


class CategoryBrief(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    slug: str


# =====================================================================
# Dịch vụ
# =====================================================================
class _ServiceFields(BaseModel):
    description: Text5000 | None = None
    scope: Text5000 | None = None
    image_urls: ImageList | None = None
    event_type_slugs: Annotated[list[Slug], Field(max_length=20)] | None = None
    pricing_model: PricingModel | None = None
    starting_price: Money | None = None
    unit_label: ShortLabel | None = None
    prep_days: Annotated[int, Field(ge=0, le=365)] | None = None
    attributes: dict | None = None
    is_available: bool | None = None
    is_active: bool | None = None
    display_order: Annotated[int, Field(ge=0, le=10_000)] | None = None
    notes: Text5000 | None = None


class ServiceCreate(_ServiceFields):
    category_id: int
    name: Name
    slug: Slug | None = None
    pricing_model: PricingModel = PricingModel.QUOTE


class ServiceUpdate(_ServiceFields):
    category_id: int | None = None
    name: Name | None = None
    slug: Slug | None = None


class ServicePublicOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    slug: str
    name: str
    category: CategoryBrief
    description: str
    scope: str | None
    image_urls: list[str]
    event_type_slugs: list[str]
    pricing_model: PricingModel
    starting_price: int | None
    unit_label: str | None
    prep_days: int | None
    attributes: dict
    is_available: bool


class ServiceAdminOut(ServicePublicOut):
    is_active: bool
    display_order: int
    notes: str | None
    created_at: datetime
    updated_at: datetime


# =====================================================================
# Gói
# =====================================================================
class PackageItemIn(BaseModel):
    service_id: int | None = None
    template_id: int | None = None
    description: Annotated[str, Field(min_length=1, max_length=300)]
    area: Annotated[str, Field(max_length=120)] | None = None
    quantity: Annotated[int, Field(ge=1, le=10_000)] = 1
    unit_label: ShortLabel | None = None
    is_optional: bool = False


class PackageItemOut(PackageItemIn):
    model_config = ConfigDict(from_attributes=True)

    id: int
    position: int


PackageItems = Annotated[list[PackageItemIn], Field(max_length=50)]


class _PackageFields(BaseModel):
    description: Text5000 | None = None
    recurrence: Literal["weekly", "monthly"] | None = None
    price_from: Money | None = None
    price_to: Money | None = None
    pricing_notes: Text2000 | None = None
    min_order_amount: Money | None = None
    duration_hours: Annotated[float, Field(gt=0, le=24 * 31)] | None = None
    decoration_areas: (
        Annotated[list[Annotated[str, Field(max_length=120)]], Field(max_length=30)] | None
    ) = None
    image_urls: ImageList | None = None
    is_customizable: bool | None = None
    is_active: bool | None = None
    display_order: Annotated[int, Field(ge=0, le=10_000)] | None = None


class PackageCreate(_PackageFields):
    category_id: int
    name: Name
    slug: Slug | None = None
    package_type: PackageType = PackageType.ONE_TIME
    items: PackageItems = []


class PackageUpdate(_PackageFields):
    category_id: int | None = None
    name: Name | None = None
    slug: Slug | None = None
    package_type: PackageType | None = None


class PackageItemsReplace(BaseModel):
    items: PackageItems


class PackagePublicOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    slug: str
    name: str
    category: CategoryBrief
    description: str
    package_type: PackageType
    recurrence: str | None
    price_from: int | None
    price_to: int | None
    pricing_notes: str | None
    min_order_amount: int | None
    duration_hours: float | None
    decoration_areas: list[str]
    image_urls: list[str]
    is_customizable: bool
    items: list[PackageItemOut]


class PackageAdminOut(PackagePublicOut):
    is_active: bool
    display_order: int
    created_at: datetime
    updated_at: datetime


# =====================================================================
# Yêu cầu tư vấn
# =====================================================================
class _InquiryFields(BaseModel):
    customer_email: Email | None = None
    business_name: Annotated[str, Field(max_length=200)] | None = None
    contact_preference: ContactPreference | None = None
    category_id: int | None = None
    event_type_label: Annotated[str, Field(max_length=120)] | None = None
    event_date: date | None = None
    event_time: time | None = None
    venue_name: Annotated[str, Field(max_length=200)] | None = None
    venue_address: Text500 | None = None
    venue_lat: Annotated[float, Field(ge=-90, le=90)] | None = None
    venue_lng: Annotated[float, Field(ge=-180, le=180)] | None = None
    guest_count: Annotated[int, Field(ge=0, le=100_000)] | None = None
    table_count: Annotated[int, Field(ge=0, le=10_000)] | None = None
    zone_count: Annotated[int, Field(ge=0, le=1_000)] | None = None
    preferred_flowers: Text500 | None = None
    preferred_colors: Annotated[str, Field(max_length=300)] | None = None
    requirements: Text5000 | None = None
    requested_service_ids: Annotated[list[int], Field(max_length=30)] | None = None
    package_id: int | None = None
    budget_min: Money | None = None
    budget_max: Money | None = None
    notes: Text5000 | None = None
    reference_image_urls: ImageList | None = None

    @model_validator(mode="after")
    def _check(self):
        if (
            self.budget_min is not None
            and self.budget_max is not None
            and self.budget_max < self.budget_min
        ):
            raise ValueError("budget_max must be >= budget_min")
        return self


class InquiryCreate(_InquiryFields):
    """Khách gửi yêu cầu — chỉ tên + số điện thoại là bắt buộc."""

    customer_name: Name
    customer_phone: Phone
    # Bẫy bot: trường ẩn trên form, người thật để trống
    website: Annotated[str, Field(max_length=200)] | None = None


class InquiryAdminCreate(_InquiryFields):
    """Chủ shop nhập yêu cầu nhận qua điện thoại / Zalo."""

    customer_name: Name
    customer_phone: Phone
    source: Literal["phone", "zalo", "email", "walk_in", "admin"] = "admin"


class InquiryUpdate(_InquiryFields):
    customer_name: Name | None = None
    customer_phone: Phone | None = None


class InquiryCreatedOut(BaseModel):
    code: str
    tracking_token: str
    status: InquiryStatus


class InquiryPublicOut(BaseModel):
    """Khách xem yêu cầu của chính mình qua link bí mật — không có ghi chú nội bộ / phân công."""

    model_config = ConfigDict(from_attributes=True)

    code: str
    status: InquiryStatus
    customer_name: str
    event_date: date | None
    venue_name: str | None
    category: CategoryBrief | None
    created_at: datetime


class InquirySummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    status: InquiryStatus
    source: str
    customer_name: str
    customer_phone: str
    business_name: str | None
    category: CategoryBrief | None
    event_type_label: str | None
    event_date: date | None
    guest_count: int | None
    budget_max: int | None
    assigned_to_id: int | None
    created_at: datetime


class InquiryAdminOut(InquirySummaryOut):
    customer_email: str | None
    contact_preference: ContactPreference
    event_time: time | None
    venue_name: str | None
    venue_address: str | None
    venue_lat: float | None
    venue_lng: float | None
    table_count: int | None
    zone_count: int | None
    preferred_flowers: str | None
    preferred_colors: str | None
    requirements: str | None
    requested_service_ids: list[int]
    package_id: int | None
    budget_min: int | None
    notes: str | None
    reference_image_urls: list[str]
    updated_at: datetime


class InquiryStatusIn(BaseModel):
    to_status: InquiryStatus
    note: Text500 | None = None


class AssignIn(BaseModel):
    staff_id: int | None  # null = bỏ phân công


class NoteIn(BaseModel):
    note: Annotated[str, AfterValidator(str.strip), Field(min_length=1, max_length=5000)]


class ActivityOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    kind: str
    from_status: str | None
    to_status: str | None
    note: str | None
    data: dict | None
    actor_id: int | None
    created_at: datetime


# =====================================================================
# Báo giá
# =====================================================================
class LineFlowerIn(BaseModel):
    flower_type_id: int
    stems_per_unit: Annotated[int, Field(ge=1, le=10_000)]


class LineIn(BaseModel):
    kind: LineKind
    description: Annotated[str, Field(min_length=1, max_length=300)]
    area: Annotated[str, Field(max_length=120)] | None = None
    service_id: int | None = None
    # Mẫu bó có sẵn: nếu không gửi `flowers`, công thức của mẫu được chép vào dòng (snapshot)
    template_id: int | None = None
    quantity: Annotated[int, Field(ge=1, le=100_000)]
    unit_label: ShortLabel | None = None
    unit_price: Money
    note: Text500 | None = None
    flowers: Annotated[list[LineFlowerIn], Field(max_length=30)] | None = None

    @model_validator(mode="after")
    def _check(self):
        if self.flowers:
            ids = [f.flower_type_id for f in self.flowers]
            if len(ids) != len(set(ids)):
                raise ValueError("Each flower type may appear only once per line")
        return self


class LinePatch(BaseModel):
    kind: LineKind | None = None
    description: Annotated[str, Field(min_length=1, max_length=300)] | None = None
    area: Annotated[str, Field(max_length=120)] | None = None
    quantity: Annotated[int, Field(ge=1, le=100_000)] | None = None
    unit_label: ShortLabel | None = None
    unit_price: Money | None = None
    note: Text500 | None = None
    flowers: Annotated[list[LineFlowerIn], Field(max_length=30)] | None = None


Lines = Annotated[list[LineIn], Field(max_length=200)]


class _VersionHeader(BaseModel):
    customer_email: Email | None = None
    business_name: Annotated[str, Field(max_length=200)] | None = None
    event_title: Annotated[str, Field(max_length=200)] | None = None
    category_id: int | None = None
    event_starts_at: datetime | None = None
    event_ends_at: datetime | None = None
    venue_name: Annotated[str, Field(max_length=200)] | None = None
    venue_address: Text500 | None = None
    discount_amount: Money | None = None
    tax_pct: Annotated[int, Field(ge=0, le=20)] | None = None
    deposit_pct: Annotated[int, Field(ge=0, le=100)] | None = None
    payment_terms: Text2000 | None = None
    valid_until: date | None = None
    conditions: Text5000 | None = None
    customer_notes: Text5000 | None = None
    internal_notes: Text5000 | None = None


class QuotationCreate(_VersionHeader):
    """Tạo từ yêu cầu (`inquiry_id` — thông tin khách được chép sang) hoặc độc lập
    (bắt buộc tên + số điện thoại). `package_id` chép thành phần gói thành dòng báo giá."""

    inquiry_id: int | None = None
    package_id: int | None = None
    customer_name: Name | None = None
    customer_phone: Phone | None = None
    lines: Lines = []


class VersionPatch(_VersionHeader):
    customer_name: Name | None = None
    customer_phone: Phone | None = None


class LinesReplace(BaseModel):
    lines: Lines


class SendIn(BaseModel):
    valid_until: date | None = None


class DecisionIn(BaseModel):
    note: Text500 | None = None


class LineFlowerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    flower_type_id: int
    stems_per_unit: int


class LineOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    position: int
    kind: LineKind
    description: str
    area: str | None
    service_id: int | None
    template_id: int | None
    quantity: int
    unit_label: str | None
    unit_price: int
    line_total: int
    note: str | None
    flowers: list[LineFlowerOut]


class _VersionCommon(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    version: int
    status: QuotationStatus
    customer_name: str
    business_name: str | None
    event_title: str | None
    event_starts_at: datetime | None
    event_ends_at: datetime | None
    venue_name: str | None
    venue_address: str | None
    subtotal: int
    discount_amount: int
    tax_pct: int
    tax_amount: int
    total: int
    deposit_pct: int
    deposit_amount: int
    payment_terms: str | None
    valid_until: date | None
    conditions: str | None
    customer_notes: str | None
    sent_at: datetime | None
    decided_at: datetime | None


class VersionOut(_VersionCommon):
    id: int
    customer_phone: str
    customer_email: str | None
    category_id: int | None
    internal_notes: str | None
    public_token: str | None
    viewed_at: datetime | None
    decision_note: str | None
    created_at: datetime
    lines: list[LineOut]


class QuotationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    number: str
    inquiry_id: int | None
    status: QuotationStatus
    current_version: int
    project_id: int | None = None
    created_at: datetime
    versions: list[VersionOut]


class QuotationSummaryOut(BaseModel):
    id: int
    number: str
    inquiry_id: int | None
    status: QuotationStatus
    current_version: int
    customer_name: str
    event_title: str | None
    event_starts_at: datetime | None
    total: int
    valid_until: date | None
    created_at: datetime


class PublicLineOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    kind: LineKind
    description: str
    area: str | None
    quantity: int
    unit_label: str | None
    unit_price: int
    line_total: int
    note: str | None


class QuotationPublicOut(_VersionCommon):
    """Khách xem báo giá — không có ghi chú nội bộ, công thức cành, số điện thoại đầy đủ."""

    number: str
    lines: list[PublicLineOut]
    can_respond: bool


# =====================================================================
# Dự án
# =====================================================================
class ConvertIn(BaseModel):
    title: Annotated[str, Field(min_length=1, max_length=200)] | None = None
    contact_person: Annotated[str, Field(max_length=120)] | None = None
    contact_phone: Phone | None = None
    teardown_required: bool = False


class ProjectPatch(BaseModel):
    title: Annotated[str, Field(min_length=1, max_length=200)] | None = None
    event_starts_at: datetime | None = None
    event_ends_at: datetime | None = None
    venue_name: Annotated[str, Field(max_length=200)] | None = None
    venue_address: Text500 | None = None
    contact_person: Annotated[str, Field(max_length=120)] | None = None
    contact_phone: Phone | None = None
    requirements: Text5000 | None = None
    delivery_starts_at: datetime | None = None
    delivery_ends_at: datetime | None = None
    setup_starts_at: datetime | None = None
    setup_ends_at: datetime | None = None
    teardown_required: bool | None = None
    teardown_starts_at: datetime | None = None
    teardown_ends_at: datetime | None = None
    transport_notes: Text5000 | None = None
    internal_notes: Text5000 | None = None
    customer_notes: Text5000 | None = None


class ProjectStatusIn(BaseModel):
    to_status: ProjectStatus
    note: Text500 | None = None


class AssignmentIn(BaseModel):
    staff_id: int
    role: Annotated[str, Field(min_length=1, max_length=60)]
    starts_at: datetime
    ends_at: datetime
    note: Annotated[str, Field(max_length=300)] | None = None

    @model_validator(mode="after")
    def _window(self):
        if self.ends_at <= self.starts_at:
            raise ValueError("ends_at must be after starts_at")
        return self


class AssignmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    project_id: int
    staff_id: int
    role: str
    starts_at: datetime
    ends_at: datetime
    note: str | None


class PaymentIn(BaseModel):
    kind: EventPaymentKind
    amount: Annotated[int, Field(gt=0, le=10_000_000_000)]
    method: Literal["bank_transfer", "cash", "card", "other"] = "bank_transfer"
    reference: Annotated[str, Field(max_length=100)] | None = None
    received_at: datetime | None = None
    note: Text500 | None = None


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    kind: EventPaymentKind
    amount: int
    method: str
    reference: str | None
    received_at: datetime
    note: str | None
    recorded_by_id: int | None
    created_at: datetime


PaymentState = Literal["unpaid", "partial", "deposit_paid", "paid", "overpaid"]


class _ProjectOps(BaseModel):
    """Thông tin vận hành — thợ bó / giao hàng được xem (không có tiền)."""

    model_config = ConfigDict(from_attributes=True)

    id: int
    code: str
    status: ProjectStatus
    stock_status: StockStatus
    title: str
    category_id: int | None
    event_starts_at: datetime
    event_ends_at: datetime | None
    venue_name: str | None
    venue_address: str | None
    contact_person: str | None
    contact_phone: str | None
    requirements: str | None
    delivery_starts_at: datetime | None
    delivery_ends_at: datetime | None
    setup_starts_at: datetime | None
    setup_ends_at: datetime | None
    teardown_required: bool
    teardown_starts_at: datetime | None
    teardown_ends_at: datetime | None
    transport_notes: str | None
    assignments: list[AssignmentOut]


class ProjectOpsOut(_ProjectOps):
    pass


class ProjectAdminOut(_ProjectOps):
    quotation_id: int
    quotation_version_id: int
    inquiry_id: int | None
    customer_name: str
    customer_phone: str
    customer_email: str | None
    business_name: str | None
    total_amount: int
    deposit_required: int
    # Tính từ các khoản thanh toán (điền ở tầng API)
    amount_paid: int = 0
    balance_due: int = 0
    payment_state: PaymentState = "unpaid"
    internal_notes: str | None
    customer_notes: str | None
    cancelled_reason: str | None
    payments: list[PaymentOut]
    created_at: datetime
    updated_at: datetime


class ProjectSummaryOut(BaseModel):
    id: int
    code: str
    status: ProjectStatus
    stock_status: StockStatus
    title: str
    customer_name: str
    event_starts_at: datetime
    venue_name: str | None
    total_amount: int | None  # None với thợ (không xem tiền)
    payment_state: PaymentState | None


class FlowerRequirementOut(BaseModel):
    flower_type_id: int
    name: str
    required: int
    reserved: int
    still_needed: int
    available_fresh: int  # tồn còn tươi tới hết sự kiện, chưa giữ cho ai
    shortage: int  # cần nhập thêm nếu giữ ngay bây giờ


class RequirementsOut(BaseModel):
    project_id: int
    deliver_by: datetime
    stock_status: StockStatus
    lines: list[FlowerRequirementOut]
    can_reserve: bool
    blockers: list[str]


class ReserveIn(BaseModel):
    # Chủ shop chủ động giữ hoa dù khách chưa cọc (vd. khách quen) — ghi vào lịch sử
    override_deposit: bool = False
    note: Text500 | None = None


class ReleaseIn(BaseModel):
    reason: Annotated[str, Field(min_length=1, max_length=500)]


class AllocationOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    batch_id: int
    flower_type_id: int
    quantity: int
    created_at: datetime


SortDir = Literal["asc", "desc"]
