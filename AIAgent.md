# AIAgent.md — Bộ nhớ ngữ cảnh toàn dự án (Maia_Flower)

> File này dành cho AI agent / dev mới đọc đầu tiên. Chỉ ghi những gì **có trong code** tại thời điểm viết (nhánh `feature/event-services-frontend`). Chi tiết từng phần: [backend/AIAgent.md](backend/AIAgent.md) · [frontend/AIAgent.md](frontend/AIAgent.md).

## 1. Dự án là gì (Concept)

**Maia_Flower** — website bán **hoa bó** cho **một cửa hàng** (đơn tiệm, không phải marketplace), Việt Nam (TP.HCM), UI tiếng Việt, tiền VNĐ. Trọng tâm là backend được thiết kế quanh đặc tính **hoa là hàng mau hỏng**:

| Khối nghiệp vụ | Mô tả ngắn |
|---|---|
| Tồn kho theo **lô + FEFO** | Biết từng cành nhập ngày nào; xuất lô sắp hết hạn trước; không bán vượt khi nhiều người đặt đồng thời |
| **"Cần bán gấp"** + giảm giá động | Tự giảm giá mẫu dùng hoa sắp hết hạn *và* dự báo sẽ thừa, có rào chắn biên lợi nhuận |
| **Dự báo nhu cầu** theo ngày lễ | Mô hình `thứ trong tuần × hệ số lễ`, gợi ý lượng nhập, backtest WAPE |
| **Guest checkout** | Khách không cần tài khoản; theo dõi đơn bằng link bí mật (`tracking_token`) |
| **Dịch vụ hoa sự kiện / B2B** | Yêu cầu tư vấn → báo giá có phiên bản → dự án → giữ hoa dùng chung sổ kho |
| **Thư viện ảnh** | Chủ shop tải ảnh, lưu thẳng trong PostgreSQL (`bytea`) |

Người dùng: **Khách** (không đăng nhập) · **Thợ bó** (`staff`, JWT) · **Chủ shop** (`owner`, JWT).

Nguồn tài liệu gốc trong repo: [README.md](README.md), [docs/DESIGN.md](docs/DESIGN.md) (thiết kế + nhật ký quyết định), [docs/EVENTS.md](docs/EVENTS.md) (mảng sự kiện), [docs/DEPLOY.md](docs/DEPLOY.md), [docs/ROADMAP.md](docs/ROADMAP.md), [docs/PROJECT_OVERVIEW.md](docs/PROJECT_OVERVIEW.md).

## 2. Kiến trúc tổng thể

```mermaid
flowchart LR
  subgraph Browser
    L["index.html<br/>Landing tĩnh (/)"]
    S["app.html → React SPA<br/>/mau-hoa, /gio-hang, /dich-vu-su-kien…"]
    A["React SPA<br/>/admin/*"]
  end
  subgraph API["FastAPI (backend/app/main.py)"]
    R["/api/v1/* (api_router)"]
    MG["/mock-gateway/* (cổng TT giả lập)"]
  end
  S -- "fetch JSON /api/v1/shop/*" --> R
  A -- "Bearer JWT /api/v1/admin/*" --> R
  S -- "redirect payment_url" --> MG
  MG -- "IPN (server→server) + redirect về /payment-result" --> R
  R --> PG[("PostgreSQL 17")]
  R --> RD[("Redis 7<br/>cache · rate limit · broker")]
  W["Celery worker + beat"] --> PG
  W --> RD
  R -. "Goong Maps (tùy chọn)" .-> G[(Goong API)]
```

- FE và BE **khác origin** khi deploy (Render: Static Site `maia-flower-web` + Web Service `maia-flower`); dev dùng **Vite proxy** `/api` và `/mock-gateway` → `localhost:8000` ([frontend/vite.config.ts](frontend/vite.config.ts)).
- Có chế độ "một dịch vụ": đặt `FRONTEND_DIST_DIR` thì FastAPI phục vụ luôn bản build Vite ([backend/app/main.py](backend/app/main.py) `mount_frontend`).
- Hai trang HTML (multi-page Vite): `/` = landing tĩnh `frontend/index.html`; mọi đường dẫn khác = React `frontend/app.html`. Luật rewrite có ở 3 nơi, **phải giữ khớp**: plugin `spaFallback` (vite.config.ts), `routes` trong [render.yaml](render.yaml), `mount_frontend` trong main.py.

## 3. Tech stack

