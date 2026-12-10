# Database

> PostgreSQL 17 · SQLAlchemy 2 async · Alembic · 37 bảng.
> Từng cột, kiểu, ràng buộc: [SCHEMA.md](SCHEMA.md) (sinh tự động). File này giải thích **quan hệ, ý nghĩa và luật phải giữ**.
> Quy tắc nghiệp vụ: [BUSINESS.md](BUSINESS.md).

## 1. Quy ước chung

| Quy ước | Chi tiết |
|---|---|
| Tiền | Số nguyên VNĐ (`BIGINT`). Không dùng float |
| Thời gian | `timestamptz`, lưu UTC. Ngày nghiệp vụ ("hôm nay", khung giờ) tính theo `Asia/Ho_Chi_Minh`. `delivery_slots.start_time/end_time` là giờ địa phương |
| Enum | Lưu `VARCHAR(20)` + CHECK (`native_enum=False`), giá trị chữ thường. Thêm giá trị mới = cần migration sửa CHECK |
| Tên constraint | `ix_/uq_/ck_/fk_/pk_` cố định ([models/base.py](../../backend/app/models/base.py)) |
| `created_at/updated_at` | Qua `TimestampMixin` (không phải bảng nào cũng có) |
| Xóa dữ liệu | Bản ghi đã dùng thì **tắt** (`is_active=false`) hoặc đổi trạng thái, không xóa. FK nghiệp vụ dùng `RESTRICT` |
| Snapshot | Đơn và báo giá chép tên, giá, thông tin khách tại thời điểm tạo; sửa catalog không làm đổi chứng từ cũ |

## 2. Sơ đồ quan hệ

### 2.1 Bán lẻ, kho, giao hàng, thanh toán

```mermaid
erDiagram
  flower_types ||--o{ batches : "có lô"
  suppliers ||--o{ batches : "cung cấp"
  batches ||--o{ inventory_movements : "sổ kho"
  bouquet_templates ||--o{ template_items : "công thức"
  flower_types ||--o{ template_items : "dùng trong"
  bouquet_templates ||--o{ template_price_history : "lịch sử giá"
  delivery_slots ||--o{ delivery_slot_days : "theo ngày"
  delivery_slot_days ||--o{ orders : "giữ chỗ"
  orders ||--o{ order_items : "gồm"
  bouquet_templates ||--o{ order_items : "snapshot từ"
  order_items ||--o{ order_allocations : "FEFO"
  batches ||--o{ order_allocations : "lấy từ"
  orders ||--o{ order_events : "nhật ký"
  orders ||--o{ payments : "lần thanh toán"
  orders |o--o{ inventory_movements : "reserve/release"
```

### 2.2 Giá động và dự báo

```mermaid
erDiagram
  flower_types ||--o| urgency_scores : "ảnh chụp mới nhất"
  flower_types ||--o{ demand_forecasts : "theo ngày"
  flower_types |o--o{ holiday_factors : "hệ số riêng"
  bouquet_templates ||--o| template_discounts : "đang giảm"
  bouquet_templates ||--o{ template_discount_log : "lý do"
```

### 2.3 Sự kiện / B2B

```mermaid
erDiagram
  event_categories ||--o{ event_services : ""
  event_categories ||--o{ event_packages : ""
  event_packages ||--o{ event_package_items : ""
  event_services |o--o{ event_package_items : ""
  bouquet_templates |o--o{ event_package_items : ""
  event_inquiries ||--o{ event_inquiry_activities : "lịch sử"
  event_inquiries |o--o{ event_quotations : ""
  event_quotations ||--o{ event_quotation_versions : "phiên bản"
  event_quotation_versions ||--o{ event_quotation_lines : "dòng"
  event_quotation_lines ||--o{ event_line_flowers : "cành mỗi đơn vị"
  flower_types ||--o{ event_line_flowers : ""
  event_quotation_versions ||--o| event_projects : "chuyển thành (unique)"
  event_projects ||--o{ event_project_activities : ""
  event_projects ||--o{ event_staff_assignments : ""
  event_projects ||--o{ event_payments : ""
  event_projects ||--o{ event_allocations : "hoa đang giữ"
  batches ||--o{ event_allocations : ""
  event_projects |o--o{ inventory_movements : "reserve/release"
```

