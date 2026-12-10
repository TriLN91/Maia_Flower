"""Thư viện ảnh: tải lên, kiểm tra loại file, dùng lại ảnh trùng, phục vụ có cache, xóa an toàn."""

import struct
import zlib


# PNG 1×1 hợp lệ (tự dựng, không cần thư viện ảnh)
def _png(color: bytes = b"\x00\x00\x00") -> bytes:
    def chunk(kind: bytes, data: bytes) -> bytes:
        return (
            struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))
        )

    ihdr = struct.pack(">IIBBBBB", 1, 1, 8, 2, 0, 0, 0)
    idat = zlib.compress(b"\x00" + color)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")


async def _upload(client, headers, data: bytes, name="a.png", **form):
    return await client.post(
        "/api/v1/admin/media",
        files={"file": (name, data, "image/png")},
        data={k: str(v) for k, v in form.items()},
        headers=headers,
    )


async def test_upload_serve_and_dedupe(client, owner_headers):
    r = await _upload(client, owner_headers, _png(), alt="Bó hồng", width=1, height=1)
    assert r.status_code == 201, r.text
    body = r.json()
    assert body["content_type"] == "image/png"
    assert body["url"].endswith(f"/api/v1/media/{body['id']}")
    assert (body["alt"], body["width"], body["used_by"]) == ("Bó hồng", 1, [])

    img = await client.get(f"/api/v1/media/{body['id']}")
    assert img.status_code == 200
    assert img.headers["content-type"] == "image/png"
    assert "immutable" in img.headers["cache-control"]
    assert img.content == _png()
    again = await client.get(
        f"/api/v1/media/{body['id']}", headers={"If-None-Match": img.headers["etag"]}
    )
    assert again.status_code == 304

    # Cùng nội dung -> trả lại ảnh cũ, không lưu bản sao
    dup = await _upload(client, owner_headers, _png(), name="khac.png")
    assert dup.json()["id"] == body["id"]
    listing = await client.get("/api/v1/admin/media", headers=owner_headers)
    assert listing.json()["total"] == 1


async def test_rejects_non_images_and_staff(client, owner_headers, staff_headers):
    svg = b'<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'
    r = await _upload(client, owner_headers, svg, name="x.svg")
    assert (r.status_code, r.json()["code"]) == (400, "UNSUPPORTED_IMAGE")
    r = await _upload(client, owner_headers, b"")
    assert r.json()["code"] == "EMPTY_FILE"
    r = await _upload(client, staff_headers, _png())
    assert r.status_code == 403
    assert (await client.get("/api/v1/media/999")).status_code == 404


async def test_delete_blocked_while_in_use(client, owner_headers):
    up = (await _upload(client, owner_headers, _png(b"\xff\x00\x00"))).json()
    r = await client.post(
        "/api/v1/admin/flower-types",
        json={"name": "Hồng", "color": "đỏ", "vase_life_days": 7, "image_url": up["url"]},
        headers=owner_headers,
    )
    assert r.status_code == 201, r.text
    fid = r.json()["id"]

    listing = (await client.get("/api/v1/admin/media", headers=owner_headers)).json()
    assert listing["items"][0]["used_by"] == [{"kind": "flower_type", "id": fid, "name": "Hồng"}]

    r = await client.delete(f"/api/v1/admin/media/{up['id']}", headers=owner_headers)
    assert (r.status_code, r.json()["code"]) == (409, "IN_USE")
    assert r.json()["extra"]["used_by"][0]["id"] == fid

    # Gỡ ảnh khỏi loại hoa rồi mới xóa được
    await client.patch(
        f"/api/v1/admin/flower-types/{fid}", json={"image_url": None}, headers=owner_headers
    )
    r = await client.patch(
        f"/api/v1/admin/media/{up['id']}", json={"alt": "Hồng đỏ"}, headers=owner_headers
    )
    assert r.json()["alt"] == "Hồng đỏ"
    r = await client.delete(f"/api/v1/admin/media/{up['id']}", headers=owner_headers)
    assert r.status_code == 204
    assert (await client.get(f"/api/v1/media/{up['id']}")).status_code == 404


async def test_event_service_images_count_as_usage(client, owner_headers):
    up = (await _upload(client, owner_headers, _png(b"\x00\xff\x00"))).json()
    cat = (
        await client.post(
            "/api/v1/admin/events/categories", json={"name": "Cưới thử"}, headers=owner_headers
        )
    ).json()["id"]
    r = await client.post(
        "/api/v1/admin/events/services",
        json={
            "category_id": cat,
            "name": "Cổng hoa",
            "image_urls": ["https://example.com/a.jpg", up["url"]],
        },
        headers=owner_headers,
    )
    assert r.status_code == 201, r.text
    listing = (await client.get("/api/v1/admin/media", headers=owner_headers)).json()
    assert listing["items"][0]["used_by"][0]["kind"] == "event_service"
