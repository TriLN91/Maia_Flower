"""Catalog dịch vụ sự kiện: danh mục, dịch vụ, gói — CRUD, phân quyền, phân trang, công khai."""

from tests.event_support import EV, SHOP


async def test_category_crud_and_safe_delete(api, client, staff_headers):
    cat = await api("POST", f"{EV}/categories", {"name": "Khai trương"}, 201)
    assert cat["slug"] == "khai-truong" and cat["is_active"] is True

    await api("POST", f"{EV}/categories", {"name": "Khai trương"}, 409)  # trùng tên
    cat = await api("PATCH", f"{EV}/categories/{cat['id']}", {"display_order": 5})
    assert cat["display_order"] == 5
    await api("PATCH", f"{EV}/categories/{cat['id']}", {"name": None}, 400)

    # Thợ xem được, không sửa được; khách không gọi được API quản trị
    assert (await client.get(f"{EV}/categories", headers=staff_headers)).status_code == 200
    r = await client.post(f"{EV}/categories", json={"name": "X"}, headers=staff_headers)
    assert r.status_code == 403
    assert (await client.get(f"{EV}/categories")).status_code == 401

    # Đang được dịch vụ dùng -> không xóa được, chỉ ẩn
    await api("POST", f"{EV}/services", {"category_id": cat["id"], "name": "Kệ hoa"}, 201)
    r = await api("DELETE", f"{EV}/categories/{cat['id']}", expect=409)
    assert r["code"] == "IN_USE"
    unused = await api("POST", f"{EV}/categories", {"name": "Hội nghị"}, 201)
    await api("DELETE", f"{EV}/categories/{unused['id']}", expect=204)
    await api("GET", f"{EV}/categories/{unused['id']}", expect=404)


async def test_services_filters_pagination_and_public_view(api, client, category):
    other = await api("POST", f"{EV}/categories", {"name": "Nhà hàng"}, 201)
    for i, (name, price) in enumerate(
        [("Hoa cầm tay cô dâu", 900_000), ("Cổng hoa", 5_000_000), ("Hoa bàn tiệc", 350_000)]
    ):
        await api(
            "POST",
            f"{EV}/services",
            {
                "category_id": category["id"],
                "name": name,
                "starting_price": price,
                "pricing_model": "per_unit",
                "display_order": i,
                "notes": "giá nhập nội bộ",
                "event_type_slugs": ["nha-hang"] if name == "Hoa bàn tiệc" else [],
            },
            201,
        )
    hidden = await api(
        "POST",
        f"{EV}/services",
        {"category_id": other["id"], "name": "Hoa quầy lễ tân", "is_active": False},
        201,
    )
    assert hidden["slug"] == "hoa-quay-le-tan"

    page = await api("GET", f"{EV}/services?limit=2&offset=0")
    assert page["total"] == 4 and len(page["items"]) == 2
    page = await api("GET", f"{EV}/services?is_active=true&sort=starting_price")
    assert [s["name"] for s in page["items"]] == ["Hoa bàn tiệc", "Hoa cầm tay cô dâu", "Cổng hoa"]
    page = await api("GET", f"{EV}/services?q=CÔ DÂU")
    assert [s["name"] for s in page["items"]] == ["Hoa cầm tay cô dâu"]

    # Công khai: chỉ dịch vụ đang bật, không có ghi chú nội bộ
    pub = (await client.get(f"{SHOP}/services")).json()
    assert pub["total"] == 3 and "notes" not in pub["items"][0]
    # Lọc theo loại sự kiện: thuộc danh mục đó HOẶC khai báo áp dụng cho nó
    by_type = (await client.get(f"{SHOP}/services?event_type=nha-hang")).json()
    assert [s["name"] for s in by_type["items"]] == ["Hoa bàn tiệc"]
    assert (await client.get(f"{SHOP}/services/cong-hoa")).status_code == 200
    assert (await client.get(f"{SHOP}/services/hoa-quay-le-tan")).status_code == 404

    r = await api(
        "POST",
        f"{EV}/services",
        {"category_id": category["id"], "name": "X", "event_type_slugs": ["khong-co"]},
        400,
    )
    assert r["code"] == "UNKNOWN_EVENT_TYPE"


async def test_package_crud_items_and_rules(api, client, category, flowers):
    service = await api(
        "POST", f"{EV}/services", {"category_id": category["id"], "name": "Cổng hoa"}, 201
    )
    body = {
        "category_id": category["id"],
        "name": "Gói cưới tiêu chuẩn",
        "price_from": 15_000_000,
        "price_to": 25_000_000,
        "decoration_areas": ["Cổng", "Sân khấu", "Bàn tiệc"],
        "items": [
            {"service_id": service["id"], "description": "Cổng hoa tươi", "area": "Cổng"},
            {"template_id": flowers["template"], "description": "Hoa cô dâu", "quantity": 1},
        ],
    }
    pkg = await api("POST", f"{EV}/packages", body, 201)
    assert [i["position"] for i in pkg["items"]] == [0, 1]

    # Gói định kỳ phải có chu kỳ; khoảng giá phải hợp lệ
    r = await api(
        "POST",
        f"{EV}/packages",
        {"category_id": category["id"], "name": "Hoa tuần", "package_type": "recurring"},
        400,
    )
    assert r["code"] == "INVALID_RECURRENCE"
    await api(
        "POST",
        f"{EV}/packages",
        {
            "category_id": category["id"],
            "name": "Hoa nhà hàng hằng tuần",
            "package_type": "recurring",
            "recurrence": "weekly",
        },
        201,
    )
    r = await api("PATCH", f"{EV}/packages/{pkg['id']}", {"price_to": 1_000}, 400)
    assert r["code"] == "INVALID_PRICE_RANGE"

    pkg = await api(
        "PUT",
        f"{EV}/packages/{pkg['id']}/items",
        {"items": [{"description": "Hoa bàn tiệc", "quantity": 20, "unit_label": "bàn"}]},
    )
    assert len(pkg["items"]) == 1 and pkg["items"][0]["quantity"] == 20
    r = await api(
        "PUT",
        f"{EV}/packages/{pkg['id']}/items",
        {"items": [{"description": "x", "service_id": 999}]},
        400,
    )
    assert r["code"] == "UNKNOWN_SERVICE"

    pub = (await client.get(f"{SHOP}/packages?package_type=recurring")).json()
    assert [p["name"] for p in pub["items"]] == ["Hoa nhà hàng hằng tuần"]
    assert (await client.get(f"{SHOP}/packages/goi-cuoi-tieu-chuan")).status_code == 200

    # Dịch vụ đang nằm trong gói -> không xóa cứng
    await api(
        "PUT",
        f"{EV}/packages/{pkg['id']}/items",
        {"items": [{"service_id": service["id"], "description": "Cổng"}]},
    )
    assert (await api("DELETE", f"{EV}/services/{service['id']}", expect=409))["code"] == "IN_USE"
    await api("DELETE", f"{EV}/packages/{pkg['id']}", expect=204)
    await api("DELETE", f"{EV}/services/{service['id']}", expect=204)
