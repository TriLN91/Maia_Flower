"""CRUD quản trị bổ sung cho entity có sẵn: chi tiết, lọc/tìm, xóa an toàn (đã dùng -> 409)."""

from datetime import time

from app.core.db import SessionLocal
from app.models import DeliverySlot
from tests.event_support import API


async def test_flower_type_detail_filter_and_safe_delete(api, client, staff_headers, flowers):
    ft = f"{API}/admin/flower-types"
    assert (await api("GET", f"{ft}/{flowers['rose']}"))["name"] == "Hồng trắng"
    await api("GET", f"{ft}/9999", expect=404)
    assert [f["name"] for f in await api("GET", f"{ft}?q=baby")] == ["Baby"]

    spare = await api("POST", ft, {"name": "Cúc tana", "color": "trắng", "vase_life_days": 9}, 201)
    await api("PATCH", f"{ft}/{spare['id']}", {"is_active": False})
    assert [f["name"] for f in await api("GET", f"{ft}?is_active=false")] == ["Cúc tana"]

    r = await client.delete(f"{ft}/{spare['id']}", headers=staff_headers)
    assert r.status_code == 403
    await api("DELETE", f"{ft}/{spare['id']}", expect=204)
    # Đang nằm trong công thức mẫu -> không xóa được
    assert (await api("DELETE", f"{ft}/{flowers['rose']}", expect=409))["code"] == "IN_USE"


async def test_supplier_detail_and_safe_delete(api, flowers):
    url = f"{API}/admin/suppliers"
    assert (await api("GET", f"{url}/{flowers['supplier']}"))["name"] == "Vườn Đà Lạt"
    await flowers["add_batch"](flowers["rose"], 10)
    assert (await api("DELETE", f"{url}/{flowers['supplier']}", expect=409))["code"] == "IN_USE"
    other = await api("POST", url, {"name": "Chợ hoa Hồ Thị Kỷ", "phone": "0909 000 111"}, 201)
    assert len(await api("GET", f"{url}?q=hồ thị")) == 1
    await api("DELETE", f"{url}/{other['id']}", expect=204)


async def test_template_safe_delete_and_filter(api, flowers, make_quotation):
    url = f"{API}/admin/templates"
    unused = await api(
        "POST",
        url,
        {
            "name": "Bó thử",
            "price": 100_000,
            "items": [{"flower_type_id": flowers["baby"], "quantity": 3}],
        },
        201,
    )
    assert [t["name"] for t in await api("GET", f"{url}?q=thử")] == ["Bó thử"]
    await api("DELETE", f"{url}/{unused['id']}", expect=204)
    await api("GET", f"{url}/{unused['id']}", expect=404)

    await make_quotation()  # báo giá dùng mẫu cô dâu
    assert (await api("DELETE", f"{url}/{flowers['template']}", expect=409))["code"] == "IN_USE"


async def test_staff_detail(api, make_staff, client, staff_headers):
    user = await make_staff(email="moi@maiaflower.vn")
    assert (await api("GET", f"{API}/staff/{user.id}"))["email"] == "moi@maiaflower.vn"
    await api("GET", f"{API}/staff/9999", expect=404)
    assert (await client.get(f"{API}/staff/{user.id}", headers=staff_headers)).status_code == 403


async def test_delivery_slot_delete(api):
    async with SessionLocal() as s:
        slot = DeliverySlot(start_time=time(6), end_time=time(7), default_capacity=3)
        s.add(slot)
        await s.commit()
        slot_id = slot.id
    await api("DELETE", f"{API}/admin/delivery-slots/{slot_id}", expect=204)
    await api("DELETE", f"{API}/admin/delivery-slots/{slot_id}", expect=404)


async def test_order_search(api):
    page = await api("GET", f"{API}/admin/orders?q=MF-000")
    assert page["total"] == 0 and page["items"] == []
