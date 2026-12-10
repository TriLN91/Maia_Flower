# Dịch vụ hoa sự kiện / B2B

Mở rộng Maia Flower từ bán bó hoa lẻ (B2C) sang dịch vụ hoa cho tiệc cưới, đám hỏi, nhà hàng, khách sạn, sự kiện doanh nghiệp, khai trương, hội nghị, tiệc kỷ niệm và các dự án trang trí riêng.

Phần bán lẻ giữ nguyên: checkout không cần tài khoản, FEFO, giữ hàng 15 phút, thanh toán, giảm giá động, dự báo đều không đổi hành vi. Mảng sự kiện dùng **chung sổ kho và FEFO** với bán lẻ, có lớp giữ hoa riêng.

## 1. Luồng nghiệp vụ

```
Khách gửi yêu cầu ──▶ Chủ shop tư vấn ──▶ Báo giá v1 ──▶ (sửa đổi) v2 … ──▶ Khách chấp nhận
   (không giữ hoa)                          (không giữ hoa)                      (chưa giữ hoa)
                                                                                    │
                       Chuyển thành dự án ◀─────────────────────────────────────────┘
                              │  confirmed
                   Ghi nhận tiền cọc
                              │
                   Giữ hoa (FEFO, qua sổ kho) — trong 7 ngày trước sự kiện
                              │
       planning → preparing → ready → delivering → setup → (teardown) → completed
```

| Bước | Trạng thái | Ai làm |
|---|---|---|
| Yêu cầu | `new → contacted → consultation → negotiation`, thêm `quotation_sent`, `confirmed`, `completed` do hệ thống đặt. Ngoài ra có `rejected`, `cancelled`, `archived`, và mở lại được yêu cầu đã từ chối hoặc đã hủy. | Chủ shop |
| Báo giá (mỗi phiên bản) | `draft → sent → viewed → accepted / rejected / expired`. Khi bị thay bằng phiên bản mới, phiên bản cũ chuyển `revised`. | Chủ shop; khách chấp nhận hoặc từ chối qua link |
| Dự án | `confirmed → planning → preparing → ready → delivering → setup → teardown? → completed`. Hủy được khi chưa giao (`cancelled`). | Chủ shop; thợ làm các bước từ chuẩn bị trở đi |

Yêu cầu tư vấn **không phải** booking. Báo giá được chấp nhận cũng chưa phải dự án: chủ shop phải bấm "chuyển thành dự án" sau khi xác nhận còn nhận được lịch.

## 2. Mô hình dữ liệu

| Bảng | Vai trò |
|---|---|
| `event_categories` | Nhóm dịch vụ / loại sự kiện, do chủ shop cấu hình. Migration tạo sẵn 8 nhóm mặc định. |
| `event_services` | Dịch vụ trong catalog: mô hình giá (`fixed`, `per_unit`, `per_table`, `per_area`, `recurring`, `quote`), giá "từ", số ngày cần đặt trước. Trường `attributes` (JSONB) chứa thuộc tính tùy biến, `event_type_slugs` liệt kê loại sự kiện áp dụng. |
| `event_packages` + `event_package_items` | Gói mẫu, chạy một lần hoặc định kỳ theo tuần/tháng. Giá là **ước tính** (`price_from` / `price_to`). Thành phần là dịch vụ, mẫu bó hoặc mô tả tự do, kèm khu vực trang trí. |
| `event_inquiries` + `event_inquiry_activities` | Yêu cầu của khách, kèm link theo dõi bí mật. Lịch sử ghi lại: tạo, đổi trạng thái, phân công, sửa thông tin, ghi chú nội bộ, báo giá. |
| `event_quotations` | Hồ sơ báo giá (số `BG-…`). Lưu trạng thái của phiên bản mới nhất để lọc danh sách nhanh. |
| `event_quotation_versions` | Một phiên bản báo giá: ảnh chụp thông tin khách và sự kiện, tiền, cọc, điều khoản, hạn hiệu lực, ghi chú cho khách / nội bộ, link cho khách. Index unique có điều kiện đảm bảo mỗi hồ sơ có **tối đa một** phiên bản `accepted`. |
| `event_quotation_lines` | Dòng báo giá tùy biến: hoa, dịch vụ, công, vận chuyển, dựng, tháo dỡ, phí, khác. Ràng buộc CHECK `line_total = quantity × unit_price`. |
| `event_line_flowers` | Số cành mỗi loại hoa cho **một đơn vị** của dòng. Đây là cơ sở tính nhu cầu hoa của dự án. Dòng dùng mẫu bó có sẵn sẽ chép công thức của mẫu vào đây. |
| `event_projects` | Dự án (số `DA-…`), tạo từ đúng một phiên bản đã chấp nhận (`quotation_version_id` UNIQUE). Lưu hậu cần (giờ giao, dựng, tháo dỡ, ghi chú vận chuyển), tổng tiền, cọc yêu cầu, trạng thái giữ hoa. |
| `event_project_activities` | Lịch sử dự án: trạng thái, sửa, ghi chú, giữ/nhả hoa, thanh toán, phân công. |
| `event_staff_assignments` | Phân công nhân viên theo khung giờ, dùng để chặn trùng lịch. |
| `event_payments` | Các khoản cọc / tất toán / hoàn tiền do chủ shop ghi nhận (chuyển khoản, tiền mặt…). |
| `event_allocations` | Hoa đang giữ cho dự án: bao nhiêu cành, từ lô nào. |
| `inventory_movements.event_project_id` | Cột mới. Ràng buộc CHECK `order_id IS NULL OR event_project_id IS NULL`: mỗi dòng sổ kho thuộc **một** nơi dùng hoa. |

