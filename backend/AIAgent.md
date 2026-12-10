# AIAgent.md — Backend (FastAPI)

> Tổng quan dự án: [../AIAgent.md](../AIAgent.md). Frontend: [../frontend/AIAgent.md](../frontend/AIAgent.md). Đường dẫn trong file này tính từ `backend/`.

## 1. Tech stack BE

| Hạng mục | Công nghệ | Nơi cấu hình |
|---|---|---|
| Ngôn ngữ | Python ≥ 3.12 (dùng cú pháp generic mới, vd. `class Page[T]`, `def run_in_session[T]`) | `pyproject.toml` |
| Framework | FastAPI + uvicorn | `app/main.py` |
| DB / ORM | PostgreSQL 17 + SQLAlchemy 2 **async** + asyncpg | `app/core/db.py` |
| Migration | Alembic | `alembic/`, `alembic.ini` |
| Validation / config | Pydantic v2, pydantic-settings | `app/schemas/`, `app/core/config.py` |
| Cache / rate limit / broker | Redis 7 (`redis.asyncio`) | `app/core/redis.py`, `rate_limit.py` |
| Job nền | Celery (broker Redis) + beat | `app/workers/` |
| Auth | PyJWT (HS256) + argon2-cffi | `app/core/security.py`, `app/api/deps.py` |
| HTTP client | httpx (Goong Maps) | `app/services/maps.py` |
| Test | pytest, pytest-asyncio, respx | `tests/` |
| Lint | ruff (`E,F,I,B,UP,ASYNC,S`; line 100; bỏ qua `B008` vì `Depends()`) | `pyproject.toml` |

## 2. Mô hình kiến trúc

**Layered, service-oriented, bất đồng bộ toàn phần:**

```
HTTP  →  api/v1/*.py (router, phân quyền, validate)   ← Pydantic schemas (app/schemas)
              │  gọi
              ▼
         services/*.py (toàn bộ logic nghiệp vụ, transaction, khóa dòng)
              │  dùng
              ▼
         models/*.py (SQLAlchemy)  →  PostgreSQL        core/ (config, db, redis, security, errors)
```

- Router **mỏng**: nhận request, gọi service, trả `response_model`. Logic nằm ở `services/`.
- Lỗi nghiệp vụ: service ném `AppError` (và con `NotFoundError`, `ConflictError`, `RateLimitedError`) → handler chung trả JSON `{"detail","code","extra"}` ([app/core/errors.py](app/core/errors.py)).
- **Ports & adapters** cho thứ có thể thay: `PaymentProvider` ([app/services/payments/provider.py](app/services/payments/provider.py)), nhà cung cấp quãng đường/địa chỉ ([app/services/maps.py](app/services/maps.py): Goong ↔ Haversine).
- Hàm thuần (không đụng DB/mạng) tách riêng để dễ test: `delivery_fee.py`, `forecast_model.py`, `payments/signing.py`.

## 3. Cấu trúc thư mục BE

| Đường dẫn | Vai trò |
|---|---|
| `app/main.py` | `create_app()`: CORS, error handler, `api_router`, mock gateway (nếu bật), phục vụ FE build (`FRONTEND_DIST_DIR`) hoặc redirect `/` → `FRONTEND_URL` |
| `app/cli.py` | Lệnh quản trị: `wait-db`, `create-owner`, `seed-demo` (xem §11) |
| `app/core/` | `config.py` (Settings), `db.py` (engine, `get_session`), `redis.py`, `rate_limit.py`, `security.py` (JWT, argon2), `errors.py`, `text.py` (`slugify`…) |
| `app/api/deps.py` | `SessionDep`, `CurrentStaff`, `CurrentOwner` |
| `app/api/v1/` | Router theo nhóm (xem §6); `router.py` gom tất cả dưới prefix `/api/v1` |
| `app/api/mock_gateway.py` | Trang cổng thanh toán giả lập (HTML) tại `/mock-gateway/*` — ngoài `/api/v1` |
| `app/models/` | SQLAlchemy models; `__init__.py` import **mọi** model để Alembic thấy bảng |
| `app/schemas/` | Pydantic request/response (`common.py`: `Money`, `Name`, `ImageUrl`, `Page[T]`) |
| `app/services/` | Logic nghiệp vụ (xem §5); `events/` và `payments/` là package con |
| `app/seed/demo.py` | Mô phỏng 365 ngày bán hàng để có dữ liệu demo |
| `app/workers/` | `celery_app.py` (beat schedule), `tasks.py` |
| `alembic/versions/` | 10 migration (từ `20261123_…` đến `20261129_6446cdd287a6_media_library.py`) |
| `scripts/start.sh` | Entry production (xem [../AIAgent.md](../AIAgent.md) §7) |
| `tests/` | 24 file `test_*.py` + `conftest.py`, `event_support.py` (fixture dùng chung cho sự kiện) |

