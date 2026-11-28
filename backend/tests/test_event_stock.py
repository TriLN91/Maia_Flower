"""Giữ hoa cho dự án sự kiện: chính sách, FEFO, sổ kho, nhả, đồng thời, xung đột với đơn lẻ."""

import asyncio
import uuid
from datetime import UTC, datetime, time, timedelta

import pytest
from sqlalchemy import func, select

from app.core.db import SessionLocal
from app.models import (
    Batch,
    DeliverySlot,
    EventAllocation,
    InventoryMovement,
    MovementType,
)
from app.services.delivery_quote import issue_quote
from app.services.inventory import ledger_audit
from tests.event_support import API, EV, soon

# Mẫu cô dâu = 10 hồng + 4 baby; dự án mặc định 2 bó -> 20 hồng + 8 baby


async def available(batch_id: int) -> int:
    async with SessionLocal() as s:
        return (await s.get(Batch, batch_id)).quantity_available


async def ledger_ok() -> bool:
    async with SessionLocal() as s:
        _, mismatches = await ledger_audit(s)
        return not mismatches


async def test_inquiry_and_quotation_never_touch_stock(api, client, flowers, make_quotation):
    rose = await flowers["add_batch"](flowers["rose"], 30)
    await client.post(
        f"{API}/shop/events/inquiries",
        json={"customer_name": "A", "customer_phone": "0909000111"},
    )
    await make_quotation(accept=True)  # đã chấp nhận nhưng chưa thành dự án
    assert await available(rose) == 30


async def test_reserve_policy_deposit_window_and_status(api, flowers, make_project):
    await flowers["add_batch"](flowers["rose"], 40)
    await flowers["add_batch"](flowers["baby"], 40)

    p = await make_project(deposit_paid=False)
    url = f"{EV}/projects/{p['id']}/stock"
    req = await api("GET", url)
    assert req["can_reserve"] is False and req["blockers"] == ["DEPOSIT_REQUIRED"]
    assert {line["required"] for line in req["lines"]} == {20, 8}
    r = await api("POST", f"{url}/reserve", {}, 409)
    assert r["code"] == "DEPOSIT_REQUIRED"

    # Chủ shop chủ động bỏ qua cọc -> ghi vào lịch sử
    p = await api("POST", f"{url}/reserve", {"override_deposit": True, "note": "Khách quen"})
    assert p["stock_status"] == "reserved"
    history = await api("GET", f"{EV}/projects/{p['id']}/history")
    stock_log = next(h for h in history if h["kind"] == "stock")
    assert stock_log["data"]["override_deposit"] is True and stock_log["note"] == "Khách quen"
    assert (await api("POST", f"{url}/reserve", {}, 409))["code"] == "ALREADY_RESERVED"

    # Quá sớm: sự kiện còn 10 ngày (cửa sổ 7 ngày)
    far = await make_project(starts=soon(10))
    r = await api("POST", f"{EV}/projects/{far['id']}/stock/reserve", {}, 409)
    assert r["code"] == "RESERVE_TOO_EARLY"


async def test_fefo_ledger_and_release_to_same_batches(api, flowers, make_project):
    # Lô A hết hạn TRƯỚC khi sự kiện kết thúc -> không được dùng dù hết hạn sớm nhất
    a = await flowers["add_batch"](flowers["rose"], 50, expiry=soon(2, 2))
    b = await flowers["add_batch"](flowers["rose"], 12, days_ago=3)  # hết hạn sau ~4 ngày
    c = await flowers["add_batch"](flowers["rose"], 30)  # hết hạn sau 7 ngày
    baby = await flowers["add_batch"](flowers["baby"], 20)
    p = await make_project()  # 20 hồng + 8 baby, sự kiện kéo dài tới soon(2, 5)

    p = await api("POST", f"{EV}/projects/{p['id']}/stock/reserve", {})
    assert p["stock_status"] == "reserved"
    assert (await available(a), await available(b), await available(c)) == (50, 0, 22)
    assert await available(baby) == 12

    allocs = await api("GET", f"{EV}/projects/{p['id']}/stock/allocations")
    assert sorted((x["batch_id"], x["quantity"]) for x in allocs) == [(b, 12), (c, 8), (baby, 8)]
    async with SessionLocal() as s:
        moves = (
            await s.scalars(
                select(InventoryMovement).where(InventoryMovement.event_project_id == p["id"])
            )
        ).all()
    assert {m.type for m in moves} == {MovementType.RESERVE} and len(moves) == 3
    assert all(m.order_id is None for m in moves)
    assert await ledger_ok()

    req = await api("GET", f"{EV}/projects/{p['id']}/stock")
    assert all(line["still_needed"] == 0 for line in req["lines"])

    p = await api("POST", f"{EV}/projects/{p['id']}/stock/release", {"reason": "Dời ngày"})
    assert p["stock_status"] == "released"
    assert (await available(b), await available(c), await available(baby)) == (12, 30, 20)
    async with SessionLocal() as s:
        assert await s.scalar(select(func.count()).select_from(EventAllocation)) == 0
    assert await ledger_ok()
    r = await api("POST", f"{EV}/projects/{p['id']}/stock/release", {"reason": "x"}, 400)
    assert r["code"] == "NOT_RESERVED"


