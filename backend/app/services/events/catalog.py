"""Catalog dịch vụ sự kiện: danh mục, dịch vụ, gói. Chủ shop cấu hình toàn bộ."""

from collections.abc import Sequence
from typing import Literal

from sqlalchemy import exists, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.errors import AppError, ConflictError, NotFoundError
from app.core.text import slugify
from app.models import (
    BouquetTemplate,
    EventCategory,
    EventInquiry,
    EventPackage,
    EventPackageItem,
    EventQuotationLine,
    EventQuotationVersion,
    EventService,
    PackageType,
)
from app.schemas.events import (
    CategoryCreate,
    CategoryUpdate,
    PackageCreate,
    PackageItemIn,
    PackageUpdate,
    ServiceCreate,
    ServiceUpdate,
)
from app.services.events.common import apply_patch, commit_unique, ilike_any, page


async def _unique_slug(session: AsyncSession, model, base: str, exclude_id: int | None) -> str:
    base = base or "dich-vu"
    stmt = select(model.slug).where((model.slug == base) | model.slug.like(f"{base}-%"))
    if exclude_id is not None:
        stmt = stmt.where(model.id != exclude_id)
    taken = set((await session.scalars(stmt)).all())
    if base not in taken:
        return base
    n = 2
    while f"{base}-{n}" in taken:
        n += 1
    return f"{base}-{n}"


# =====================================================================
# Danh mục
# =====================================================================
async def list_categories(
    session: AsyncSession, *, include_inactive: bool = True
) -> Sequence[EventCategory]:
    stmt = select(EventCategory).order_by(EventCategory.display_order, EventCategory.name)
    if not include_inactive:
        stmt = stmt.where(EventCategory.is_active.is_(True))
    return (await session.scalars(stmt)).all()


async def get_category(session: AsyncSession, category_id: int) -> EventCategory:
    category = await session.get(EventCategory, category_id)
    if category is None:
        raise NotFoundError("Event category not found")
    return category


async def create_category(session: AsyncSession, data: CategoryCreate) -> EventCategory:
    values = data.model_dump()
    values["slug"] = data.slug or await _unique_slug(
        session, EventCategory, slugify(data.name), None
    )
    category = EventCategory(**values)
    session.add(category)
    await commit_unique(session, "Category with this name or slug")
    await session.refresh(category)
    return category


async def update_category(
    session: AsyncSession, category_id: int, data: CategoryUpdate
) -> EventCategory:
    category = await get_category(session, category_id)
    apply_patch(
        category,
        data.model_dump(exclude_unset=True),
        required={"name", "slug", "description", "display_order", "is_active"},
    )
    await commit_unique(session, "Category with this name or slug")
    await session.refresh(category)
    return category


async def delete_category(session: AsyncSession, category_id: int) -> None:
    """Chỉ xóa được danh mục chưa dùng ở đâu; đã dùng thì ẩn (`is_active=false`)."""
    category = await get_category(session, category_id)
    used = await session.scalar(
        select(
            exists().where(EventService.category_id == category_id)
            | exists().where(EventPackage.category_id == category_id)
            | exists().where(EventInquiry.category_id == category_id)
            | exists().where(EventQuotationVersion.category_id == category_id)
        )
    )
    if used:
        raise ConflictError("Category is in use — deactivate it instead", code="IN_USE")
    await session.delete(category)
    await session.commit()


async def _active_category(session: AsyncSession, category_id: int) -> EventCategory:
    category = await get_category(session, category_id)
    if not category.is_active:
        raise AppError("Event category is inactive", code="INACTIVE_CATEGORY")
    return category


async def _check_event_types(session: AsyncSession, slugs: list[str] | None) -> None:
    if not slugs:
        return
    found = set(
        await session.scalars(select(EventCategory.slug).where(EventCategory.slug.in_(slugs)))
    )
    unknown = sorted(set(slugs) - found)
    if unknown:
        raise AppError("Unknown event types", code="UNKNOWN_EVENT_TYPE", extra={"slugs": unknown})


# =====================================================================
# Dịch vụ
# =====================================================================
ServiceSort = Literal["display_order", "name", "-created_at", "starting_price"]