## 4. Entry point
- API: `app.main:app` (`uvicorn app.main:app`). Dev: docker-compose chạy `alembic upgrade head && uvicorn … --reload`.
- Worker: `celery -A app.workers.celery_app worker --beat …`.
- CLI: `python -m app.cli <lệnh>`.

## 5. Module / service chính

| Service ([app/services/](app/services/)) | Trách nhiệm |
|---|---|
| `inventory.py` | Lô hoa, **`apply_movement()`** (cổng duy nhất đổi tồn kho), độ tươi, `ledger_audit`, `mark_expired_batches` |
| `checkout.py` | Báo giá giỏ, tạo đơn: gộp nhu cầu cả giỏ, FEFO, giữ hoa + khung giờ **all-or-nothing**, idempotency (`Idempotency-Key` + `request_fingerprint`), sinh `code` (`MF-YYMMDD-XXXX`) và `tracking_token` |
| `reservations.py` | Giữ/nhả hoa + khung giờ. **Thứ tự khóa chung chống deadlock:** `(payment) → order → delivery_slot_day → batches (flower_type_id, expected_expiry_at, id)` |
| `order_workflow.py` | State machine đơn (`STAFF_TRANSITIONS`, rule `owner_only/release_stock/mark_refund`), `expire_overdue_orders` |
| `payments/` | `provider.py` (Protocol + mock), `signing.py` (HMAC-SHA512 kiểu VNPay 2.1.0), `service.py` (tạo giao dịch, `handle_ipn` idempotent, đọc return URL). **Chỉ IPN được đổi trạng thái đơn**; return URL chỉ để hiển thị |
| `delivery_fee.py` / `delivery_quote.py` / `delivery_slots.py` | Phí ship theo km; báo giá ship **ký JWT HMAC** có hạn (`DELIVERY_QUOTE_MINUTES`); khung giờ + sức chứa |
| `maps.py` | Goong (autocomplete/place/distance) → fallback Haversine × `ROAD_FACTOR`; cache Redis |
| `pricing.py` / `costing.py` | Điểm "cần bán gấp" → mức giảm có rào chắn (khóa mẫu, công tắc tổng, trần giảm, sàn biên lợi nhuận, bước tối đa); giá vốn mẫu & cảnh báo biên |
| `forecasting.py` / `forecast_model.py` | Dự báo `nền(thứ) × hệ số lễ`, lưu 14 ngày, gợi ý nhập, backtest rolling-origin |
| `catalog.py` | CRUD loại hoa / nhà cung cấp / mẫu bó + công thức, lịch sử giá, truy vấn công khai |
| `staff.py` | Tài khoản nội bộ, `authenticate`, đổi mật khẩu, chặn `LAST_OWNER`/`CANNOT_DEMOTE_SELF` |
| `shop_settings.py` | Cài đặt lưu JSON trong bảng `shop_settings` (khóa `delivery`, `pricing`) |
| `media.py` | Kiểm tra ảnh (sniff loại JPEG/PNG/WebP, ≤5 MB; nén WebP làm ở trình duyệt), dedupe theo `sha256`, liệt kê nơi đang dùng, xóa an toàn |
| `demo.py` | `auto_restock` cho `DEMO_MODE` (nhập hàng theo chính gợi ý nhập) |
| `events/catalog.py` | Danh mục, dịch vụ, gói sự kiện (chủ shop cấu hình) |
| `events/inquiries.py` | Lead công khai + lịch sử hoạt động + phân công |
| `events/quotations.py` | Báo giá có phiên bản; **server tự tính tiền** (`subtotal`, `tax`, `total`, `deposit`; làm tròn nửa lên, số nguyên VNĐ); `send/revise/accept/reject/convert`, `expire_overdue` |
| `events/projects.py` | Dự án từ báo giá đã chấp nhận: vòng đời, hậu cần, phân công (chặn trùng lịch), thanh toán |
| `events/stock.py` | Giữ/nhả hoa cho dự án qua `apply_movement` (`RESERVE/RELEASE` + `event_project_id`) |

