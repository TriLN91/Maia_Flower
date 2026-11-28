"""Mảng dịch vụ hoa sự kiện / B2B (cưới, nhà hàng, khách sạn, khai trương, hội nghị…).

Luồng: yêu cầu (inquiry) → báo giá (quotation, nhiều phiên bản) → dự án (project) → giữ hoa
→ chuẩn bị → giao + dựng → hoàn thành.

Nguyên tắc:
- Danh mục (category), dịch vụ, gói đều do chủ shop cấu hình — không cố định trong code.
- Yêu cầu KHÔNG giữ hoa; báo giá chưa chấp nhận KHÔNG giữ hoa. Chỉ dự án đã xác nhận (và đã
  đặt cọc, nếu có yêu cầu cọc) mới được giữ hoa, qua đúng sổ kho (`inventory_movements`).
- Phiên bản báo giá đã gửi là bất biến: muốn đổi thì tạo phiên bản mới (revise).
- Không xóa cứng các bản ghi nghiệp vụ (yêu cầu, báo giá, dự án, thanh toán): dùng trạng thái
  `archived` / `cancelled`.
"""

import enum
from datetime import date, datetime, time

from sqlalchemy import (
    BigInteger,
    Boolean,
    CheckConstraint,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    Time,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.dialects.postgresql import JSONB
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.models.base import Base, TimestampMixin
from app.models.catalog import BouquetTemplate, FlowerType
from app.models.inventory import Batch, _str_enum


# =====================================================================
# Danh mục dịch vụ & gói
# =====================================================================
class EventCategory(TimestampMixin, Base):
    """Nhóm dịch vụ / loại sự kiện: Tiệc cưới, Nhà hàng, Sự kiện doanh nghiệp, Khai trương…"""

    __tablename__ = "event_categories"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(120), unique=True)
    slug: Mapped[str] = mapped_column(String(140), unique=True)
    description: Mapped[str] = mapped_column(Text, default="", server_default="")
    display_order: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")


class PricingModel(enum.StrEnum):
    FIXED = "fixed"  # giá trọn gói
    PER_UNIT = "per_unit"  # theo số lượng (bó, lẵng, cổng…)
    PER_TABLE = "per_table"  # theo bàn tiệc
    PER_AREA = "per_area"  # theo khu vực trang trí
    RECURRING = "recurring"  # định kỳ (vd. hoa nhà hàng hằng tuần)
    QUOTE = "quote"  # chỉ báo giá sau khảo sát