`staff_users` được tham chiếu bởi các cột `*_by_id`, `actor_id`, `assigned_to_id`, `staff_id`.

## 3. Ý nghĩa từng bảng

| Bảng | Một dòng là gì | Ai ghi |
|---|---|---|
| `staff_users` | Tài khoản thợ (`staff`) hoặc chủ shop (`owner`). Khách không có tài khoản | owner, CLI |
| `shop_settings` | Một nhóm cài đặt JSON (`key` = `delivery` hoặc `pricing`), validate bằng Pydantic ([schemas/settings.py](../../backend/app/schemas/settings.py)). Không có dòng = dùng mặc định trong code | owner |
| `flower_types` | Loại hoa bán theo cành; `vase_life_days` quyết định hạn lô; `reference_cost` dùng khi chưa có lô | owner |
| `suppliers` | Nhà cung cấp | owner |
| `bouquet_templates` | Mẫu bó khách mua; `price` nhập tay; `discount_locked` = không giảm tự động; `slug` dùng cho URL | owner |
| `template_items` | Mẫu X cần N cành loại Y (PK kép) | owner |
| `template_price_history` | Mỗi lần đổi giá mẫu | hệ thống |
| `batches` | Một lần nhập một loại hoa; có giá vốn, hạn, `quantity_available`, `freshness_override` | staff, job demo |
| `inventory_movements` | Một thay đổi tồn (+/−). **Chỉ thêm** | hệ thống |
| `delivery_slots` | Khung giờ lặp hằng ngày + sức chứa mặc định | owner |
| `delivery_slot_days` | Sức chứa thật của (khung, ngày); tạo lười khi có người đặt; `reserved_count`, `is_closed` | checkout, owner |
| `orders` | Đơn khách vãng lai | checkout |
| `order_items` | Một mẫu × số lượng, snapshot giá + % giảm | checkout |
| `order_allocations` | Dòng đơn lấy bao nhiêu cành từ lô nào | checkout |
| `order_events` | Một lần đổi trạng thái (actor: `customer/staff/payment/system`) | hệ thống |
| `payments` | Một lần bấm thanh toán; `txn_ref` unique = khóa idempotency của IPN; `needs_refund` | hệ thống |
| `urgency_scores` | Kết quả tính "cần bán gấp" mới nhất, **ghi đè** mỗi lần chạy | job |
| `template_discounts` | % giảm đang áp dụng (không có dòng = 0) | job |
| `template_discount_log` | Mỗi lần % giảm đổi, `reason` JSONB | job |
| `holiday_factors` | Hệ số nhu cầu: lặp hằng năm (`month_day`) **hoặc** khoảng ngày | owner, migration |
| `demand_forecasts` | Dự báo cành bán của (loại hoa, ngày) | job |
| `media_assets` | Ảnh tải lên, `data` bytea, dedupe `sha256` | owner |
| `event_*` | Xem [BUSINESS.md §9](BUSINESS.md#9-dịch-vụ-hoa-sự-kiện--b2b) | |

**Cột JSONB:** `payments.raw_callback`, `template_discount_log.reason`, `shop_settings.value`, `event_services.{image_urls,event_type_slugs,attributes}`, `event_packages.{decoration_areas,image_urls}`, `event_inquiries.{requested_service_ids,reference_image_urls}`, `*_activities.data`.

**Tham chiếu "mềm" (không có FK):** `event_inquiries.requested_service_ids`, `event_services.event_type_slugs`, và `image_url(s)` trỏ tới `media_assets` bằng URL. Tính toàn vẹn do code kiểm (`services/media.py` quét URL trước khi cho xóa ảnh).

## 4. Bất biến phải giữ

| # | Bất biến | Ai đảm bảo |
|---|---|---|
| 1 | `batches.quantity_available == SUM(inventory_movements.quantity)` | Chỉ sửa tồn qua `apply_movement()`; kiểm bằng `GET /api/v1/admin/inventory/audit` |
| 2 | `quantity_available >= 0` | CHECK + `apply_movement` (`INSUFFICIENT_STOCK`) |
| 3 | `orders.total = subtotal − discount_total + delivery_fee` | CHECK |
| 4 | Dòng sổ kho thuộc tối đa một nơi: `order_id` hoặc `event_project_id` | CHECK `single_consumer` |
| 5 | Báo giá: `total = subtotal − discount + tax`, `line_total = quantity × unit_price`, `deposit ≤ total` | CHECK + `recalc()` |
| 6 | Mỗi hồ sơ báo giá tối đa một phiên bản `accepted` | partial unique index |
| 7 | Một phiên bản chấp nhận → một dự án | UNIQUE `event_projects.quotation_version_id` |
| 8 | Không tạo trùng đơn | UNIQUE `orders.idempotency_key` + `request_fingerprint` |

## 5. Giao dịch & khóa

Mức cô lập mặc định của PostgreSQL; chống tranh chấp bằng **khóa dòng** (`SELECT … FOR UPDATE`).

Thứ tự khóa dùng chung để không deadlock ([services/reservations.py](../../backend/app/services/reservations.py)):

```
payment → order → delivery_slot_day → batches (flower_type_id, expected_expiry_at, id)
```

| Cơ chế | Dùng ở đâu |
|---|---|
| `FOR UPDATE SKIP LOCKED` | Job nhả đơn quá hạn |
| `SAVEPOINT` (`begin_nested`) | Thanh toán về trễ: thử giữ lại hoa |
| `INSERT … ON CONFLICT` | Tạo `delivery_slot_days`, upsert cài đặt / dự báo / mức giảm |
| `pg_advisory_xact_lock('maia:pricing')` | Không cho hai lần tính giá chạy song song |
| Khóa dòng `staff_users` | Phân công nhân viên (chống trùng lịch) |

## 6. Migration

Thư mục [backend/alembic/versions/](../../backend/alembic/versions/), tên `YYYYMMDD_<rev>_<slug>.py`. Thứ tự áp dụng xem bằng `alembic history`.

| File | Nội dung |
|---|---|
| `…59babae2f8e8_create_staff_users` | Tài khoản |
| `…5b73c7feecbd_create_catalog_tables` | Loại hoa, NCC, mẫu bó |
| `…3f3ee8b4eb61_create_batches_and_inventory_movements` | Lô + sổ kho |
| `…bdc5059dd475_create_shop_settings` | Cài đặt |
| `…568593f2aff5_create_delivery_slots_and_orders` | Khung giờ + đơn |
| `…6afec7b572ec_payments_order_events_needs_refund_` | Thanh toán, nhật ký đơn |
| `…3959d7c69af7_pricing_urgency_scores_and_template_` | Giá động |
| `…b3ede7980c00_forecasting_holiday_factors_and_demand_` | Dự báo |
| `20261128_cc39afcbf4b7_event_services_b2b_domain` | Mảng sự kiện |
| `20261129_6446cdd287a6_media_library` | Thư viện ảnh |

**Dữ liệu mặc định do migration chèn**
- 5 khung giờ: 8–10, 10–12, 13–15, 15–17, 17–19; mỗi khung 6 đơn.
- Hệ số lễ lặp hằng năm: 13/2 ×1.8, 14/2 ×3.0, 7/3 ×1.8, 8/3 ×3.0, 19/10 ×1.8, 20/10 ×3.0, 19/11 ×1.5, 20/11 ×2.2, 24/12 ×1.4.
- Hệ số theo khoảng ngày (Ngày của Mẹ, Tết) **chỉ có tới tháng 5/2027** (Mẹ) và 9/2/2027 (Tết) → phải thêm cho năm sau qua trang Dự báo.
- 8 nhóm sự kiện: tiệc cưới, đám hỏi, nhà hàng & khách sạn, sự kiện doanh nghiệp, khai trương, tiệc & kỷ niệm, theo mùa, trang trí theo yêu cầu.

**Dữ liệu demo** ([app/seed/demo.py](../../backend/app/seed/demo.py)): 15 loại hoa, 4 nhà cung cấp (khác nhau về độ bền, giá, tỷ lệ hỏng), 12 mẫu bó, mô phỏng 365 ngày bán hàng (`--seed 42` để tái lập). Demo không seed catalog sự kiện ngoài 8 nhóm từ migration.

**Khi sửa model:** sửa model → import trong `models/__init__.py` → `alembic revision --autogenerate` → đọc lại file sinh ra → `alembic upgrade head` → `alembic check` → sinh lại [SCHEMA.md](SCHEMA.md).