Migration: `backend/alembic/versions/20261128_cc39afcbf4b7_event_services_b2b_domain.py`

- Chỉ **thêm** bảng và cột, không đổi dữ liệu cũ. Đã chạy thử lên → xuống → lên; `alembic check` không thấy model lệch.
- Downgrade xóa các bảng mới và cột `event_project_id`. Các dòng sổ kho của sự kiện vẫn còn nên tồn kho không lệch, chỉ mất liên kết tới dự án.

## 3. Báo giá

- **Server luôn tự tính tiền:**
  - `subtotal = Σ dòng`
  - `tax = round((subtotal − discount) × tax_pct)`
  - `total = subtotal − discount + tax`
  - `deposit = round(total × deposit_pct)`
  - Làm tròn nửa lên, toàn bộ bằng số nguyên VNĐ. Giảm giá lớn hơn subtotal bị từ chối.
- Chỉ phiên bản `draft` sửa được. Khi gửi (`send`), phiên bản bị khóa, được cấp link cho khách và đặt hạn hiệu lực (mặc định 14 ngày, cấu hình bằng `EVENT_QUOTE_VALID_DAYS`).
- **Sửa đổi (`revise`):** tạo phiên bản nháp mới chép từ phiên bản cũ. Phiên bản cũ giữ **nguyên nội dung** và chuyển trạng thái `revised`; link cũ không chấp nhận được nữa (`QUOTATION_SUPERSEDED`). Báo giá đã chấp nhận là thỏa thuận nên không sửa đổi được.
- **Hết hạn:** kiểm tra mỗi khi khách xem hoặc phản hồi, cộng thêm job Celery chạy lúc 00:45 hằng đêm.
- **Tạo báo giá:** có thể tạo từ yêu cầu (chép thông tin khách, ngày giờ, địa điểm) hoặc tạo độc lập. Có thể khởi tạo các dòng từ một gói.

## 4. Giữ hoa cho dự án (quan trọng nhất)

**Khi nào giữ:**

1. Yêu cầu tư vấn và báo giá (kể cả báo giá đã chấp nhận) **không** giữ hoa.
2. Chỉ dự án ở `confirmed`, `planning` hoặc `preparing` mới giữ được.
3. Phải đủ tiền cọc. Chủ shop có thể bỏ qua (`override_deposit`); lần bỏ qua này được ghi vào lịch sử.
4. Chỉ giữ trong `EVENT_RESERVE_WINDOW_DAYS` (mặc định 7) ngày trước giờ bắt đầu. Hoa mau hỏng: giữ quá sớm vừa khóa hàng của khách lẻ, vừa không còn tươi tới ngày sự kiện.
5. Muốn chuyển sang `preparing` thì phải giữ hoa xong (nếu báo giá có dòng hoa).

**Giữ thế nào:**