class EventService(TimestampMixin, Base):
    """Một dịch vụ trong catalog (vd. Hoa cầm tay cô dâu, Cổng hoa, Hoa bàn tiệc)."""

    __tablename__ = "event_services"
    __table_args__ = (
        CheckConstraint("starting_price IS NULL OR starting_price >= 0", name="price_non_negative"),
        CheckConstraint("prep_days IS NULL OR prep_days >= 0", name="prep_days_non_negative"),
        Index("ix_event_services_listing", "is_active", "category_id", "display_order"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    category_id: Mapped[int] = mapped_column(
        ForeignKey("event_categories.id", ondelete="RESTRICT"), index=True
    )
    name: Mapped[str] = mapped_column(String(120))
    slug: Mapped[str] = mapped_column(String(140), unique=True)
    description: Mapped[str] = mapped_column(Text, default="", server_default="")
    scope: Mapped[str | None] = mapped_column(Text)  # phạm vi công việc bao gồm gì
    image_urls: Mapped[list[str]] = mapped_column(JSONB, default=list, server_default="[]")
    # Slug các danh mục sự kiện áp dụng được (ngoài danh mục chính), vd. ["tiec-cuoi","dam-hoi"]
    event_type_slugs: Mapped[list[str]] = mapped_column(JSONB, default=list, server_default="[]")
    pricing_model: Mapped[PricingModel] = mapped_column(
        _str_enum(PricingModel, "event_pricing_model"), default=PricingModel.QUOTE
    )
    starting_price: Mapped[int | None] = mapped_column(BigInteger)  # "từ …đ" — chỉ tham khảo
    unit_label: Mapped[str | None] = mapped_column(String(40))  # bàn, bó, khu vực, tuần…
    prep_days: Mapped[int | None] = mapped_column(Integer)  # cần đặt trước tối thiểu bao nhiêu ngày
    # Thuộc tính tùy biến không cố định schema (vd. {"min_tables": 10, "style": ["rustic"]})
    attributes: Mapped[dict] = mapped_column(JSONB, default=dict, server_default="{}")
    is_available: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
    display_order: Mapped[int] = mapped_column(Integer, default=0, server_default="0")
    notes: Mapped[str | None] = mapped_column(Text)  # ghi chú nội bộ, không hiện cho khách

    category: Mapped[EventCategory] = relationship(lazy="joined")


class PackageType(enum.StrEnum):
    ONE_TIME = "one_time"
    RECURRING = "recurring"


class EventPackage(TimestampMixin, Base):
    """Gói dịch vụ mẫu (vd. Gói cưới tiêu chuẩn, Hoa nhà hàng hằng tuần).

    Giá trong gói là ƯỚC TÍNH để khách tham khảo — giá chốt nằm ở báo giá.
    """

    __tablename__ = "event_packages"
    __table_args__ = (
        CheckConstraint("price_from IS NULL OR price_from >= 0", name="price_from_non_negative"),
        CheckConstraint(
            "price_to IS NULL OR price_from IS NULL OR price_to >= price_from",
            name="price_range",
        ),
        CheckConstraint(
            "min_order_amount IS NULL OR min_order_amount >= 0", name="min_order_non_negative"
        ),
        CheckConstraint(
            "(package_type = 'recurring') = (recurrence IS NOT NULL)", name="recurrence_matches"
        ),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    category_id: Mapped[int] = mapped_column(
        ForeignKey("event_categories.id", ondelete="RESTRICT"), index=True
    )
    name: Mapped[str] = mapped_column(String(120))
    slug: Mapped[str] = mapped_column(String(140), unique=True)
    description: Mapped[str] = mapped_column(Text, default="", server_default="")
    package_type: Mapped[PackageType] = mapped_column(
        _str_enum(PackageType, "event_package_type"), default=PackageType.ONE_TIME
    )
    recurrence: Mapped[str | None] = mapped_column(String(20))  # weekly | monthly
    price_from: Mapped[int | None] = mapped_column(BigInteger)
    price_to: Mapped[int | None] = mapped_column(BigInteger)
    pricing_notes: Mapped[str | None] = mapped_column(Text)
    min_order_amount: Mapped[int | None] = mapped_column(BigInteger)
    duration_hours: Mapped[float | None] = mapped_column(Float)
    decoration_areas: Mapped[list[str]] = mapped_column(JSONB, default=list, server_default="[]")
    image_urls: Mapped[list[str]] = mapped_column(JSONB, default=list, server_default="[]")
    is_customizable: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="true")
    display_order: Mapped[int] = mapped_column(Integer, default=0, server_default="0")

    category: Mapped[EventCategory] = relationship(lazy="joined")
    items: Mapped[list["EventPackageItem"]] = relationship(
        back_populates="package",
        cascade="all, delete-orphan",
        order_by="EventPackageItem.position",
        lazy="selectin",
    )


class EventPackageItem(Base):
    """Một thành phần của gói: dịch vụ trong catalog, mẫu bó có sẵn, hoặc mô tả tự do."""

    __tablename__ = "event_package_items"
    __table_args__ = (CheckConstraint("quantity > 0", name="quantity_positive"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    package_id: Mapped[int] = mapped_column(
        ForeignKey("event_packages.id", ondelete="CASCADE"), index=True
    )
    position: Mapped[int] = mapped_column(Integer, default=0)
    service_id: Mapped[int | None] = mapped_column(
        ForeignKey("event_services.id", ondelete="RESTRICT"), index=True
    )
    template_id: Mapped[int | None] = mapped_column(
        ForeignKey("bouquet_templates.id", ondelete="RESTRICT")
    )
    description: Mapped[str] = mapped_column(String(300))
    area: Mapped[str | None] = mapped_column(String(120))  # khu vực: sân khấu, lối đi, bàn tiệc…
    quantity: Mapped[int] = mapped_column(Integer, default=1)
    unit_label: Mapped[str | None] = mapped_column(String(40))
    is_optional: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")

    package: Mapped[EventPackage] = relationship(back_populates="items")


# =====================================================================
# Yêu cầu tư vấn (lead)
# =====================================================================
class InquiryStatus(enum.StrEnum):
    NEW = "new"
    CONTACTED = "contacted"
    CONSULTATION = "consultation"
    QUOTATION_SENT = "quotation_sent"
    NEGOTIATION = "negotiation"
    CONFIRMED = "confirmed"  # khách chấp nhận báo giá -> đã có dự án
    COMPLETED = "completed"
    REJECTED = "rejected"  # shop từ chối (không nhận lịch / ngoài khả năng)
    CANCELLED = "cancelled"  # khách hủy / không tiếp tục
    ARCHIVED = "archived"  # spam, trùng, lưu trữ


class ContactPreference(enum.StrEnum):
    PHONE = "phone"
    ZALO = "zalo"
    EMAIL = "email"


class EventInquiry(TimestampMixin, Base):
    __tablename__ = "event_inquiries"
    __table_args__ = (
        CheckConstraint("guest_count IS NULL OR guest_count >= 0", name="guests_non_negative"),
        CheckConstraint("table_count IS NULL OR table_count >= 0", name="tables_non_negative"),
        CheckConstraint(
            "budget_min IS NULL OR budget_max IS NULL OR budget_max >= budget_min",
            name="budget_range",
        ),
        Index("ix_event_inquiries_status_created", "status", "created_at"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    code: Mapped[str] = mapped_column(String(20), unique=True)  # EV-261129-7K2Q
    # Link riêng để khách xem trạng thái yêu cầu của mình (không cần tài khoản)
    tracking_token: Mapped[str] = mapped_column(String(64), unique=True)
    status: Mapped[InquiryStatus] = mapped_column(
        _str_enum(InquiryStatus, "event_inquiry_status"), default=InquiryStatus.NEW
    )
    source: Mapped[str] = mapped_column(String(20), default="web")  # web | phone | admin

    customer_name: Mapped[str] = mapped_column(String(120))
    customer_phone: Mapped[str] = mapped_column(String(20), index=True)
    customer_email: Mapped[str | None] = mapped_column(String(255))
    business_name: Mapped[str | None] = mapped_column(String(200))
    contact_preference: Mapped[ContactPreference] = mapped_column(
        _str_enum(ContactPreference, "event_contact_preference"), default=ContactPreference.PHONE
    )

    category_id: Mapped[int | None] = mapped_column(
        ForeignKey("event_categories.id", ondelete="SET NULL"), index=True
    )
    event_type_label: Mapped[str | None] = mapped_column(String(120))  # khi không có danh mục khớp
    event_date: Mapped[date | None] = mapped_column(Date, index=True)
    event_time: Mapped[time | None] = mapped_column(Time)
    venue_name: Mapped[str | None] = mapped_column(String(200))
    venue_address: Mapped[str | None] = mapped_column(String(500))
    venue_lat: Mapped[float | None] = mapped_column(Float)
    venue_lng: Mapped[float | None] = mapped_column(Float)
    guest_count: Mapped[int | None] = mapped_column(Integer)
    table_count: Mapped[int | None] = mapped_column(Integer)
    zone_count: Mapped[int | None] = mapped_column(Integer)
    preferred_flowers: Mapped[str | None] = mapped_column(String(500))
    preferred_colors: Mapped[str | None] = mapped_column(String(300))
    requirements: Mapped[str | None] = mapped_column(Text)
    requested_service_ids: Mapped[list[int]] = mapped_column(
        JSONB, default=list, server_default="[]"
    )
    package_id: Mapped[int | None] = mapped_column(
        ForeignKey("event_packages.id", ondelete="SET NULL")
    )
    budget_min: Mapped[int | None] = mapped_column(BigInteger)
    budget_max: Mapped[int | None] = mapped_column(BigInteger)
    notes: Mapped[str | None] = mapped_column(Text)  # lời nhắn của khách
    reference_image_urls: Mapped[list[str]] = mapped_column(
        JSONB, default=list, server_default="[]"
    )
    assigned_to_id: Mapped[int | None] = mapped_column(
        ForeignKey("staff_users.id", ondelete="SET NULL"), index=True
    )

    category: Mapped[EventCategory | None] = relationship(lazy="joined")


class EventInquiryActivity(Base):
    """Lịch sử yêu cầu: tạo, đổi trạng thái, phân công, sửa thông tin, ghi chú nội bộ."""

    __tablename__ = "event_inquiry_activities"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    inquiry_id: Mapped[int] = mapped_column(
        ForeignKey("event_inquiries.id", ondelete="CASCADE"), index=True
    )
    kind: Mapped[str] = mapped_column(String(20))  # created|status|assigned|updated|note|quotation
    from_status: Mapped[str | None] = mapped_column(String(20))
    to_status: Mapped[str | None] = mapped_column(String(20))
    note: Mapped[str | None] = mapped_column(Text)
    data: Mapped[dict | None] = mapped_column(JSONB)
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("staff_users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


# =====================================================================
# Báo giá (có phiên bản)
# =====================================================================
class QuotationStatus(enum.StrEnum):
    DRAFT = "draft"
    SENT = "sent"
    VIEWED = "viewed"  # khách đã mở link báo giá
    ACCEPTED = "accepted"
    REJECTED = "rejected"
    EXPIRED = "expired"
    REVISED = "revised"  # đã bị thay bằng phiên bản mới hơn


class EventQuotation(TimestampMixin, Base):
    """Hồ sơ báo giá. Nội dung nằm ở các phiên bản (`versions`); `status` phản ánh phiên bản
    mới nhất để lọc danh sách nhanh."""

    __tablename__ = "event_quotations"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    number: Mapped[str] = mapped_column(String(20), unique=True)  # BG-261129-7K2Q
    inquiry_id: Mapped[int | None] = mapped_column(
        ForeignKey("event_inquiries.id", ondelete="RESTRICT"), index=True
    )
    status: Mapped[QuotationStatus] = mapped_column(
        _str_enum(QuotationStatus, "event_quotation_status"), default=QuotationStatus.DRAFT
    )
    current_version: Mapped[int] = mapped_column(Integer, default=1)
    created_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("staff_users.id", ondelete="SET NULL")
    )

    versions: Mapped[list["EventQuotationVersion"]] = relationship(
        back_populates="quotation", order_by="EventQuotationVersion.version", lazy="selectin"
    )


class EventQuotationVersion(TimestampMixin, Base):
    """Một phiên bản báo giá. Chỉ phiên bản `draft` được sửa; đã gửi là cố định."""

    __tablename__ = "event_quotation_versions"
    __table_args__ = (
        UniqueConstraint("quotation_id", "version"),
        CheckConstraint(
            "subtotal >= 0 AND discount_amount >= 0 AND tax_amount >= 0 AND total >= 0",
            name="money_non_negative",
        ),
        CheckConstraint("discount_amount <= subtotal", name="discount_le_subtotal"),
        CheckConstraint("total = subtotal - discount_amount + tax_amount", name="total_matches"),
        CheckConstraint("tax_pct >= 0 AND tax_pct <= 20", name="tax_range"),
        CheckConstraint("deposit_amount >= 0 AND deposit_amount <= total", name="deposit_range"),
        # Mỗi hồ sơ chỉ có tối đa một phiên bản được chấp nhận
        Index(
            "uq_event_quotation_versions_one_accepted",
            "quotation_id",
            unique=True,
            postgresql_where=text("status = 'accepted'"),
        ),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    quotation_id: Mapped[int] = mapped_column(
        ForeignKey("event_quotations.id", ondelete="CASCADE"), index=True
    )
    version: Mapped[int] = mapped_column(Integer)
    status: Mapped[QuotationStatus] = mapped_column(
        _str_enum(QuotationStatus, "event_quotation_version_status"),
        default=QuotationStatus.DRAFT,
    )
    # Link khách xem/chấp nhận báo giá — chỉ cấp khi gửi
    public_token: Mapped[str | None] = mapped_column(String(64), unique=True)

    # Snapshot khách hàng & sự kiện tại thời điểm báo giá
    customer_name: Mapped[str] = mapped_column(String(120))
    customer_phone: Mapped[str] = mapped_column(String(20))
    customer_email: Mapped[str | None] = mapped_column(String(255))
    business_name: Mapped[str | None] = mapped_column(String(200))
    event_title: Mapped[str | None] = mapped_column(String(200))
    category_id: Mapped[int | None] = mapped_column(
        ForeignKey("event_categories.id", ondelete="SET NULL")
    )
    event_starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    event_ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    venue_name: Mapped[str | None] = mapped_column(String(200))
    venue_address: Mapped[str | None] = mapped_column(String(500))

    subtotal: Mapped[int] = mapped_column(BigInteger, default=0)
    discount_amount: Mapped[int] = mapped_column(BigInteger, default=0)
    tax_pct: Mapped[int] = mapped_column(Integer, default=0)
    tax_amount: Mapped[int] = mapped_column(BigInteger, default=0)
    total: Mapped[int] = mapped_column(BigInteger, default=0)
    deposit_pct: Mapped[int] = mapped_column(Integer, default=0)
    deposit_amount: Mapped[int] = mapped_column(BigInteger, default=0)
    payment_terms: Mapped[str | None] = mapped_column(Text)
    valid_until: Mapped[date | None] = mapped_column(Date)
    conditions: Mapped[str | None] = mapped_column(Text)
    customer_notes: Mapped[str | None] = mapped_column(Text)  # hiện cho khách
    internal_notes: Mapped[str | None] = mapped_column(Text)  # chỉ nội bộ

    sent_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    viewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    decided_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    decision_note: Mapped[str | None] = mapped_column(String(500))
    created_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("staff_users.id", ondelete="SET NULL")
    )

    quotation: Mapped[EventQuotation] = relationship(back_populates="versions")
    lines: Mapped[list["EventQuotationLine"]] = relationship(
        back_populates="version",
        cascade="all, delete-orphan",
        order_by="EventQuotationLine.position",
        lazy="selectin",
    )


class LineKind(enum.StrEnum):
    ARRANGEMENT = "arrangement"  # hoa / tiểu cảnh (có thể kèm công thức cành)
    SERVICE = "service"
    LABOR = "labor"
    TRANSPORT = "transport"
    SETUP = "setup"
    TEARDOWN = "teardown"
    FEE = "fee"
    OTHER = "other"


class EventQuotationLine(Base):
    __tablename__ = "event_quotation_lines"
    __table_args__ = (
        CheckConstraint("quantity > 0", name="quantity_positive"),
        CheckConstraint("unit_price >= 0", name="unit_price_non_negative"),
        CheckConstraint("line_total = quantity * unit_price", name="line_total_matches"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    version_id: Mapped[int] = mapped_column(
        ForeignKey("event_quotation_versions.id", ondelete="CASCADE"), index=True
    )
    position: Mapped[int] = mapped_column(Integer, default=0)
    kind: Mapped[LineKind] = mapped_column(_str_enum(LineKind, "event_line_kind"))
    description: Mapped[str] = mapped_column(String(300))
    area: Mapped[str | None] = mapped_column(String(120))
    service_id: Mapped[int | None] = mapped_column(
        ForeignKey("event_services.id", ondelete="RESTRICT")
    )
    template_id: Mapped[int | None] = mapped_column(
        ForeignKey("bouquet_templates.id", ondelete="RESTRICT")
    )
    quantity: Mapped[int] = mapped_column(Integer)
    unit_label: Mapped[str | None] = mapped_column(String(40))
    unit_price: Mapped[int] = mapped_column(BigInteger)
    line_total: Mapped[int] = mapped_column(BigInteger)
    note: Mapped[str | None] = mapped_column(String(500))

    version: Mapped[EventQuotationVersion] = relationship(back_populates="lines")
    flowers: Mapped[list["EventLineFlower"]] = relationship(
        back_populates="line",
        cascade="all, delete-orphan",
        order_by="EventLineFlower.flower_type_id",
        lazy="selectin",
    )
    template: Mapped[BouquetTemplate | None] = relationship()


class EventLineFlower(Base):
    """Số cành mỗi loại hoa cho MỘT đơn vị của dòng báo giá — cơ sở để tính nhu cầu hoa
    và giữ kho cho dự án."""

    __tablename__ = "event_line_flowers"
    __table_args__ = (CheckConstraint("stems_per_unit > 0", name="stems_positive"),)

    line_id: Mapped[int] = mapped_column(
        ForeignKey("event_quotation_lines.id", ondelete="CASCADE"), primary_key=True
    )
    flower_type_id: Mapped[int] = mapped_column(
        ForeignKey("flower_types.id", ondelete="RESTRICT"), primary_key=True
    )
    stems_per_unit: Mapped[int] = mapped_column(Integer)

    line: Mapped[EventQuotationLine] = relationship(back_populates="flowers")
    flower_type: Mapped[FlowerType] = relationship(lazy="joined")


# =====================================================================
# Dự án sự kiện (booking đã xác nhận)
# =====================================================================
class ProjectStatus(enum.StrEnum):
    CONFIRMED = "confirmed"
    PLANNING = "planning"
    PREPARING = "preparing"
    READY = "ready"
    DELIVERING = "delivering"
    SETUP = "setup"
    TEARDOWN = "teardown"  # chỉ khi có tháo dỡ
    COMPLETED = "completed"
    CANCELLED = "cancelled"


class StockStatus(enum.StrEnum):
    NONE = "none"  # chưa giữ hoa
    RESERVED = "reserved"  # đã giữ hoa (trừ kho qua sổ kho)
    RELEASED = "released"  # đã nhả lại (hủy / giữ lại sau)


class EventProject(TimestampMixin, Base):
    __tablename__ = "event_projects"
    __table_args__ = (
        CheckConstraint("total_amount >= 0", name="total_non_negative"),
        CheckConstraint(
            "deposit_required >= 0 AND deposit_required <= total_amount", name="deposit_range"
        ),
        CheckConstraint(
            "event_ends_at IS NULL OR event_ends_at > event_starts_at", name="event_window"
        ),
        Index("ix_event_projects_status_start", "status", "event_starts_at"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    code: Mapped[str] = mapped_column(String(20), unique=True)  # DA-261129-7K2Q
    quotation_id: Mapped[int] = mapped_column(
        ForeignKey("event_quotations.id", ondelete="RESTRICT"), index=True
    )
    # UNIQUE: một báo giá được chấp nhận chỉ tạo đúng một dự án (chống chuyển đổi trùng)
    quotation_version_id: Mapped[int] = mapped_column(
        ForeignKey("event_quotation_versions.id", ondelete="RESTRICT"), unique=True
    )
    inquiry_id: Mapped[int | None] = mapped_column(
        ForeignKey("event_inquiries.id", ondelete="SET NULL"), index=True
    )
    status: Mapped[ProjectStatus] = mapped_column(
        _str_enum(ProjectStatus, "event_project_status"), default=ProjectStatus.CONFIRMED
    )
    stock_status: Mapped[StockStatus] = mapped_column(
        _str_enum(StockStatus, "event_stock_status"), default=StockStatus.NONE
    )

    customer_name: Mapped[str] = mapped_column(String(120))
    customer_phone: Mapped[str] = mapped_column(String(20))
    customer_email: Mapped[str | None] = mapped_column(String(255))
    business_name: Mapped[str | None] = mapped_column(String(200))
    title: Mapped[str] = mapped_column(String(200))
    category_id: Mapped[int | None] = mapped_column(
        ForeignKey("event_categories.id", ondelete="SET NULL")
    )
    event_starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    event_ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    venue_name: Mapped[str | None] = mapped_column(String(200))
    venue_address: Mapped[str | None] = mapped_column(String(500))
    contact_person: Mapped[str | None] = mapped_column(String(120))
    contact_phone: Mapped[str | None] = mapped_column(String(20))
    requirements: Mapped[str | None] = mapped_column(Text)

    # Hậu cần (giờ thực tế theo múi giờ shop, lưu UTC)
    delivery_starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    delivery_ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    setup_starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    setup_ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    teardown_required: Mapped[bool] = mapped_column(Boolean, default=False, server_default="false")
    teardown_starts_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    teardown_ends_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    transport_notes: Mapped[str | None] = mapped_column(Text)

    total_amount: Mapped[int] = mapped_column(BigInteger)
    deposit_required: Mapped[int] = mapped_column(BigInteger, default=0)
    internal_notes: Mapped[str | None] = mapped_column(Text)
    customer_notes: Mapped[str | None] = mapped_column(Text)
    cancelled_reason: Mapped[str | None] = mapped_column(String(500))

    quotation_version: Mapped[EventQuotationVersion] = relationship(lazy="joined")
    assignments: Mapped[list["EventStaffAssignment"]] = relationship(
        order_by="EventStaffAssignment.starts_at", lazy="selectin", viewonly=True
    )
    payments: Mapped[list["EventPayment"]] = relationship(
        order_by="EventPayment.id", lazy="selectin", viewonly=True
    )


class EventProjectActivity(Base):
    __tablename__ = "event_project_activities"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("event_projects.id", ondelete="CASCADE"), index=True
    )
    kind: Mapped[str] = mapped_column(String(20))  # created|status|updated|note|stock|payment|staff
    from_status: Mapped[str | None] = mapped_column(String(20))
    to_status: Mapped[str | None] = mapped_column(String(20))
    note: Mapped[str | None] = mapped_column(Text)
    data: Mapped[dict | None] = mapped_column(JSONB)
    actor_id: Mapped[int | None] = mapped_column(ForeignKey("staff_users.id", ondelete="SET NULL"))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class EventStaffAssignment(Base):
    """Phân công nhân viên cho dự án trong một khoảng thời gian (dùng để chặn trùng lịch)."""

    __tablename__ = "event_staff_assignments"
    __table_args__ = (
        CheckConstraint("ends_at > starts_at", name="window_positive"),
        Index("ix_event_staff_assignments_staff_window", "staff_id", "starts_at", "ends_at"),
    )

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("event_projects.id", ondelete="CASCADE"), index=True
    )
    staff_id: Mapped[int] = mapped_column(ForeignKey("staff_users.id", ondelete="RESTRICT"))
    role: Mapped[str] = mapped_column(String(60))  # bó hoa, giao hàng, dựng, tháo dỡ…
    starts_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    ends_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    note: Mapped[str | None] = mapped_column(String(300))


class EventPaymentKind(enum.StrEnum):
    DEPOSIT = "deposit"
    BALANCE = "balance"
    REFUND = "refund"


class EventPayment(Base):
    """Khoản thu/hoàn cho dự án sự kiện (chuyển khoản, tiền mặt…), do chủ shop ghi nhận.

    Tách khỏi `payments` của đơn lẻ: thanh toán đơn lẻ gắn chặt với cổng online + giữ chỗ
    15 phút; sự kiện thường cọc và tất toán bằng chuyển khoản theo nhiều đợt.
    """

    __tablename__ = "event_payments"
    __table_args__ = (CheckConstraint("amount > 0", name="amount_positive"),)

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("event_projects.id", ondelete="RESTRICT"), index=True
    )
    kind: Mapped[EventPaymentKind] = mapped_column(
        _str_enum(EventPaymentKind, "event_payment_kind")
    )
    amount: Mapped[int] = mapped_column(BigInteger)
    method: Mapped[str] = mapped_column(String(30))  # bank_transfer | cash | card | other
    reference: Mapped[str | None] = mapped_column(String(100))
    received_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    note: Mapped[str | None] = mapped_column(String(500))
    recorded_by_id: Mapped[int | None] = mapped_column(
        ForeignKey("staff_users.id", ondelete="SET NULL")
    )
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())


class EventAllocation(Base):
    """Hoa đang giữ cho dự án: lấy bao nhiêu cành từ lô nào (FEFO). Mỗi lần giữ ghi RESERVE
    vào sổ kho với `event_project_id`; nhả thì ghi RELEASE và xóa dòng phân bổ."""

    __tablename__ = "event_allocations"
    __table_args__ = (CheckConstraint("quantity > 0", name="quantity_positive"),)

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    project_id: Mapped[int] = mapped_column(
        ForeignKey("event_projects.id", ondelete="RESTRICT"), index=True
    )
    batch_id: Mapped[int] = mapped_column(ForeignKey("batches.id", ondelete="RESTRICT"), index=True)
    flower_type_id: Mapped[int] = mapped_column(ForeignKey("flower_types.id", ondelete="RESTRICT"))
    quantity: Mapped[int] = mapped_column(Integer)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    batch: Mapped[Batch] = relationship(lazy="joined")
