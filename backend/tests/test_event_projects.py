"""Dự án sự kiện: chuyển đổi từ báo giá, vòng đời, phân quyền thợ, thanh toán, phân công."""

import asyncio

from sqlalchemy import func, select

from app.core.db import SessionLocal
from app.models import EventProject
from tests.event_support import EV, iso, soon


async def test_convert_accepted_quotation_once(api, make_quotation, category):
    draft = await make_quotation()
    r = await api("POST", f"{EV}/quotations/{draft['id']}/convert", {}, 400)
    assert r["code"] == "QUOTATION_NOT_ACCEPTED"

    q = await make_quotation(accept=True)
    p = await api(
        "POST",
        f"{EV}/quotations/{q['id']}/convert",
        {"contact_person": "Chị Mai (wedding planner)", "teardown_required": True},
        201,
    )
    assert p["code"].startswith("DA-") and p["status"] == "confirmed"
    assert p["stock_status"] == "none"  # chuyển đổi chưa giữ hoa
    assert (p["total_amount"], p["deposit_required"]) == (2_000_000, 600_000)
    assert p["payment_state"] == "unpaid" and p["balance_due"] == 2_000_000

    r = await api("POST", f"{EV}/quotations/{q['id']}/convert", {}, 409)
    assert r["code"] == "ALREADY_CONVERTED" and r["extra"]["project_id"] == p["id"]
    assert (await api("GET", f"{EV}/quotations/{q['id']}"))["project_id"] == p["id"]


async def test_concurrent_conversion_creates_one_project(client, owner_headers, make_quotation):
    q = await make_quotation(accept=True)
    url = f"{EV}/quotations/{q['id']}/convert"
    results = await asyncio.gather(
        *(client.post(url, json={}, headers=owner_headers) for _ in range(5))
    )
    assert sorted(r.status_code for r in results) == [201, 409, 409, 409, 409]
    async with SessionLocal() as s:
        assert await s.scalar(select(func.count()).select_from(EventProject)) == 1


async def test_inquiry_follows_project(api, category, flowers):
    inquiry = await api(
        "POST",
        f"{EV}/inquiries",
        {"customer_name": "Đỗ An", "customer_phone": "0909000999", "category_id": category["id"]},
        201,
    )
    starts = soon(2)
    q = await api(
        "POST",
        f"{EV}/quotations",
        {
            "inquiry_id": inquiry["id"],
            "event_starts_at": iso(starts),
            "lines": [
                {
                    "kind": "service",
                    "description": "Trang trí",
                    "quantity": 1,
                    "unit_price": 1_000_000,
                }
            ],
        },
        201,
    )
    await api("POST", f"{EV}/quotations/{q['id']}/send", {})
    await api("POST", f"{EV}/quotations/{q['id']}/accept", {})
    p = await api("POST", f"{EV}/quotations/{q['id']}/convert", {}, 201)
    assert (await api("GET", f"{EV}/inquiries/{inquiry['id']}"))["status"] == "confirmed"

    # Không có dòng hoa -> chuẩn bị không cần giữ kho
    for s in ["planning", "preparing", "ready", "delivering", "setup", "completed"]:
        p = await api("POST", f"{EV}/projects/{p['id']}/status", {"to_status": s})
    assert p["status"] == "completed"
    assert (await api("GET", f"{EV}/inquiries/{inquiry['id']}"))["status"] == "completed"
    r = await api("PATCH", f"{EV}/projects/{p['id']}", {"title": "x"}, 400)
    assert r["code"] == "PROJECT_CLOSED"


async def test_lifecycle_rules_and_staff_view(api, client, staff_headers, make_project, flowers):
    await flowers["add_batch"](flowers["rose"], 50)
    await flowers["add_batch"](flowers["baby"], 50)
    p = await make_project(teardown=True)
    url = f"{EV}/projects/{p['id']}"

    r = await api("POST", f"{url}/status", {"to_status": "preparing"}, 400)
    assert r["code"] == "STOCK_NOT_RESERVED"
    r = await api("POST", f"{url}/status", {"to_status": "completed"}, 400)
    assert r["code"] == "INVALID_TRANSITION" and "planning" in r["extra"]["allowed"]

    # Thợ: chỉ thấy bản vận hành, không có tiền / ghi chú nội bộ; không được hủy / lập kế hoạch
    staff_view = (await client.get(url, headers=staff_headers)).json()
    assert staff_view["title"] and "total_amount" not in staff_view
    assert "payments" not in staff_view and "internal_notes" not in staff_view
    listing = (await client.get(f"{EV}/projects", headers=staff_headers)).json()
    assert listing["items"][0]["total_amount"] is None
    r = await client.post(f"{url}/status", json={"to_status": "planning"}, headers=staff_headers)
    assert r.status_code == 403
    r = await client.patch(url, json={"title": "x"}, headers=staff_headers)
    assert r.status_code == 403
    r = await client.post(f"{url}/stock/reserve", json={}, headers=staff_headers)
    assert r.status_code == 403
    # ...nhưng xem được danh sách hoa cần chuẩn bị
    assert (await client.get(f"{url}/stock", headers=staff_headers)).status_code == 200

    await api("POST", f"{url}/stock/reserve", {})
    for s in ["preparing", "ready", "delivering", "setup"]:
        r = await client.post(f"{url}/status", json={"to_status": s}, headers=staff_headers)
        assert r.status_code == 200, r.text
    r = await api("POST", f"{url}/status", {"to_status": "completed"}, 400)
    assert r["code"] == "TEARDOWN_REQUIRED"
    await api("POST", f"{url}/status", {"to_status": "teardown"})
    p = await api("POST", f"{url}/status", {"to_status": "completed"})
    assert p["stock_status"] == "reserved"  # hoa đã dùng -> không nhả về kho
    history = await api("GET", f"{url}/history")
    assert [h["to_status"] for h in history if h["kind"] == "status"][-1] == "completed"