async def list_services(
    session: AsyncSession,
    *,
    public: bool,
    category_id: int | None = None,
    category_slug: str | None = None,
    event_type: str | None = None,
    q: str | None = None,
    is_active: bool | None = None,
    sort: ServiceSort = "display_order",
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[EventService], int]:
    stmt = select(EventService).join(EventService.category)
    if public:
        stmt = stmt.where(EventService.is_active.is_(True), EventCategory.is_active.is_(True))
    elif is_active is not None:
        stmt = stmt.where(EventService.is_active.is_(is_active))
    if category_id is not None:
        stmt = stmt.where(EventService.category_id == category_id)
    if category_slug:
        stmt = stmt.where(EventCategory.slug == category_slug)
    if event_type:
        # Dịch vụ thuộc danh mục đó HOẶC khai báo áp dụng cho loại sự kiện đó
        stmt = stmt.where(
            (EventCategory.slug == event_type)
            | EventService.event_type_slugs.contains([event_type])
        )
    search = ilike_any(q, EventService.name, EventService.description)
    if search is not None:
        stmt = stmt.where(search)
    order = {
        "display_order": (EventService.display_order, EventService.name),
        "name": (EventService.name,),
        "-created_at": (EventService.created_at.desc(),),
        "starting_price": (EventService.starting_price.asc().nulls_last(), EventService.name),
    }[sort]
    return await page(session, stmt.order_by(*order, EventService.id), limit, offset)


async def get_service(session: AsyncSession, service_id: int) -> EventService:
    service = await session.scalar(
        select(EventService)
        .where(EventService.id == service_id)
        .execution_options(populate_existing=True)
    )
    if service is None:
        raise NotFoundError("Event service not found")
    return service


async def get_public_service(session: AsyncSession, slug: str) -> EventService:
    service = await session.scalar(
        select(EventService)
        .join(EventService.category)
        .where(
            EventService.slug == slug,
            EventService.is_active.is_(True),
            EventCategory.is_active.is_(True),
        )
    )
    if service is None:
        raise NotFoundError("Event service not found")
    return service


async def create_service(session: AsyncSession, data: ServiceCreate) -> EventService:
    await _active_category(session, data.category_id)
    await _check_event_types(session, data.event_type_slugs)
    values = {k: v for k, v in data.model_dump().items() if v is not None}
    values["slug"] = data.slug or await _unique_slug(
        session, EventService, slugify(data.name), None
    )
    service = EventService(**values)
    session.add(service)
    await commit_unique(session, "Service with this slug")
    return await get_service(session, service.id)


async def update_service(
    session: AsyncSession, service_id: int, data: ServiceUpdate
) -> EventService:
    service = await get_service(session, service_id)
    changes = data.model_dump(exclude_unset=True)
    if changes.get("category_id") is not None and changes["category_id"] != service.category_id:
        await _active_category(session, changes["category_id"])
    await _check_event_types(session, changes.get("event_type_slugs"))
    apply_patch(
        service,
        changes,
        required={
            "category_id",
            "name",
            "slug",
            "pricing_model",
            "image_urls",
            "event_type_slugs",
            "attributes",
            "is_available",
            "is_active",
            "display_order",
            "description",
        },
    )
    await commit_unique(session, "Service with this slug")
    session.expire(service)
    return await get_service(session, service_id)


async def delete_service(session: AsyncSession, service_id: int) -> None:
    """Xóa cứng chỉ khi chưa nằm trong gói / báo giá nào; ngược lại phải ẩn."""
    service = await get_service(session, service_id)
    used = await session.scalar(
        select(
            exists().where(EventPackageItem.service_id == service_id)
            | exists().where(EventQuotationLine.service_id == service_id)
        )
    )
    if used:
        raise ConflictError(
            "Service is used by packages or quotations — deactivate it instead", code="IN_USE"
        )
    await session.delete(service)
    await session.commit()


# =====================================================================
# Gói
# =====================================================================
async def _validate_items(session: AsyncSession, items: list[PackageItemIn]) -> None:
    service_ids = {i.service_id for i in items if i.service_id is not None}
    template_ids = {i.template_id for i in items if i.template_id is not None}
    if service_ids:
        found = set(
            await session.scalars(select(EventService.id).where(EventService.id.in_(service_ids)))
        )
        if missing := sorted(service_ids - found):
            raise AppError(
                "Unknown services", code="UNKNOWN_SERVICE", extra={"service_ids": missing}
            )
    if template_ids:
        found = set(
            await session.scalars(
                select(BouquetTemplate.id).where(BouquetTemplate.id.in_(template_ids))
            )
        )
        if missing := sorted(template_ids - found):
            raise AppError(
                "Unknown bouquet templates",
                code="UNKNOWN_TEMPLATE",
                extra={"template_ids": missing},
            )