| Lớp | Công nghệ (theo `pyproject.toml` / `package.json`) |
|---|---|
| Backend | Python ≥3.12, FastAPI, SQLAlchemy 2 (async) + asyncpg, Alembic, Pydantic v2 + pydantic-settings, Celery (Redis), PyJWT, argon2-cffi, httpx |
| Dữ liệu | PostgreSQL 17, Redis 7 |
| Frontend | React 19, TypeScript (strict), Vite 8, Tailwind CSS 4 (`@tailwindcss/vite`), TanStack Query 5, React Router 8, Leaflet/react-leaflet |
| Chất lượng | pytest + pytest-asyncio + respx, ruff (`E,F,I,B,UP,ASYNC,S`, line 100), `tsc -b` |
| Hạ tầng | Docker Compose (dev), Dockerfile gốc (prod API), GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml)), Render Blueprint ([render.yaml](render.yaml)) |

## 4. Cấu trúc thư mục gốc

| Đường dẫn | Vai trò |
|---|---|
| `backend/` | API FastAPI + Celery + Alembic + test (xem [backend/AIAgent.md](backend/AIAgent.md)) |
| `frontend/` | Web khách + trang quản trị React (xem [frontend/AIAgent.md](frontend/AIAgent.md)) |
| `docs/` | Thiết kế, sự kiện, deploy, roadmap, tổng quan (tiếng Việt) |
| `docker/postgres/init-test-db.sql` | Tạo DB `maia_flower_test` khi Postgres khởi tạo lần đầu |
| `docker-compose.yml` | Dev: `postgres`, `redis`, `api` (hot reload), `worker` (Celery worker+beat), `web` (profile `web`) |
| `Dockerfile` (gốc) | Image **production** của API (Render). `backend/Dockerfile` là image **dev/test** |
| `render.yaml` | Blueprint Render: Postgres + Key Value (Redis) + API + Static Site, cùng region `singapore` |
| `.github/workflows/ci.yml` | CI: backend (ruff, `alembic check`, pytest), frontend (build), docker (build image prod) |
| `.agents/`, `.claude/skills/`, `.taste-skill/`, `skills-lock.json` | Công cụ/skill cho AI agent (chưa commit tại thời điểm viết); `.claude/launch.json` khai báo dev server `web` (cổng 5173) |

## 5. Luồng dữ liệu chính

### 5.1 Đặt hàng (khách → BE → DB)

```mermaid
sequenceDiagram
  participant FE as React (CartPage/CheckoutPage)
  participant API as FastAPI /api/v1/shop
  participant DB as PostgreSQL
  participant GW as Cổng TT giả lập
  FE->>API: POST /shop/cart/quote {items} (giá luôn do server tính)
  FE->>API: POST /shop/delivery/quote {lat,lng} → token ký HMAC (phí ship)
  FE->>API: POST /shop/orders + header Idempotency-Key
  API->>DB: 1 transaction: FEFO cả giỏ + giữ hoa + giữ khung giờ (all-or-nothing)
  API-->>FE: Order {code, tracking_token}, hold 15 phút
  FE->>API: POST /shop/orders/track/{token}/pay
  API-->>FE: payment_url (/mock-gateway/pay…)
  GW->>API: IPN GET /payments/mock/ipn (chỉ IPN đổi trạng thái)
  GW-->>FE: redirect /payment-result?vnp_… (chỉ hiển thị)
  FE->>API: GET /shop/orders/track/{token} (poll 10s tới trạng thái cuối)
```

Chi tiết code: [backend/app/services/checkout.py](backend/app/services/checkout.py), [reservations.py](backend/app/services/reservations.py), [payments/service.py](backend/app/services/payments/service.py), [order_workflow.py](backend/app/services/order_workflow.py).

### 5.2 Quản trị
Đăng nhập `POST /api/v1/auth/login` (form OAuth2, `username`=email) → JWT lưu `sessionStorage` → mọi call gắn `Authorization: Bearer`. BE **đọc lại user từ DB mỗi request** ([backend/app/api/deps.py](backend/app/api/deps.py)).

### 5.3 Sự kiện / B2B
Khách gửi yêu cầu (`POST /shop/events/inquiries`, link theo dõi `/yeu-cau/:token`) → chủ shop soạn báo giá nhiều phiên bản → khách xem/chấp nhận ở `/bao-gia/:token` → chủ shop chuyển thành **dự án** → ghi cọc → giữ hoa (qua cùng sổ kho FEFO, trong `EVENT_RESERVE_WINDOW_DAYS` ngày trước sự kiện) → chuẩn bị → giao/dựng → hoàn thành.

### 5.4 Job nền (Celery beat — [backend/app/workers/celery_app.py](backend/app/workers/celery_app.py))
`expire_unpaid_orders` (mỗi phút) · `recompute_pricing` (mỗi giờ, phút 5) · `recompute_forecasts` (17:15 UTC) · `mark_expired_batches` (17:30 UTC) · `expire_event_quotations` (17:45 UTC) · `demo_auto_restock` (23:00 UTC, chỉ khi `DEMO_MODE`).

## 6. Khái niệm / nghiệp vụ cốt lõi

