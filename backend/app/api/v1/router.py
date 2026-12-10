from fastapi import APIRouter

from app.api.v1 import (
    admin_catalog,
    admin_delivery,
    admin_event_catalog,
    admin_event_projects,
    admin_event_sales,
    admin_forecast,
    admin_inventory,
    admin_orders,
    admin_pricing,
    auth,
    health,
    media,
    payments,
    shop,
    shop_delivery,
    shop_events,
    shop_orders,
    staff,
)

api_router = APIRouter(prefix="/api/v1")
api_router.include_router(health.router)
api_router.include_router(auth.router)
api_router.include_router(staff.router)
api_router.include_router(admin_catalog.router)
api_router.include_router(admin_inventory.router)
api_router.include_router(shop.router)
api_router.include_router(shop_orders.router)
api_router.include_router(admin_orders.router)
api_router.include_router(shop_delivery.router)
api_router.include_router(admin_delivery.router)
api_router.include_router(payments.router)
api_router.include_router(admin_pricing.router)
api_router.include_router(admin_forecast.router)
api_router.include_router(admin_event_catalog.router)
api_router.include_router(admin_event_sales.router)
api_router.include_router(admin_event_projects.router)
api_router.include_router(shop_events.router)
api_router.include_router(media.router)
