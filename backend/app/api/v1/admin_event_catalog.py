"""Quản trị catalog dịch vụ sự kiện: danh mục, dịch vụ, gói.

Thợ bó xem được (để tư vấn / chuẩn bị); chỉ chủ shop thêm / sửa / xóa.
"""

from collections.abc import Sequence
from typing import Annotated

from fastapi import APIRouter, Query, status

from app.api.deps import CurrentOwner, CurrentStaff, SessionDep
from app.models import EventCategory, EventPackage, EventService, PackageType
from app.schemas.common import Page
from app.schemas.events import (
    CategoryCreate,
    CategoryOut,
    CategoryUpdate,
    PackageAdminOut,
    PackageCreate,
    PackageItemsReplace,
    PackageUpdate,
    ServiceAdminOut,
    ServiceCreate,
    ServiceUpdate,
)
from app.services.events import catalog

router = APIRouter(prefix="/admin/events")
Limit = Annotated[int, Query(ge=1, le=100)]
Offset = Annotated[int, Query(ge=0)]
Search = Annotated[str | None, Query(max_length=100)]


# ---------- Danh mục ----------
@router.get("/categories", response_model=list[CategoryOut], tags=["admin: event catalog"])
async def list_categories(session: SessionDep, _: CurrentStaff) -> Sequence[EventCategory]:
    return await catalog.list_categories(session)


@router.post(
    "/categories",
    response_model=CategoryOut,
    status_code=status.HTTP_201_CREATED,
    tags=["admin: event catalog"],
)
async def create_category(
    session: SessionDep, _: CurrentOwner, body: CategoryCreate
) -> EventCategory:
    return await catalog.create_category(session, body)


@router.get("/categories/{category_id}", response_model=CategoryOut, tags=["admin: event catalog"])
async def get_category(session: SessionDep, _: CurrentStaff, category_id: int) -> EventCategory:
    return await catalog.get_category(session, category_id)


@router.patch(
    "/categories/{category_id}", response_model=CategoryOut, tags=["admin: event catalog"]
)
async def update_category(
    session: SessionDep, _: CurrentOwner, category_id: int, body: CategoryUpdate
) -> EventCategory:
    return await catalog.update_category(session, category_id, body)


@router.delete(
    "/categories/{category_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["admin: event catalog"],
)
async def delete_category(session: SessionDep, _: CurrentOwner, category_id: int) -> None:
    """Chỉ xóa được danh mục chưa dùng; đã dùng thì PATCH `is_active=false`."""
    await catalog.delete_category(session, category_id)


# ---------- Dịch vụ ----------
@router.get("/services", response_model=Page[ServiceAdminOut], tags=["admin: event catalog"])
async def list_services(
    session: SessionDep,
    _: CurrentStaff,
    category_id: int | None = None,
    event_type: Annotated[str | None, Query(max_length=140)] = None,
    is_active: bool | None = None,
    q: Search = None,
    sort: catalog.ServiceSort = "display_order",
    limit: Limit = 50,
    offset: Offset = 0,
) -> Page[ServiceAdminOut]:
    items, total = await catalog.list_services(
        session,
        public=False,
        category_id=category_id,
        event_type=event_type,
        is_active=is_active,
        q=q,
        sort=sort,
        limit=limit,
        offset=offset,
    )
    return Page(
        items=[ServiceAdminOut.model_validate(x) for x in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.post(
    "/services",
    response_model=ServiceAdminOut,
    status_code=status.HTTP_201_CREATED,
    tags=["admin: event catalog"],
)
async def create_service(session: SessionDep, _: CurrentOwner, body: ServiceCreate) -> EventService:
    return await catalog.create_service(session, body)


@router.get("/services/{service_id}", response_model=ServiceAdminOut, tags=["admin: event catalog"])
async def get_service(session: SessionDep, _: CurrentStaff, service_id: int) -> EventService:
    return await catalog.get_service(session, service_id)


@router.patch(
    "/services/{service_id}", response_model=ServiceAdminOut, tags=["admin: event catalog"]
)
async def update_service(
    session: SessionDep, _: CurrentOwner, service_id: int, body: ServiceUpdate
) -> EventService:
    return await catalog.update_service(session, service_id, body)


@router.delete(
    "/services/{service_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["admin: event catalog"],
)
async def delete_service(session: SessionDep, _: CurrentOwner, service_id: int) -> None:
    """Xóa cứng chỉ khi chưa dùng trong gói / báo giá; ngược lại PATCH `is_active=false`."""
    await catalog.delete_service(session, service_id)


# ---------- Gói ----------
@router.get("/packages", response_model=Page[PackageAdminOut], tags=["admin: event catalog"])
async def list_packages(
    session: SessionDep,
    _: CurrentStaff,
    category_id: int | None = None,
    package_type: PackageType | None = None,
    is_active: bool | None = None,
    q: Search = None,
    sort: catalog.PackageSort = "display_order",
    limit: Limit = 50,
    offset: Offset = 0,
) -> Page[PackageAdminOut]:
    items, total = await catalog.list_packages(
        session,
        public=False,
        category_id=category_id,
        package_type=package_type,
        is_active=is_active,
        q=q,
        sort=sort,
        limit=limit,
        offset=offset,
    )
    return Page(
        items=[PackageAdminOut.model_validate(x) for x in items],
        total=total,
        limit=limit,
        offset=offset,
    )


@router.post(
    "/packages",
    response_model=PackageAdminOut,
    status_code=status.HTTP_201_CREATED,
    tags=["admin: event catalog"],
)
async def create_package(session: SessionDep, _: CurrentOwner, body: PackageCreate) -> EventPackage:
    return await catalog.create_package(session, body)


@router.get("/packages/{package_id}", response_model=PackageAdminOut, tags=["admin: event catalog"])
async def get_package(session: SessionDep, _: CurrentStaff, package_id: int) -> EventPackage:
    return await catalog.get_package(session, package_id)


@router.patch(
    "/packages/{package_id}", response_model=PackageAdminOut, tags=["admin: event catalog"]
)
async def update_package(
    session: SessionDep, _: CurrentOwner, package_id: int, body: PackageUpdate
) -> EventPackage:
    return await catalog.update_package(session, package_id, body)


@router.put(
    "/packages/{package_id}/items", response_model=PackageAdminOut, tags=["admin: event catalog"]
)
async def replace_package_items(
    session: SessionDep, _: CurrentOwner, package_id: int, body: PackageItemsReplace
) -> EventPackage:
    """Thay toàn bộ thành phần của gói."""
    return await catalog.replace_package_items(session, package_id, body.items)


@router.delete(
    "/packages/{package_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    tags=["admin: event catalog"],
)
async def delete_package(session: SessionDep, _: CurrentOwner, package_id: int) -> None:
    await catalog.delete_package(session, package_id)