- **Lô dùng được:** lô bán được và **còn hạn tới khi sự kiện kết thúc**. Nếu không có giờ kết thúc, lấy giờ bắt đầu + 6 tiếng. Dùng chung điều kiện `sellable_filter` với checkout.
- **Thứ tự lấy:** FEFO, lô hết hạn sớm nhất được lấy trước. Khóa dòng theo đúng thứ tự `(flower_type_id, expected_expiry_at, id)` như checkout, nên đơn lẻ và sự kiện chạy song song không thể bán trùng hay deadlock.
- **All-or-nothing:** thiếu một loại hoa thì không ghi gì cả, trả `409 OUT_OF_STOCK` kèm danh sách thiếu (cần nhập thêm).
- **Sổ kho:** mỗi lô ghi một dòng `RESERVE` kèm `event_project_id`, đi qua `apply_movement`. Bất biến "tồn = tổng sổ kho" vẫn đúng; API `/admin/inventory/audit` kiểm tra được.
- **Nhả hoa:**
  - Khi hủy dự án, hoặc khi chủ shop chủ động nhả (vd. dời ngày), hệ thống ghi `RELEASE` về **đúng các lô cũ**.
  - Khi hoa đã rời shop (từ `delivering` trở đi) thì không nhả được nữa.
  - Đã giữ hoa thì không đổi được giờ sự kiện: phải nhả hoa, đổi giờ, rồi giữ lại, vì lô được chọn theo hạn dùng tới giờ cũ.
- **Hoàn thành:** hoa đã dùng nên phần phân bổ được giữ lại. Bán lẻ cũng làm vậy (không có bước `SELL`).

**Liên quan tới các phần khác:**

- **Giảm giá động:** tính "sắp hết hạn" từ `quantity_available`, nên hoa đã giữ cho sự kiện tự động không bị tính là hàng thừa.
- **Dự báo bán lẻ:** chỉ học từ `order_allocations`. Sự kiện là nhu cầu lớn, thất thường nên **không** đưa vào mô hình.
- **Gợi ý nhập hàng:** có thêm trường `event_qty`, là số cành của các dự án sắp diễn ra trong khoảng phủ mà **chưa giữ kho**. Số này được cộng thẳng vào lượng nên nhập, không nhân hệ số an toàn vì là nhu cầu đã biết chắc.

## 5. Hậu cần & lịch

- **Không dùng khung giờ giao bán lẻ.** Khung bán lẻ là 2 tiếng và đếm theo số đơn; sự kiện cần giao, dựng, tháo dỡ theo giờ riêng. Dự án lưu `delivery_*`, `setup_*`, `teardown_*`, `transport_notes`.
- **Kiểm tra giờ:** giao phải bắt đầu trước sự kiện, dựng phải xong trước giờ bắt đầu, tháo dỡ phải sau khi sự kiện kết thúc.
- **Phân công nhân viên:**
  - Không cho trùng giờ giữa các dự án còn hoạt động: `409 STAFF_CONFLICT`, kèm mã dự án bị trùng.
  - Hai lần phân công cùng một người được xử lý lần lượt (khóa dòng nhân viên), nên kiểm tra trùng luôn chính xác.
  - Dự án đã hủy không còn chặn lịch.
- Không làm hệ thống quản lý đội xe.

## 6. Phân quyền

Dùng nguyên 2 vai trò sẵn có (`owner`, `staff`), không thêm vai trò mới.

| | Khách | Thợ (`staff`) | Chủ shop (`owner`) |
|---|---|---|---|
| Xem catalog | ✅ chỉ mục đang bật, không thấy ghi chú nội bộ | ✅ | ✅ |
| Sửa catalog | | | ✅ |
| Gửi yêu cầu | ✅ giới hạn 5/IP/10 phút và 3/SĐT/giờ, có bẫy bot | | ✅ nhập hộ |
| Xem yêu cầu | chỉ của mình, qua link, chỉ thấy trạng thái | ❌ | ✅ |
| Báo giá | xem / chấp nhận / từ chối qua link; không thấy ghi chú nội bộ, công thức cành, SĐT | ❌ | ✅ |
| Dự án | | bản vận hành: **không có** tiền, thanh toán, ghi chú nội bộ; lọc "dự án của tôi" | bản đầy đủ |
| Chuyển trạng thái dự án | | chuẩn bị → sẵn sàng → giao → dựng → tháo dỡ → xong | tất cả, kể cả lập kế hoạch và hủy |
| Xem hoa cần chuẩn bị | | ✅ | ✅ |
| Giữ / nhả hoa | | | ✅ |
| Thanh toán, phân công, lịch sử | | | ✅ |

