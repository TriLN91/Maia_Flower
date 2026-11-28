"""Fixture dùng chung cho test mảng sự kiện (nạp qua `pytest_plugins` trong conftest)."""

from collections.abc import Awaitable, Callable
from datetime import UTC, datetime, timedelta
from typing import Any

import pytest
from httpx import AsyncClient
from sqlalchemy import update

from app.core.db import SessionLocal
from app.models import StaffRole

API = "/api/v1"
EV = f"{API}/admin/events"
SHOP = f"{API}/shop/events"


def iso(dt: datetime) -> str:
    return dt.isoformat()


def soon(days: float = 2, hours: float = 0) -> datetime:
    """Mốc thời gian tương lai làm tròn tới giờ (UTC)."""
    base = datetime.now(UTC).replace(minute=0, second=0, microsecond=0)
    return base + timedelta(days=days, hours=hours)


@pytest.fixture
async def staff_headers(make_staff, login) -> dict[str, str]:
    await make_staff(email="tho@maiaflower.vn", role=StaffRole.STAFF)
    return await login("tho@maiaflower.vn")


@pytest.fixture
def api(client: AsyncClient, owner_headers):
    """Gọi API với quyền chủ shop và kiểm tra mã trạng thái."""

    async def call(method: str, url: str, body: Any = None, expect: int = 200, headers=None):
        r = await client.request(
            method, url, json=body, headers=owner_headers if headers is None else headers
        )
        assert r.status_code == expect, f"{method} {url} -> {r.status_code}: {r.text}"
        return r.json() if r.content else None

    return call


@pytest.fixture
async def flowers(api) -> dict[str, Any]:
    """2 loại hoa + 1 nhà cung cấp + 1 mẫu bó; `add_batch` nhập lô (có thể lùi ngày nhận)."""
    rose = await api(
        "POST",
        f"{API}/admin/flower-types",
        {"name": "Hồng trắng", "color": "trắng", "vase_life_days": 7, "reference_cost": 9000},
        201,
    )
    baby = await api(
        "POST",
        f"{API}/admin/flower-types",
        {"name": "Baby", "color": "trắng", "vase_life_days": 10, "reference_cost": 3000},
        201,
    )
    supplier = await api("POST", f"{API}/admin/suppliers", {"name": "Vườn Đà Lạt"}, 201)
    template = await api(
        "POST",
        f"{API}/admin/templates",
        {
            "name": "Bó cầm tay cô dâu",
            "price": 800_000,
            "items": [
                {"flower_type_id": rose["id"], "quantity": 10},
                {"flower_type_id": baby["id"], "quantity": 4},
            ],
        },
        201,
    )

    async def add_batch(flower_id: int, quantity: int, days_ago: float = 0, expiry=None) -> int:
        body: dict[str, Any] = {
            "flower_type_id": flower_id,
            "supplier_id": supplier["id"],
            "quantity": quantity,
            "cost_per_stem": 8000,
        }
        if days_ago:
            body["received_at"] = iso(datetime.now(UTC) - timedelta(days=days_ago))
        if expiry is not None:
            body["expected_expiry_at"] = iso(expiry)
        return (await api("POST", f"{API}/admin/batches", body, 201))["id"]

    return {
        "rose": rose["id"],
        "baby": baby["id"],
        "supplier": supplier["id"],
        "template": template["id"],
        "add_batch": add_batch,
    }


@pytest.fixture
async def category(api) -> dict:
    return await api("POST", f"{EV}/categories", {"name": "Tiệc cưới"}, 201)


Factory = Callable[..., Awaitable[dict]]


@pytest.fixture
def make_quotation(api, category, flowers) -> Factory:
    """Báo giá độc lập: 1 dòng hoa (mẫu cô dâu × `bouquets`) + 1 dòng công dựng."""

    async def _make(
        *,
        bouquets: int = 2,
        starts: datetime | None = None,
        deposit_pct: int = 30,
        send: bool = False,
        accept: bool = False,
        **header,
    ) -> dict:
        starts = starts or soon(2)
        body = {
            "customer_name": "Trần Thị Hoa",
            "customer_phone": "0909111222",
            "event_title": "Tiệc cưới Hoa & Nam",
            "category_id": category["id"],
            "event_starts_at": iso(starts),
            "event_ends_at": iso(starts + timedelta(hours=5)),
            "venue_name": "White Palace",
            "deposit_pct": deposit_pct,
            "lines": [
                {
                    "kind": "arrangement",
                    "description": "Hoa cầm tay cô dâu",
                    "template_id": flowers["template"],
                    "quantity": bouquets,
                    "unit_price": 800_000,
                },
                {"kind": "setup", "description": "Công dựng", "quantity": 1, "unit_price": 400_000},
            ],
            **header,
        }
        q = await api("POST", f"{EV}/quotations", body, 201)
        if send or accept:
            q = await api("POST", f"{EV}/quotations/{q['id']}/send", {})
        if accept:
            q = await api("POST", f"{EV}/quotations/{q['id']}/accept", {})
        return q

    return _make


@pytest.fixture
def make_project(api, make_quotation) -> Factory:
    async def _make(*, deposit_paid: bool = True, teardown: bool = False, **kw) -> dict:
        q = await make_quotation(accept=True, **kw)
        project = await api(
            "POST", f"{EV}/quotations/{q['id']}/convert", {"teardown_required": teardown}, 201
        )
        if deposit_paid and project["deposit_required"]:
            project = await api(
                "POST",
                f"{EV}/projects/{project['id']}/payments",
                {"kind": "deposit", "amount": project["deposit_required"]},
                201,
            )
        return project

    return _make


async def set_valid_until(quotation_id: int, day) -> None:
    from app.models import EventQuotationVersion

    async with SessionLocal() as s:
        await s.execute(
            update(EventQuotationVersion)
            .where(EventQuotationVersion.quotation_id == quotation_id)
            .values(valid_until=day)
        )
        await s.commit()
