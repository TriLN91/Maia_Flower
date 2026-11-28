"""Yêu cầu tư vấn sự kiện: gửi công khai, chống spam, quản trị, vòng đời, ghi chú nội bộ."""

from datetime import date, timedelta

import pytest

from app.core.config import get_settings
from tests.event_support import EV, SHOP

BASE = {"customer_name": "Lê Minh Châu", "customer_phone": "0912345678"}


async def test_public_inquiry_minimal_and_tracking(client, category):
    r = await client.post(
        f"{SHOP}/inquiries",
        json={
            **BASE,
            "business_name": "Nhà hàng Sen",
            "category_id": category["id"],
            "event_date": str(date.today() + timedelta(days=30)),
            "guest_count": 300,
            "table_count": 30,
            "preferred_colors": "trắng, xanh lá",
            "budget_min": 20_000_000,
            "budget_max": 40_000_000,
            "customer_email": " Chau@Example.COM ",
        },
    )
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["code"].startswith("EV-") and body["status"] == "new"

    track = await client.get(f"{SHOP}/inquiries/track/{body['tracking_token']}")
    assert track.status_code == 200
    data = track.json()
    # Khách chỉ thấy thông tin tối thiểu — không có ngân sách, phân công, ghi chú
    assert data["status"] == "new" and data["category"]["slug"] == "tiec-cuoi"
    assert not {"budget_max", "assigned_to_id", "customer_phone", "notes"} & data.keys()
    assert (await client.get(f"{SHOP}/inquiries/track/{'x' * 43}")).status_code == 404

    # Chỉ tên + SĐT là bắt buộc
    assert (await client.post(f"{SHOP}/inquiries", json=BASE)).status_code == 201


@pytest.mark.parametrize(
    "patch,code",
    [
        ({"customer_phone": "abc"}, 422),
        ({"customer_name": ""}, 422),
        ({"budget_min": 5, "budget_max": 1}, 422),
        ({"customer_email": "not-an-email"}, 422),
        ({"reference_image_urls": ["javascript:alert(1)"]}, 422),
        ({"event_date": "2020-01-01"}, 400),
        ({"requested_service_ids": [999]}, 400),
        ({"website": "http://spam"}, 400),  # trường bẫy bot
    ],
)
async def test_public_inquiry_validation(client, patch, code):
    r = await client.post(f"{SHOP}/inquiries", json={**BASE, **patch})
    assert r.status_code == code, r.text


async def test_public_inquiry_is_rate_limited(client, monkeypatch):
    monkeypatch.setattr(get_settings(), "rate_limit_enabled", True)
    codes = [(await client.post(f"{SHOP}/inquiries", json=BASE)).status_code for _ in range(4)]
    assert codes == [201, 201, 201, 429]  # tối đa 3 yêu cầu / SĐT / giờ


async def test_admin_lifecycle_notes_assign_and_history(api, client, make_staff, staff_headers):
    token = (await client.post(f"{SHOP}/inquiries", json=BASE)).json()["tracking_token"]
    other = {**BASE, "customer_name": "Phạm Quốc Bảo", "customer_phone": "0987000111"}
    await api("POST", f"{EV}/inquiries", {**other, "source": "phone"}, 201)

    page = await api("GET", f"{EV}/inquiries?status=new&limit=1")
    assert page["total"] == 2 and len(page["items"]) == 1
    page = await api("GET", f"{EV}/inquiries?q=0987000")
    assert [i["customer_name"] for i in page["items"]] == ["Phạm Quốc Bảo"]
    inquiry_id = (await api("GET", f"{EV}/inquiries?q=Châu"))["items"][0]["id"]

    # Thợ bó không xem được yêu cầu (dữ liệu khách + ngân sách)
    assert (await client.get(f"{EV}/inquiries", headers=staff_headers)).status_code == 403

    url = f"{EV}/inquiries/{inquiry_id}"
    await api("PATCH", url, {"venue_name": "GEM Center", "guest_count": 200})
    await api("PATCH", url, {"customer_name": None}, 400)

    await api("POST", f"{url}/status", {"to_status": "contacted", "note": "Đã gọi"})
    r = await api("POST", f"{url}/status", {"to_status": "quotation_sent"}, 400)
    assert r["code"] == "INVALID_TRANSITION"  # do hệ thống đặt khi gửi báo giá
    r = await api("POST", f"{url}/status", {"to_status": "completed"}, 400)
    assert "consultation" in r["extra"]["allowed"]

    staff = await make_staff(email="sale@maiaflower.vn")
    data = await api("POST", f"{url}/assign", {"staff_id": staff.id})
    assert data["assigned_to_id"] == staff.id
    await api("POST", f"{url}/assign", {"staff_id": 9999}, 404)

    await api("POST", f"{url}/notes", {"note": "Khách muốn tông trắng – xanh"}, 201)
    history = await api("GET", f"{url}/history")
    assert [h["kind"] for h in history] == ["created", "updated", "status", "assigned", "note"]

    # Ghi chú nội bộ không lộ ra link của khách
    public = (await client.get(f"{SHOP}/inquiries/track/{token}")).json()
    assert "Khách muốn" not in str(public) and public["status"] == "contacted"

    # Từ chối -> mở lại -> lưu trữ (lưu trữ là cuối, không sửa được nữa)
    await api("POST", f"{url}/status", {"to_status": "rejected"})
    await api("POST", f"{url}/status", {"to_status": "contacted"})
    await api("POST", f"{url}/status", {"to_status": "archived"})
    assert (await api("PATCH", url, {"notes": "x"}, 400))["code"] == "INQUIRY_ARCHIVED"