async def test_insufficient_stock_writes_nothing(api, flowers, make_project):
    rose = await flowers["add_batch"](flowers["rose"], 15)  # cần 20
    baby = await flowers["add_batch"](flowers["baby"], 20)
    p = await make_project()

    req = await api("GET", f"{EV}/projects/{p['id']}/stock")
    rose_line = next(x for x in req["lines"] if x["flower_type_id"] == flowers["rose"])
    assert rose_line["shortage"] == 5 and "OUT_OF_STOCK" in req["blockers"]

    r = await api("POST", f"{EV}/projects/{p['id']}/stock/reserve", {}, 409)
    assert r["code"] == "OUT_OF_STOCK"
    assert r["extra"]["shortages"][0] == {
        "flower_type_id": flowers["rose"],
        "name": "Hồng trắng",
        "needed": 20,
        "available": 15,
    }
    assert (await available(rose), await available(baby)) == (15, 20)  # all-or-nothing
    assert (await api("GET", f"{EV}/projects/{p['id']}"))["stock_status"] == "none"


async def test_cancel_releases_stock(api, flowers, make_project):
    rose = await flowers["add_batch"](flowers["rose"], 25)
    await flowers["add_batch"](flowers["baby"], 10)
    p = await make_project()
    await api("POST", f"{EV}/projects/{p['id']}/stock/reserve", {})
    await api("POST", f"{EV}/projects/{p['id']}/status", {"to_status": "preparing"})
    assert await available(rose) == 5
    p = await api(
        "POST", f"{EV}/projects/{p['id']}/status", {"to_status": "cancelled", "note": "Khách hủy"}
    )
    assert p["stock_status"] == "released" and p["cancelled_reason"] == "Khách hủy"
    assert await available(rose) == 25 and await ledger_ok()


async def test_cannot_release_after_flowers_left_shop(api, flowers, make_project):
    await flowers["add_batch"](flowers["rose"], 25)
    await flowers["add_batch"](flowers["baby"], 10)
    p = await make_project()
    url = f"{EV}/projects/{p['id']}"
    await api("POST", f"{url}/stock/reserve", {})
    for s in ["preparing", "ready", "delivering"]:
        await api("POST", f"{url}/status", {"to_status": s})
    r = await api("POST", f"{url}/stock/release", {"reason": "x"}, 400)
    assert r["code"] == "STOCK_IN_USE"
    r = await api("POST", f"{url}/status", {"to_status": "cancelled"}, 400)
    assert r["code"] == "INVALID_TRANSITION"
    r = await api("PATCH", url, {"event_starts_at": soon(3).isoformat()}, 400)
    assert r["code"] == "STOCK_RESERVED"


async def test_concurrent_reservations_never_oversell(client, owner_headers, flowers, make_project):
    rose = await flowers["add_batch"](flowers["rose"], 50)  # đủ cho 2 dự án (20 + 20), không đủ 3
    await flowers["add_batch"](flowers["baby"], 100)
    projects = [await make_project(customer_phone=f"09090000{i:02d}") for i in range(3)]
    results = await asyncio.gather(
        *(
            client.post(f"{EV}/projects/{p['id']}/stock/reserve", json={}, headers=owner_headers)
            for p in projects
        )
    )
    codes = sorted(r.status_code for r in results)
    assert codes == [200, 200, 409]
    assert await available(rose) == 10 and await ledger_ok()