| Thuật ngữ | Ý nghĩa | Nơi định nghĩa |
|---|---|---|
| `FlowerType` | Loại hoa (màu, giá vốn tham chiếu, `vase_life_days`) | `backend/app/models/catalog.py` |
| `BouquetTemplate` + `TemplateItem` | Mẫu bó = công thức (n cành mỗi loại hoa); khách mua theo mẫu | catalog.py |
| `Batch` | Lô hoa nhập (số lượng, giá vốn/cành, hạn dùng, trạng thái `active/needs_review/depleted/discarded`) | `models/inventory.py` |
| `InventoryMovement` | **Sổ kho bất biến** (`import/reserve/release/waste/adjust`); mọi thay đổi `quantity_available` PHẢI qua `apply_movement()` | inventory.py + `services/inventory.py` |
| FEFO | First-Expire-First-Out, có xét hoa còn tươi tới giờ giao | `services/reservations.py`, `checkout.py` |
| Hold / giữ chỗ | Hoa + khung giờ được giữ 15' (`HOLD_MINUTES`) chờ thanh toán | `services/reservations.py` |
| `DeliverySlot` / `DeliverySlotDay` | Khung giờ giao + sức chứa theo ngày | `models/delivery.py` |
| `Order` | Đơn khách vãng lai. Trạng thái: `pending_payment → paid → preparing → delivering → completed`; nhánh `cancelled`, `expired`, `needs_refund` | `models/orders.py` |
| Urgency / `TemplateDiscount` | Điểm "cần bán gấp" và mức giảm đang áp dụng (snapshot vào đơn khi checkout) | `models/pricing.py`, `services/pricing.py` |
| `HolidayFactor` / `DemandForecast` | Hệ số ngày lễ, dự báo 14 ngày | `models/forecasting.py` |
| `MediaAsset` | Ảnh tải lên (URL `…/api/v1/media/{id}`) | `models/media.py` |
| Event: `EventCategory/Service/Package` | Catalog do chủ shop cấu hình (không cố định trong code) | `models/events.py` |
| Event: `EventInquiry → EventQuotation(+Version, Line) → EventProject` | Lead → báo giá (phiên bản gửi rồi là bất biến, `revise` tạo bản mới) → dự án | events.py, `services/events/*` |
| `EventAllocation`, `EventPayment`, `EventStaffAssignment` | Hoa giữ cho dự án, cọc/tất toán/hoàn, phân công (chặn trùng lịch) | events.py |

Quy tắc bất biến quan trọng: **tiền là số nguyên VNĐ** (không float); `Order.total = subtotal − discount_total + delivery_fee` có CHECK; sự kiện **không xóa cứng** bản ghi nghiệp vụ (dùng `archived`/`cancelled`); mỗi dòng sổ kho thuộc **một** nơi dùng (`order_id` XOR `event_project_id`).

## 7. Môi trường & chạy

Yêu cầu: **Docker Desktop**, Node 22. (Python chạy trong Docker — xem gotcha Smart App Control bên dưới.)

```powershell
Copy-Item .env.example .env          # đặt JWT_SECRET (≥32 ký tự) và DEMO_ACCOUNT_PASSWORD
docker compose up -d --build         # Postgres + Redis + API (tự alembic upgrade) + Celery worker
docker compose exec api python -m app.cli seed-demo --reset --demo-accounts
npm --prefix frontend install
npm --prefix frontend run dev        # http://localhost:5173  (admin: /admin)
```

- Swagger: http://localhost:8000/docs · Health: `/api/v1/health` (503 nếu DB/Redis lỗi).
- Test BE: `docker compose exec api pytest -q` · Lint: `docker compose exec api ruff format . ; docker compose exec api ruff check .`
- Build FE: `npm --prefix frontend run build` (chạy `tsc -b` rồi `vite build`).

Biến môi trường quan trọng (đầy đủ trong [.env.example](.env.example) và `backend/app/core/config.py`):

| Biến | Ghi chú |
|---|---|
| `JWT_SECRET` | **Bắt buộc**, ≥32 ký tự — thiếu thì API không khởi động (CI kiểm tra điều này) |
| `DATABASE_URL`, `REDIS_URL`, `TEST_DATABASE_URL` | URL được tự chuẩn hóa sang `postgresql+asyncpg://` |
| `CORS_ORIGINS`, `FRONTEND_URL` | `FRONTEND_URL` tự thêm vào CORS + định tuyến trang kết quả thanh toán |
| `PAYMENT_RETURN_URL`, `MOCK_PAY_SECRET`, `MOCK_GATEWAY_ENABLED` | Cổng thanh toán giả lập (HMAC-SHA512 kiểu VNPay) |
| `GOONG_API_KEY` | Tùy chọn; trống → Haversine × 1.3 và tắt gợi ý địa chỉ |
| `DEMO_MODE`, `DEMO_ACCOUNT_PASSWORD`, `RUN_WORKER_IN_WEB` | Bản demo công khai trên Render |
| `VITE_API_BASE_URL` (FE, lúc build) | Trống ở dev (dùng proxy); prod = URL API |