Link của khách dùng token ngẫu nhiên 256 bit và có giới hạn tần suất. Ảnh tham khảo của khách chỉ nhận URL `http(s)` vì khách chưa được tải ảnh lên.

## 7. API

Swagger: `/docs`, các nhóm `admin: event …` và `shop: events`.

**Công khai** (`/api/v1/shop/events`):

| | |
|---|---|
| `GET /categories` | Danh mục |
| `GET /services?category=&event_type=&q=&sort=&limit=&offset=` | Danh sách dịch vụ |
| `GET /services/{slug}` | Chi tiết dịch vụ |
| `GET /packages?category=&package_type=` | Danh sách gói |
| `GET /packages/{slug}` | Chi tiết gói |
| `POST /inquiries` | Gửi yêu cầu |
| `GET /inquiries/track/{token}` | Theo dõi yêu cầu |
| `GET /quotations/{token}` | Xem báo giá |
| `POST /quotations/{token}/accept` | Chấp nhận báo giá |
| `POST /quotations/{token}/reject` | Từ chối báo giá |

**Quản trị** (`/api/v1/admin/events`):

| Nhóm | Endpoint |
|---|---|
| Danh mục | `GET/POST /categories`, `GET/PATCH/DELETE /categories/{id}` |
| Dịch vụ | `GET/POST /services` (phân trang, lọc, tìm, sắp xếp), `GET/PATCH/DELETE /services/{id}` |
| Gói | `GET/POST /packages`, `GET/PATCH/DELETE /packages/{id}`, `PUT /packages/{id}/items` |
| Yêu cầu | `GET/POST /inquiries`, `GET/PATCH /inquiries/{id}`, `POST …/status`, `POST …/assign`, `POST …/notes`, `GET …/history` |
| Báo giá | `GET/POST /quotations`, `GET/PATCH /quotations/{id}`, `PUT/POST …/lines`, `PATCH/DELETE …/lines/{line_id}`, `POST …/send`, `…/revise`, `…/accept`, `…/reject`, `…/convert` |
| Dự án | `GET /projects` (lọc trạng thái, khoảng ngày, `mine`, tìm), `GET/PATCH /projects/{id}`, `POST …/status`, `GET …/history`, `POST …/notes`, `POST/DELETE …/assignments`, `POST …/payments`, `GET …/stock`, `GET …/stock/allocations`, `POST …/stock/reserve`, `POST …/stock/release` |

Mọi lỗi nghiệp vụ trả cùng một dạng `{"detail", "code", "extra"}`. Các mã lỗi mới:

- `INVALID_TRANSITION`
- `QUOTATION_LOCKED`, `QUOTATION_SUPERSEDED`, `QUOTATION_EXPIRED`, `QUOTATION_ACCEPTED`, `QUOTATION_NOT_ACCEPTED`
- `ALREADY_CONVERTED`
- `DEPOSIT_REQUIRED`, `RESERVE_TOO_EARLY`
- `STOCK_NOT_RESERVED`, `STOCK_IN_USE`, `STOCK_RESERVED`
- `STAFF_CONFLICT`
- `DISCOUNT_TOO_LARGE`, `REFUND_TOO_LARGE`
- `IN_USE`

## 8. CRUD bổ sung cho entity cũ

Các danh sách cũ vẫn trả về **mảng** như trước, nên frontend hiện tại không phải sửa.

- **Loại hoa, nhà cung cấp, mẫu bó:**
  - Thêm lọc `?q=&is_active=`.
  - Thêm `GET /{id}` cho loại hoa và nhà cung cấp.
  - Thêm `DELETE /{id}` an toàn: chỉ xóa được bản ghi chưa từng dùng. Đã có lô, đơn, công thức hay báo giá thì trả `409 IN_USE`; khi đó tắt `is_active` để ngừng bán mà vẫn giữ lịch sử.
- **Khung giờ giao:** `DELETE` chỉ được khi khung chưa từng có đơn.
- **Nhân viên:** thêm `GET /staff/{id}`. Không có xóa; khóa tài khoản bằng `is_active`.
- **Đơn hàng:** danh sách có thêm `?q=` để tìm theo mã, tên hoặc SĐT.
- **Không có xóa** cho lô hàng, sổ kho, đơn hàng, thanh toán, báo giá, dự án: các bản ghi này phải giữ lịch sử.
- **`seed-demo --reset`:** giờ xóa đồng bộ cả dữ liệu giao dịch sự kiện. Trước đây `TRUNCATE … CASCADE` lên lô hàng có thể làm báo giá mất dòng một cách âm thầm.