# ---------------------------------------------------------------- xung đột với đơn lẻ
@pytest.fixture
async def retail(flowers):
    async with SessionLocal() as s:
        slot = DeliverySlot(start_time=time(17), end_time=time(19), default_capacity=100)
        s.add(slot)
        await s.commit()
        slot_id = slot.id

    async def order(client, quantity: int = 1):
        from datetime import date

        token, _ = issue_quote(
            lat=10.78, lng=106.70, distance_km=2.0, provider="test", now=datetime.now(UTC)
        )
        return await client.post(
            f"{API}/shop/orders",
            json={
                "items": [{"template_id": flowers["template"], "quantity": quantity}],
                "customer_name": "Khách lẻ",
                "customer_phone": "0911222333",
                "delivery_address": "12 Nguyễn Huệ, Quận 1",
                "delivery_date": str(date.today() + timedelta(days=1)),
                "slot_id": slot_id,
                "delivery_quote_token": token,
            },
            headers={"Idempotency-Key": str(uuid.uuid4())},
        )

    return order


async def test_event_reservation_and_retail_share_stock(
    api, client, owner_headers, flowers, make_project, retail
):
    await flowers["add_batch"](flowers["rose"], 30)
    await flowers["add_batch"](flowers["baby"], 30)
    p = await make_project()  # 20 hồng
    await api("POST", f"{EV}/projects/{p['id']}/stock/reserve", {})

    # Còn 10 hồng: đơn lẻ 1 bó (10 hồng) được, bó thứ 2 hết hàng
    assert (await retail(client)).status_code == 201
    r = await retail(client)
    assert r.status_code == 409 and r.json()["code"] == "OUT_OF_STOCK"
    assert await ledger_ok()


async def test_concurrent_event_and_retail(client, owner_headers, flowers, make_project, retail):
    rose = await flowers["add_batch"](flowers["rose"], 25)  # dự án cần 20, mỗi đơn lẻ 10
    await flowers["add_batch"](flowers["baby"], 100)
    p = await make_project()
    results = await asyncio.gather(
        client.post(f"{EV}/projects/{p['id']}/stock/reserve", json={}, headers=owner_headers),
        retail(client),
        retail(client),
    )
    left = await available(rose)
    ok = [r.status_code in (200, 201) for r in results]
    # Không bán vượt: số cành đã trừ khớp đúng các yêu cầu thành công, tồn không âm
    assert left >= 0 and 25 - left == 20 * ok[0] + 10 * ok[1] + 10 * ok[2]
    assert any(ok) and not all(ok) and await ledger_ok()


async def test_restock_suggestions_include_unreserved_events(api, flowers, make_project):
    p = await make_project(starts=soon(2))  # trong khoảng phủ của lần nhập tới, chưa giữ kho
    rows = await api("GET", f"{API}/admin/restock-suggestions")
    rose = next(r for r in rows if r["flower_type_id"] == flowers["rose"])
    assert rose["event_qty"] == 20 and rose["suggested_qty"] >= 20
    assert p["stock_status"] == "none"


async def test_demo_reset_clears_event_transactions_consistently(api, flowers, make_project):
    """`seed-demo --reset` xóa lô hàng; dữ liệu sự kiện tham chiếu lô phải được xóa cùng lúc,
    không được để báo giá mất dòng âm thầm. Cấu hình (danh mục) được giữ."""
    from app.models import EventCategory, EventProject, EventQuotationVersion
    from app.seed.demo import _ensure_empty

    await flowers["add_batch"](flowers["rose"], 30)
    await flowers["add_batch"](flowers["baby"], 30)
    p = await make_project()
    await api("POST", f"{EV}/projects/{p['id']}/stock/reserve", {})
    async with SessionLocal() as s:
        await _ensure_empty(s, reset=True)
        for model in (EventProject, EventQuotationVersion, EventAllocation, Batch):
            assert await s.scalar(select(func.count()).select_from(model)) == 0
        assert await s.scalar(select(func.count()).select_from(EventCategory)) == 1
