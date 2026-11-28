"""Báo giá sự kiện: tính tiền, dòng tùy biến, gửi/khóa, phiên bản, khách xem/chấp nhận, hết hạn."""

from datetime import date, timedelta

from tests.event_support import EV, SHOP, iso, set_valid_until, soon


async def test_totals_discount_tax_deposit_and_template_recipe(api, make_quotation, flowers):
    q = await make_quotation(discount_amount=100_000, tax_pct=8, deposit_pct=30)
    v = q["versions"][0]
    assert q["number"].startswith("BG-") and q["status"] == "draft" and v["version"] == 1
    # 2 × 800.000 + 400.000 = 2.000.000; −100.000; VAT 8% của 1.900.000 = 152.000
    assert (v["subtotal"], v["discount_amount"], v["tax_amount"], v["total"]) == (
        2_000_000,
        100_000,
        152_000,
        2_052_000,
    )
    assert v["deposit_amount"] == 615_600  # 30% của tổng
    # Dòng dùng mẫu bó có sẵn được chép công thức cành (snapshot)
    stems = {f["flower_type_id"]: f["stems_per_unit"] for f in v["lines"][0]["flowers"]}
    assert stems == {flowers["rose"]: 10, flowers["baby"]: 4}

    r = await api("PATCH", f"{EV}/quotations/{q['id']}", {"discount_amount": 9_000_000}, 400)
    assert r["code"] == "DISCOUNT_TOO_LARGE"


async def test_edit_lines_on_draft(api, make_quotation, flowers):
    q = await make_quotation()
    url = f"{EV}/quotations/{q['id']}"
    q = await api(
        "POST",
        f"{url}/lines",
        {
            "kind": "arrangement",
            "description": "Hoa bàn tiệc",
            "area": "Sảnh A",
            "quantity": 20,
            "unit_label": "bàn",
            "unit_price": 300_000,
            "flowers": [{"flower_type_id": flowers["rose"], "stems_per_unit": 7}],
        },
        201,
    )
    v = q["versions"][0]
    assert len(v["lines"]) == 3 and v["subtotal"] == 2_000_000 + 6_000_000
    table_line = v["lines"][2]
    q = await api("PATCH", f"{url}/lines/{table_line['id']}", {"quantity": 10})
    assert q["versions"][0]["subtotal"] == 2_000_000 + 3_000_000
    q = await api("DELETE", f"{url}/lines/{table_line['id']}")
    assert q["versions"][0]["subtotal"] == 2_000_000
    q = await api(
        "PUT",
        f"{url}/lines",
        {"lines": [{"kind": "transport", "description": "Xe tải", "quantity": 2, "unit_price": 0}]},
    )
    assert q["versions"][0]["total"] == 0
    r = await api(
        "POST",
        f"{url}/lines",
        {"kind": "fee", "description": "x", "quantity": 1, "unit_price": 1, "service_id": 404},
        404,
    )
    assert r["code"] == "NOT_FOUND"
    await api(
        "POST",
        f"{url}/lines",
        {"kind": "fee", "description": "x", "quantity": 0, "unit_price": 1},
        422,
    )