async def test_logistics_validation(api, make_project):
    p = await make_project(deposit_paid=False)
    url = f"{EV}/projects/{p['id']}"
    start = p["event_starts_at"]
    p = await api(
        "PATCH",
        url,
        {
            "delivery_starts_at": iso(soon(1, 20)),
            "delivery_ends_at": iso(soon(1, 22)),
            "setup_starts_at": iso(soon(1, 22)),
            "setup_ends_at": iso(soon(1, 23)),
            "transport_notes": "Xe 1,5 tấn, cổng sau",
        },
    )
    assert p["transport_notes"] and p["event_starts_at"] == start
    r = await api("PATCH", url, {"setup_ends_at": iso(soon(3))}, 400)
    assert r["code"] == "INVALID_WINDOW"
    r = await api("PATCH", url, {"teardown_starts_at": iso(soon(1))}, 400)
    assert r["code"] == "INVALID_WINDOW"


async def test_payments_and_states(api, make_project):
    p = await make_project(deposit_paid=False)
    url = f"{EV}/projects/{p['id']}/payments"
    p = await api("POST", url, {"kind": "deposit", "amount": 200_000}, 201)
    assert p["payment_state"] == "partial"
    p = await api("POST", url, {"kind": "deposit", "amount": 400_000, "reference": "VCB123"}, 201)
    assert p["payment_state"] == "deposit_paid" and p["amount_paid"] == 600_000
    p = await api("POST", url, {"kind": "balance", "amount": 1_400_000}, 201)
    assert p["payment_state"] == "paid" and p["balance_due"] == 0
    r = await api("POST", url, {"kind": "refund", "amount": 5_000_000}, 400)
    assert r["code"] == "REFUND_TOO_LARGE"
    p = await api("POST", url, {"kind": "refund", "amount": 100_000}, 201)
    assert p["payment_state"] == "deposit_paid" and len(p["payments"]) == 4
    await api("POST", url, {"kind": "deposit", "amount": 0}, 422)


async def test_staff_scheduling_conflicts(api, client, make_staff, make_project, login):
    staff = await make_staff(email="giao@maiaflower.vn")
    a = await make_project(deposit_paid=False)
    b = await make_project(deposit_paid=False, customer_phone="0909222333")
    slot = {
        "staff_id": staff.id,
        "role": "giao + dựng",
        "starts_at": iso(soon(1, 20)),
        "ends_at": iso(soon(1, 23)),
    }
    first = await api("POST", f"{EV}/projects/{a['id']}/assignments", slot, 201)

    overlap = {**slot, "starts_at": iso(soon(1, 22)), "ends_at": iso(soon(2))}
    r = await api("POST", f"{EV}/projects/{b['id']}/assignments", overlap, 409)
    assert r["code"] == "STAFF_CONFLICT" and r["extra"]["conflicts"][0]["project"] == a["code"]
    after = {**slot, "starts_at": iso(soon(1, 23)), "ends_at": iso(soon(2))}  # nối tiếp: hợp lệ
    await api("POST", f"{EV}/projects/{b['id']}/assignments", after, 201)

    # Thợ lọc "dự án của tôi"
    headers = await login("giao@maiaflower.vn")
    mine = (await client.get(f"{EV}/projects?mine=true", headers=headers)).json()
    assert mine["total"] == 2

    # Gỡ phân công -> khung giờ trống lại; dự án hủy không còn chặn lịch
    await api("DELETE", f"{EV}/projects/{a['id']}/assignments/{first['id']}", expect=204)
    await api("POST", f"{EV}/projects/{a['id']}/assignments", slot, 201)
    await api(
        "POST", f"{EV}/projects/{a['id']}/status", {"to_status": "cancelled", "note": "Khách hủy"}
    )
    await api("POST", f"{EV}/projects/{b['id']}/assignments", {**slot, "role": "dựng"}, 201)
    bad = {**slot, "ends_at": slot["starts_at"]}
    await api("POST", f"{EV}/projects/{b['id']}/assignments", bad, 422)