def _check_package(package: EventPackage) -> None:
    if (package.package_type == PackageType.RECURRING) != (package.recurrence is not None):
        raise AppError(
            "Recurring packages need `recurrence` (weekly|monthly); one-time packages must not",
            code="INVALID_RECURRENCE",
        )
    if (
        package.price_from is not None
        and package.price_to is not None
        and package.price_to < package.price_from
    ):
        raise AppError("price_to must be >= price_from", code="INVALID_PRICE_RANGE")


def _items(items: list[PackageItemIn]) -> list[EventPackageItem]:
    return [EventPackageItem(position=i, **item.model_dump()) for i, item in enumerate(items)]


PackageSort = Literal["display_order", "name", "-created_at", "price_from"]


async def list_packages(
    session: AsyncSession,
    *,
    public: bool,
    category_id: int | None = None,
    category_slug: str | None = None,
    package_type: PackageType | None = None,
    q: str | None = None,
    is_active: bool | None = None,
    sort: PackageSort = "display_order",
    limit: int = 50,
    offset: int = 0,
) -> tuple[list[EventPackage], int]:
    stmt = select(EventPackage).join(EventPackage.category)
    if public:
        stmt = stmt.where(EventPackage.is_active.is_(True), EventCategory.is_active.is_(True))
    elif is_active is not None:
        stmt = stmt.where(EventPackage.is_active.is_(is_active))
    if category_id is not None:
        stmt = stmt.where(EventPackage.category_id == category_id)
    if category_slug:
        stmt = stmt.where(EventCategory.slug == category_slug)
    if package_type is not None:
        stmt = stmt.where(EventPackage.package_type == package_type)
    search = ilike_any(q, EventPackage.name, EventPackage.description)
    if search is not None:
        stmt = stmt.where(search)
    order = {
        "display_order": (EventPackage.display_order, EventPackage.name),
        "name": (EventPackage.name,),
        "-created_at": (EventPackage.created_at.desc(),),
        "price_from": (EventPackage.price_from.asc().nulls_last(), EventPackage.name),
    }[sort]
    return await page(session, stmt.order_by(*order, EventPackage.id), limit, offset)


async def get_package(session: AsyncSession, package_id: int) -> EventPackage:
    package = await session.scalar(
        select(EventPackage)
        .where(EventPackage.id == package_id)
        .execution_options(populate_existing=True)
    )
    if package is None:
        raise NotFoundError("Event package not found")
    return package


async def get_public_package(session: AsyncSession, slug: str) -> EventPackage:
    package = await session.scalar(
        select(EventPackage)
        .join(EventPackage.category)
        .where(
            EventPackage.slug == slug,
            EventPackage.is_active.is_(True),
            EventCategory.is_active.is_(True),
        )
    )
    if package is None:
        raise NotFoundError("Event package not found")
    return package


async def create_package(session: AsyncSession, data: PackageCreate) -> EventPackage:
    await _active_category(session, data.category_id)
    await _validate_items(session, data.items)
    values = {k: v for k, v in data.model_dump(exclude={"items"}).items() if v is not None}
    values["slug"] = data.slug or await _unique_slug(
        session, EventPackage, slugify(data.name), None
    )
    package = EventPackage(**values, items=_items(data.items))
    _check_package(package)
    session.add(package)
    await commit_unique(session, "Package with this slug")
    return await get_package(session, package.id)


async def update_package(
    session: AsyncSession, package_id: int, data: PackageUpdate
) -> EventPackage:
    package = await get_package(session, package_id)
    changes = data.model_dump(exclude_unset=True)
    if changes.get("category_id") is not None and changes["category_id"] != package.category_id:
        await _active_category(session, changes["category_id"])
    apply_patch(
        package,
        changes,
        required={
            "category_id",
            "name",
            "slug",
            "package_type",
            "decoration_areas",
            "image_urls",
            "is_customizable",
            "is_active",
            "display_order",
            "description",
        },
    )
    _check_package(package)
    await commit_unique(session, "Package with this slug")
    return await get_package(session, package_id)


async def replace_package_items(
    session: AsyncSession, package_id: int, items: list[PackageItemIn]
) -> EventPackage:
    package = await get_package(session, package_id)
    await _validate_items(session, items)
    package.items.clear()
    await session.flush()
    package.items.extend(_items(items))
    await session.commit()
    return await get_package(session, package_id)


async def delete_package(session: AsyncSession, package_id: int) -> None:
    package = await get_package(session, package_id)
    used = await session.scalar(select(exists().where(EventInquiry.package_id == package_id)))
    if used:
        raise ConflictError(
            "Package was chosen by customer inquiries — deactivate it instead", code="IN_USE"
        )
    await session.delete(package)
    await session.commit()