Deploy: Render Blueprint, `autoDeploy`; API container chạy `backend/scripts/start.sh` (wait-db → `alembic upgrade head` → seed demo nếu `DEMO_MODE` → Celery nền nếu `RUN_WORKER_IN_WEB` → uvicorn). Chi tiết: [docs/DEPLOY.md](docs/DEPLOY.md).

## 8. Quy ước chung

- **Ngôn ngữ:** code/identifier/commit bằng **tiếng Anh**; comment, docstring, UI, tài liệu bằng **tiếng Việt** (có dấu). Thông điệp lỗi API (`detail`) bằng tiếng Anh, FE dịch theo `code`.
- **Lỗi API thống nhất:** `{"detail", "code", "extra"}`; FE dựa vào `code` (xem [frontend/src/lib/errors.ts](frontend/src/lib/errors.ts) ↔ [backend/app/core/errors.py](backend/app/core/errors.py)). Thêm mã lỗi mới ở BE thì thêm câu tiếng Việt tương ứng ở FE.
- **Git:** commit message tiếng Anh, câu mệnh lệnh ngắn ("Add …", "Fix …", "Polish …"); các commit đầu có hậu tố `(day N)` theo lộ trình 2 tuần. Nhánh hiện tại `feature/event-services-frontend`, nhánh chính `main`. Commit dùng trailer `Co-Authored-By` khi do Claude tạo.
- **Migration:** tên file `YYYYMMDD_<rev>_<slug>.py` (`file_template` trong `backend/alembic.ini`); CI chạy `alembic check` nên **model và migration phải khớp**.
- **Format:** BE ruff (line 100); FE không có ESLint/Prettier — chỉ `tsc` strict (`noUnusedLocals/Parameters`).

## 9. Gotcha & nợ kỹ thuật (đã kiểm chứng trong repo)

1. **Chạy Python bằng Docker, không dùng venv Windows.** Smart App Control của Windows chặn DLL biên dịch sẵn (asyncpg, SQLAlchemy). Code `backend/` được mount vào container nên sửa là tự reload.
2. **Tài liệu:** khi tài liệu và code khác nhau, tin code. Bộ đầy đủ và cập nhật nhất là [docs/handbook/](docs/handbook/README.md).
3. **Mới thêm, chưa lên `main`** (2026-12-10): thư viện ảnh (`backend/app/{api/v1,models,schemas,services}/media.py`, migration `20261129_6446cdd287a6_media_library.py`, `frontend/src/admin/media.tsx`, `MediaPage.tsx`, `lib/image.ts`) và giao diện sự kiện (Lookbook, photos).
4. **Gói free của Render:** API "ngủ" sau 15' (FE có `ServerWakeBanner`), Postgres free hết hạn 30 ngày, Celery chạy chung container web (`RUN_WORKER_IN_WEB`) nên job tạm dừng khi API ngủ. Production thật nên tách worker và chỉ chạy **một** beat.
5. **Thanh toán chỉ có `mock`** (`payment_provider: Literal["mock"]`); thêm VNPay = thêm một `PaymentProvider` mới.
6. **Không có test FE** (không có framework test trong `package.json`); chỉ type-check + build trong CI.
7. **Rate limit fail-open:** Redis lỗi thì cho qua (ghi log). `TRUST_PROXY_HEADERS` chỉ bật khi đứng sau proxy tin cậy, nếu không khách tự giả IP được.
8. Ảnh tải lên lưu trong Postgres (Render xóa ổ đĩa mỗi deploy); ảnh được nén WebP ở trình duyệt trước khi gửi (tối đa 5 MB phía BE).
9. `maps.py` ghi rõ: định dạng request/response Goong **chưa kiểm chứng với API thật** (chưa có key).

## 10. Liên kết

- **Sổ tay bàn giao đầy đủ** (nghiệp vụ, database, API, hiện trạng, hướng dẫn): [docs/handbook/README.md](docs/handbook/README.md)
- Backend chi tiết: [backend/AIAgent.md](backend/AIAgent.md)
- Frontend chi tiết: [frontend/AIAgent.md](frontend/AIAgent.md)
- Thiết kế & quyết định: [docs/DESIGN.md](docs/DESIGN.md) · Sự kiện: [docs/EVENTS.md](docs/EVENTS.md) · Deploy: [docs/DEPLOY.md](docs/DEPLOY.md) · Roadmap: [docs/ROADMAP.md](docs/ROADMAP.md)