## 6. API

- Tất cả dưới **`/api/v1`** (`app/api/v1/router.py`), trừ `/mock-gateway/*` và (nếu bật) static FE.
- Swagger `/docs`, OpenAPI `/openapi.json`. Tag đặt theo nhóm: `admin: …`, `shop: …`.

| Nhóm | Prefix / file | Quyền |
|---|---|---|
| Health | `GET /health` — `health.py` (kiểm DB + Redis, 503 nếu lỗi) | công khai |
| Auth | `POST /auth/login` (form OAuth2; rate limit 5/phút/IP + 10/15' theo email), `GET /auth/me`, `POST /auth/change-password` — `auth.py` | login công khai |
| Nhân viên | `/staff` — `staff.py` | chỉ owner |
| Catalog bán lẻ | `/shop/templates`, `/shop/templates/fresh-today`, `/shop/templates/{slug}` — `shop.py` | công khai |
| Checkout | `/shop/cart/quote`, `/shop/delivery-slots`, `POST /shop/orders` (header `Idempotency-Key`), `GET /shop/orders/track/{token}` — `shop_orders.py` | công khai + rate limit |
| Giao hàng (khách) | `/shop/info`, `/shop/address/autocomplete`, `/shop/address/place/{id}`, `POST /shop/delivery/quote` — `shop_delivery.py` | công khai + rate limit |
| Thanh toán | `POST /shop/orders/track/{token}/pay`, `GET /payments/mock/ipn`, `GET /payments/mock/return` — `payments.py` | công khai (IPN/return có chữ ký) |
| Admin catalog | `/admin/flower-types`, `/admin/suppliers`, `/admin/templates` (+ công thức, lịch sử giá) — `admin_catalog.py` | đọc: staff; ghi: owner |
| Admin kho | `/admin/batches` (+ `/waste`, `/discard`, `/adjust`), `/admin/inventory`, `/admin/inventory/audit` — `admin_inventory.py` | staff (thợ ghi nhập/hỏng), một số owner |
| Admin đơn | `/admin/orders`, `/admin/orders/{id}/transition` — `admin_orders.py` | staff (rule `owner_only` kiểm trong workflow) |
| Admin giao hàng | `/admin/delivery-slots`, `/admin/delivery-slot-days`, `/admin/settings/delivery` — `admin_delivery.py` | chủ yếu owner |
| Admin giá | `/admin/urgency`, `/admin/pricing/recompute`, `/admin/settings/pricing`, `…/discount-log` — `admin_pricing.py` | staff đọc / owner ghi |
| Admin dự báo | `/admin/forecast`, `/admin/forecast/recompute`, `/admin/forecast/backtest`, `/admin/restock-suggestions`, `/admin/holiday-factors` — `admin_forecast.py` | staff đọc / owner ghi |
| Sự kiện (khách) | `/shop/events/{categories,services,packages}`, `POST /shop/events/inquiries`, `GET …/inquiries/track/{token}`, `GET/POST …/quotations/{token}[/accept\|/reject]` — `shop_events.py` | công khai + rate limit |
| Sự kiện (admin catalog) | `/admin/events/{categories,services,packages}` — `admin_event_catalog.py` | đọc: staff; ghi: owner |
| Sự kiện (admin bán hàng) | `/admin/events/inquiries`, `/admin/events/quotations` (+ lines, send, revise, accept, reject, convert) — `admin_event_sales.py` | **chỉ owner** (dữ liệu khách, giá) |
| Sự kiện (admin dự án) | `/admin/events/projects` (+ status, history, notes, assignments, payments, stock…) — `admin_event_projects.py` | staff xem bản "ops" (ẩn tiền), owner xem đủ |
| Thư viện ảnh | `/admin/media` (GET staff; POST/PATCH/DELETE owner), `GET /media/{id}` công khai, cache `immutable` + ETag — `media.py` | như trên |

**Quy ước request/response**
- Danh sách phân trang: `Page[T] = {items,total,limit,offset}` (query `limit`, `offset`).
- Tiền: số nguyên VNĐ (`Money`/`PositiveMoney` trong `schemas/common.py`); chuỗi tên được chuẩn hóa khoảng trắng (`Name`).
- Khách vãng lai định danh bằng **token trong URL** (`tracking_token`, token yêu cầu/báo giá), không bằng id tuần tự.
- Rate limit dùng dependency `limit_by_ip(name, limit, window_s)` (cửa sổ trượt Lua trong Redis; trả 429 + `Retry-After`).

## 7. Data model / migration

Quy ước: PK `id` tự tăng; `TimestampMixin` (`created_at`, `updated_at` timestamptz) ở `app/models/base.py`; **naming convention constraint cố định** (`ix_/uq_/ck_/fk_/pk_`) để autogenerate ổn định. Enum lưu dạng chuỗi (`native_enum=False` + CHECK) qua helper `_str_enum` (models/inventory.py).

| Nhóm bảng | Bảng (file model) |
|---|---|
| Catalog | `flower_types`, `suppliers`, `bouquet_templates`, `template_items`, `template_price_history` (`catalog.py`) |
| Kho | `batches`, `inventory_movements` (sổ kho **chỉ thêm**) (`inventory.py`) |
| Giao hàng | `delivery_slots`, `delivery_slot_days` (`delivery.py`) |
| Đơn | `orders`, `order_items`, `order_allocations`, `order_events`, `payments` (`orders.py`) |
| Giá | `urgency_scores`, `template_discounts`, `template_discount_log` (`pricing.py`) |
| Dự báo | `holiday_factors`, `demand_forecasts` (`forecasting.py`) |
| Cài đặt / người dùng | `shop_settings`, `staff_users` |
| Ảnh | `media_assets` (`data` là `bytea` dạng `deferred`, `sha256` UNIQUE) |
| Sự kiện | `event_categories`, `event_services`, `event_packages`, `event_package_items`, `event_inquiries`, `event_inquiry_activities`, `event_quotations`, `event_quotation_versions`, `event_quotation_lines`, `event_line_flowers`, `event_projects`, `event_project_activities`, `event_staff_assignments`, `event_payments`, `event_allocations` (`events.py`, JSONB cho thuộc tính dịch vụ) |

Quan hệ then chốt: `flower_types ─< batches ─< inventory_movements`; `bouquet_templates ─< template_items >─ flower_types`; `orders ─< order_items ─< order_allocations >─ batches`; `delivery_slot_days >─ delivery_slots`; `event_quotation_versions` UNIQUE-gắn với đúng một `event_projects`; `inventory_movements` có `order_id` **hoặc** `event_project_id` (CHECK).

**Bất biến cần giữ khi sửa code**
- Chỉ đổi `Batch.quantity_available` qua `apply_movement()`; `GET /admin/inventory/audit` đối chiếu sổ kho.
- Ràng buộc CHECK ở DB: `orders.total_matches`, `money`, `line_total = quantity × unit_price` (dòng báo giá), `media_assets.image_type/size_positive`.
- Giữ nhiều tài nguyên → tuân thứ tự khóa ở §5 (`reservations.py`).

**Migration:** `alembic upgrade head` (tự chạy khi container khởi động). Tạo mới: `docker compose exec api alembic revision --autogenerate -m "mô tả"`. CI chạy `alembic upgrade head && alembic check` — model lệch migration là CI đỏ. Thêm model mới → nhớ import trong `app/models/__init__.py`.

## 8. Xác thực & phân quyền
- Chỉ **nhân viên** có tài khoản (`StaffUser`, vai trò `staff` | `owner`). Khách không có tài khoản.
- Login → JWT access token HS256 (`type=access`, `sub`=user id, `role`, hết hạn `JWT_EXPIRE_MINUTES`, mặc định 60). **Không có refresh token.**
- `get_current_staff` **đọc lại user từ DB mỗi request**: khóa tài khoản / đổi quyền có hiệu lực ngay. Dependency: `CurrentStaff`, `CurrentOwner` (403 nếu không phải owner) — [app/api/deps.py](app/api/deps.py).
- Chống timing attack: `verify_password` so với `_DUMMY_HASH` khi email không tồn tại.
- Mật khẩu: argon2. Tài khoản đầu tiên tạo bằng CLI `create-owner`; tài khoản demo bằng `seed-demo --demo-accounts`.
- Quyền chi tiết do **BE quyết định**; `RequireOwner`/`ownerOnly` ở FE chỉ để ẩn menu.

## 9. Tích hợp bên ngoài

| Dịch vụ | Cách dùng | Ghi chú |
|---|---|---|
| Goong Maps | `services/maps.py` (`GoongClient`) | Tùy chọn (`GOONG_API_KEY`); key chỉ ở BE; lỗi/chậm → Haversine; cache Redis |
| Cổng thanh toán | Mock nội bộ (`api/mock_gateway.py` + `payments/`) | HMAC-SHA512 như VNPay; có nút "IPN đến trễ 2 phút" (task `deliver_mock_ipn`) và "IPN gửi 2 lần" để thử idempotency |
| Redis | cache bản đồ, rate limit, broker Celery | health check ping Redis |
| Lưu trữ file | Không dùng dịch vụ ngoài — ảnh nằm trong Postgres | `models/media.py` |
| Message broker | Redis (Celery) | `task_acks_late`, `task_reject_on_worker_lost` |

Không có: email/SMS/Zalo, S3, Sentry/telemetry → **Không áp dụng**.

## 10. Xử lý lỗi & logging
- Lỗi nghiệp vụ: ném `AppError(message, code="MÃ_CHO_MÁY", status_code=…, extra={…})`; `detail` bằng tiếng Anh, `code` ổn định để FE dịch. Mã lỗi phổ biến: `OUT_OF_STOCK`, `SLOT_FULL`, `SLOT_TOO_LATE`, `HOLD_EXPIRED`, `INVALID_SIGNATURE`, `RATE_LIMITED`, `DUPLICATE`, `IN_USE`, `FLOWER_IN_USE`, `EMAIL_TAKEN`, `LAST_OWNER`, `UNSUPPORTED_IMAGE`, `FILE_TOO_LARGE`…
- 401/403 từ `deps.py` dùng `HTTPException` chuẩn (không có `code`), 422 là lỗi validate mặc định của FastAPI.
- Tranh chấp đồng thời xử lý bằng `SELECT … FOR UPDATE`, ràng buộc UNIQUE/CHECK, `IntegrityError` → `ConflictError`.
- Logging: `logging.getLogger(__name__)` cục bộ (rate limiter, order workflow, demo); **không có cấu hình logging tập trung / structured logging**.
- Rate limiter **fail-open** khi Redis lỗi.

## 11. Quy ước code BE
- Router: `router = APIRouter(prefix=…, tags=[…])`; mỗi endpoint khai `response_model`; phân quyền bằng tham số `_: CurrentStaff` / `CurrentOwner` (hoặc `user: CurrentStaff` nếu cần dùng user).
- Service là hàm `async def f(session: AsyncSession, …)`; **commit** diễn ra theo từng service/endpoint (xem file cụ thể trước khi thêm); không để router chứa logic.
- Tên file service theo miền (`inventory.py`, `pricing.py`…), mảng sự kiện nằm trong `services/events/`.
- Thời gian lưu **UTC (timestamptz)**; múi giờ shop `SHOP_TIMEZONE=Asia/Ho_Chi_Minh` dùng khi tính "hôm nay", khung giờ (`forecasting.local_today`). Lịch Celery đặt theo UTC (comment ghi giờ VN).
- Task Celery là hàm **đồng bộ** bọc `run_in_session(...)` (mỗi lần tạo event loop + engine `NullPool`).
- Comment/docstring tiếng Việt, giải thích **vì sao**; identifier tiếng Anh.
- Ruff: `S` (bandit) bật — test được miễn `S101/S105/S106`.

## 12. Chạy & test

```powershell
docker compose up -d --build                         # từ thư mục gốc repo
docker compose exec api pytest -q                    # toàn bộ test
docker compose exec api pytest tests/test_checkout.py -q
docker compose exec api ruff format . ; docker compose exec api ruff check .
docker compose exec api alembic upgrade head
docker compose exec api alembic revision --autogenerate -m "mô tả"
docker compose exec api python -m app.cli create-owner --email owner@maiaflower.vn --name "Chủ shop"
docker compose exec api python -m app.cli seed-demo --reset --demo-accounts   # --days 365 --seed 42
```

CLI ([app/cli.py](app/cli.py)): `wait-db [--timeout]`, `create-owner --email --name` (mật khẩu hỏi ẩn), `seed-demo [--reset] [--days] [--seed] [--demo-accounts] [--if-empty]`.

**Cách test chạy** ([tests/conftest.py](tests/conftest.py)):
- **Bắt buộc `TEST_DATABASE_URL`** (từ chối chạy trên DB dev); conftest ép `DATABASE_URL = TEST_DATABASE_URL`, `APP_ENV=test`.
- Mỗi session test: `alembic downgrade base → upgrade head` (kiểm luôn migration); **trước mỗi test**: `TRUNCATE` toàn bộ bảng + `flushdb` Redis (Redis test dùng DB số 15).
- `RATE_LIMIT_ENABLED=false` mặc định (chỉ `test_rate_limit.py` bật lại); không có `GOONG_API_KEY` (Haversine).
- Fixture: `client` (httpx `ASGITransport`), `make_staff`, … Test bất đồng bộ (`asyncio_mode = "auto"`, loop phạm vi session).
- Các file test: auth, catalog, checkout, delivery(_fee), event_{catalog,inquiries,projects,quotations,stock}, forecasting, freshness, health, inventory, payments, pricing, production, rate_limit, seed_and_jobs, shop, staff, text, admin_crud, media.

**Biến môi trường BE** (đầy đủ: [app/core/config.py](app/core/config.py)): `APP_ENV`, `DATABASE_URL`, `REDIS_URL`, `JWT_SECRET` (bắt buộc ≥32), `JWT_EXPIRE_MINUTES`, `CORS_ORIGINS`, `FRONTEND_URL`, `FRONTEND_DIST_DIR`, `PUBLIC_BASE_URL` (tự lấy `RENDER_EXTERNAL_URL`), `PAYMENT_RETURN_URL`, `MOCK_PAY_SECRET`, `MOCK_GATEWAY_ENABLED`, `RATE_LIMIT_ENABLED`, `TRUST_PROXY_HEADERS`, `SHOP_TIMEZONE`, `ORDER_LEAD_TIME_MINUTES` (120), `BOOKING_WINDOW_DAYS` (7), `HOLD_MINUTES` (15), `EVENT_RESERVE_WINDOW_DAYS` (7), `EVENT_QUOTE_VALID_DAYS` (14), `DELIVERY_QUOTE_MINUTES` (15), `GOONG_API_KEY`, `ROAD_FACTOR` (1.3), `DEMO_MODE`, `DEMO_ACCOUNT_PASSWORD`, `RUN_WORKER_IN_WEB` (chỉ dùng trong `scripts/start.sh`).

## 13. Gotcha / nợ kỹ thuật BE
1. `.env` nằm ở **thư mục gốc repo** (`REPO_ROOT = parents[3]` trong config.py), không phải `backend/`.
2. `engine` được tạo **lúc import** `app.core.db` nên test phải đặt `DATABASE_URL` trước khi import app (conftest làm việc này; đừng đảo thứ tự import).
3. Migration dữ liệu mặc định (khung giờ giao, 8 nhóm sự kiện) bị `TRUNCATE` trước mỗi test — test phải tự tạo dữ liệu cần dùng.
4. `payment_provider` chỉ nhận `"mock"`; `mock_gateway_enabled` mặc định bật khi `APP_ENV != production` (bản demo công khai đặt `true` thủ công).
5. Quyền ở `admin_orders.py` không dùng `CurrentOwner`: bước chuyển trạng thái nhạy cảm kiểm bằng `Rule.owner_only` trong `order_workflow.py`.
6. `Settings` có `lru_cache` → đổi biến môi trường giữa chừng (test) cần xóa cache hoặc đặt trước khi import.
7. Dev chạy worker + beat chung một container; production nên **một** beat duy nhất.
8. Phần Goong chưa được kiểm chứng với API thật.
9. Các file `services/events/quotations.py` (~650 dòng), `models/events.py` (~650), `schemas/events.py` (~770) lớn — đọc docstring đầu file trước khi sửa.