## 9. Các giả định cần chủ shop xác nhận

1. **Giữ hoa:** cần đủ cọc, và chỉ giữ trong 7 ngày trước sự kiện.
2. **Chuyển thành dự án:** báo giá được chấp nhận không tự thành dự án; chủ shop bấm chuyển sau khi xác nhận lịch.
3. **Thanh toán sự kiện:** chủ shop ghi nhận tay (chuyển khoản / tiền mặt), chưa đi qua cổng online. Cổng hiện tại gắn chặt với đơn lẻ và luồng giữ hàng 15 phút.
4. **Thuế:** VAT là phần trăm do chủ shop nhập, từ 0 đến 20%.
5. **Trường bắt buộc khi khách gửi yêu cầu:** chỉ tên và SĐT. Email và ảnh tham khảo là tùy chọn; ảnh nhận dưới dạng link.
6. **Thợ (`staff`):** không xem yêu cầu và báo giá (dữ liệu khách hàng, ngân sách, giá).

## 10. Frontend

Module dùng lại client API, phiên đăng nhập, layout và các thành phần sẵn có (không có client hay layout riêng).

| Trang | Đường dẫn | Ai dùng |
|---|---|---|
| Giới thiệu dịch vụ, lọc theo nhóm, gói | `/dich-vu-su-kien` | Khách |
| Chi tiết dịch vụ / gói | `/dich-vu-su-kien/dich-vu/:slug`, `/dich-vu-su-kien/goi/:slug` | Khách |
| Gửi yêu cầu (câu hỏi đổi theo loại sự kiện) | `/dich-vu-su-kien/tu-van` | Khách |
| Theo dõi yêu cầu | `/yeu-cau/:token` | Khách |
| Xem / chấp nhận / từ chối báo giá | `/bao-gia/:token` | Khách |
| Tổng quan sự kiện | `/admin/su-kien` | Chủ shop, thợ (thợ chỉ thấy số liệu dự án) |
| Yêu cầu, báo giá | `/admin/su-kien/yeu-cau[/:id]`, `/admin/su-kien/bao-gia[/:id]` | Chủ shop |
| Dự án (vận hành, hoa, nhân viên, thanh toán, lịch sử) | `/admin/su-kien/du-an[/:id]` | Chủ shop; thợ thấy bản vận hành |
| Lịch tháng | `/admin/su-kien/lich` | Chủ shop, thợ |
| Catalog dịch vụ + nhóm, gói | `/admin/su-kien/dich-vu`, `/admin/su-kien/goi[/:id]` | Chủ shop sửa; thợ chỉ xem |

Mã nguồn: `frontend/src/api/events.ts`, `frontend/src/admin/eventsApi.ts`, `frontend/src/admin/pages/events/`, `frontend/src/pages/events/`, `frontend/src/components/QuotationDocument.tsx`.

Giới hạn hiện tại (do backend chưa có):

- **Không có API tổng hợp tiền** (doanh thu sự kiện, tổng cọc đã thu, tổng còn phải thu). Trang tổng quan chỉ hiện các con số đếm được từ `total` của danh sách, không tự cộng tiền ở frontend.
- **Không có API lịch rảnh của nhân viên.** Trùng lịch chỉ biết khi phân công (`409 STAFF_CONFLICT`). Lịch hiện các dự án theo ngày sự kiện; phân công của từng ngày lấy từ chi tiết dự án.
- **Thợ không xem được danh sách nhân viên** (`/staff` chỉ cho chủ shop), nên ở bản vận hành phân công hiện "Nhân viên #id".
- **Khách không tải được ảnh lên:** ảnh tham khảo nhập bằng link `http(s)`. Ảnh dịch vụ và gói do chủ shop chọn từ thư viện ảnh.
- **Câu hỏi riêng theo loại sự kiện** không có trường riêng ở backend (khu vực trang trí, phong cách, tần suất thay hoa, hoa cầm tay cô dâu…) được ghi vào ô "Yêu cầu" kèm nhãn.
- **Danh sách báo giá không trả `project_id`,** nên chưa lọc được "đã chấp nhận nhưng chưa thành dự án".
- Chủ shop **không nên tự mở link báo giá của khách:** lần mở đầu tiên được backend tính là "khách đã xem".