async def test_from_inquiry_send_lock_view_revise_accept(api, client, category):
    inquiry = await api(
        "POST",
        f"{EV}/inquiries",
        {
            "customer_name": "Võ Thanh Tâm",
            "customer_phone": "0933444555",
            "business_name": "Công ty ABC",
            "category_id": category["id"],
            "event_date": str(date.today() + timedelta(days=20)),
            "venue_name": "Riverside",
        },
        201,
    )
    q = await api(
        "POST",
        f"{EV}/quotations",
        {
            "inquiry_id": inquiry["id"],
            "internal_notes": "Biên lợi nhuận 35%",
            "lines": [
                {
                    "kind": "service",
                    "description": "Trang trí sân khấu",
                    "quantity": 1,
                    "unit_price": 12_000_000,
                }
            ],
        },
        201,
    )
    v1 = q["versions"][0]
    assert (v1["customer_name"], v1["business_name"], v1["venue_name"]) == (
        "Võ Thanh Tâm",
        "Công ty ABC",
        "Riverside",
    )
    assert v1["event_starts_at"] is not None  # lấy từ ngày sự kiện của yêu cầu

    url = f"{EV}/quotations/{q['id']}"
    q = await api("POST", f"{url}/send", {})
    v1 = q["versions"][0]
    assert v1["status"] == "sent" and v1["public_token"] and v1["valid_until"]
    assert (await api("GET", f"{EV}/inquiries/{inquiry['id']}"))["status"] == "quotation_sent"

    # Đã gửi -> khóa
    assert (await api("PATCH", url, {"tax_pct": 10}, 400))["code"] == "QUOTATION_LOCKED"
    assert (await api("PUT", f"{url}/lines", {"lines": []}, 400))["code"] == "QUOTATION_LOCKED"

    # Khách mở link: thấy giá, không thấy ghi chú nội bộ / số điện thoại
    token1 = v1["public_token"]
    pub = (await client.get(f"{SHOP}/quotations/{token1}")).json()
    assert pub["status"] == "viewed" and pub["total"] == 12_000_000 and pub["can_respond"]
    assert "internal_notes" not in pub and "customer_phone" not in pub
    assert "Biên lợi nhuận" not in str(pub)

    # Sửa đổi: v1 giữ nguyên nội dung (revised), v2 là nháp mới
    q = await api("POST", f"{url}/revise", expect=201)
    assert q["current_version"] == 2
    v1, v2 = q["versions"]
    assert v1["status"] == "revised" and v1["total"] == 12_000_000
    assert v2["status"] == "draft" and v2["public_token"] is None
    assert (await api("GET", f"{EV}/inquiries/{inquiry['id']}"))["status"] == "negotiation"
    q = await api("PATCH", url, {"discount_amount": 2_000_000})
    assert q["versions"][0]["total"] == 12_000_000  # v1 không đổi
    assert q["versions"][1]["total"] == 10_000_000

    # Link cũ không chấp nhận được nữa
    r = await client.post(f"{SHOP}/quotations/{token1}/accept", json={})
    assert r.status_code == 400 and r.json()["code"] == "QUOTATION_SUPERSEDED"
    assert (await client.get(f"{SHOP}/quotations/{token1}")).json()["can_respond"] is False

    q = await api("POST", f"{url}/send", {})
    token2 = q["versions"][1]["public_token"]
    r = await client.post(f"{SHOP}/quotations/{token2}/accept", json={"note": "Đồng ý"})
    assert r.status_code == 200 and r.json()["status"] == "accepted"
    q = await api("GET", url)
    assert q["status"] == "accepted" and q["versions"][1]["decision_note"] == "Đồng ý"
    # Báo giá đã chấp nhận là thỏa thuận — không sửa / không chấp nhận lại
    assert (await api("POST", f"{url}/revise", expect=400))["code"] == "QUOTATION_ACCEPTED"
    r = await client.post(f"{SHOP}/quotations/{token2}/reject", json={})
    assert r.status_code == 400


async def test_send_validation_and_expiry(api, client, make_quotation):
    r = await api(
        "POST",
        f"{EV}/quotations",
        {"lines": [{"kind": "fee", "description": "x", "quantity": 1, "unit_price": 1}]},
        400,
    )
    assert r["code"] == "CUSTOMER_REQUIRED"

    q = await make_quotation(starts=soon(3))
    await api(
        "PATCH", f"{EV}/quotations/{q['id']}", {"event_starts_at": None, "event_ends_at": None}
    )
    r = await api("POST", f"{EV}/quotations/{q['id']}/send", {}, 400)
    assert r["code"] == "EVENT_DATE_REQUIRED"
    await api("PATCH", f"{EV}/quotations/{q['id']}", {"event_starts_at": iso(soon(3))})
    r = await api("POST", f"{EV}/quotations/{q['id']}/send", {"valid_until": "2020-01-01"}, 400)
    assert r["code"] == "INVALID_VALID_UNTIL"

    q = await api("POST", f"{EV}/quotations/{q['id']}/send", {})
    await set_valid_until(q["id"], date.today() - timedelta(days=1))
    token = q["versions"][0]["public_token"]
    r = await client.post(f"{SHOP}/quotations/{token}/accept", json={})
    assert r.status_code == 400 and r.json()["code"] == "QUOTATION_EXPIRED"
    assert (await api("GET", f"{EV}/quotations/{q['id']}"))["status"] == "expired"
    # Hết hạn vẫn sửa đổi được thành phiên bản mới
    q = await api("POST", f"{EV}/quotations/{q['id']}/revise", expect=201)
    assert q["versions"][0]["status"] == "expired" and q["status"] == "draft"


async def test_expire_job_and_listing(api, make_quotation):
    from app.core.db import SessionLocal
    from app.services.events.quotations import expire_overdue

    q1 = await make_quotation(send=True)
    await make_quotation(customer_name="Khách B", customer_phone="0901000002")
    await set_valid_until(q1["id"], date.today() - timedelta(days=2))
    async with SessionLocal() as s:
        assert await expire_overdue(s, date.today()) == 1

    page = await api("GET", f"{EV}/quotations?status=expired")
    assert page["total"] == 1 and page["items"][0]["id"] == q1["id"]
    page = await api("GET", f"{EV}/quotations?q=Khách B")
    assert page["total"] == 1 and page["items"][0]["total"] == 2_000_000


async def test_quotations_are_owner_only(client, staff_headers, make_quotation):
    q = await make_quotation()
    r = await client.get(f"{EV}/quotations/{q['id']}", headers=staff_headers)
    assert r.status_code == 403
    assert (await client.get(f"{EV}/quotations")).status_code == 401
