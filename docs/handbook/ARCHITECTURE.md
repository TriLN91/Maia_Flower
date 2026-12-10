# Kiến trúc

> Cấu trúc thư mục và từng file: [backend/AIAgent.md](../../backend/AIAgent.md), [frontend/AIAgent.md](../../frontend/AIAgent.md). File này mô tả **các tiến trình chạy ra sao và nói chuyện với nhau thế nào**.

## 1. Thành phần

```mermaid
flowchart LR
  B[Trình duyệt]
  S[Web tĩnh: index.html + app React]
  A[API FastAPI]
  W[Celery worker + beat]
  P[(PostgreSQL)]
  R[(Redis)]
  G[Goong Maps - tùy chọn]
  B --> S
  B -- /api/v1 --> A
  A --> P
  A --> R
  A -.-> G
  R --> W
  W --> P
```

| Thành phần | Giữ gì |
|---|---|
| Web | Không có server-side render. Giỏ hàng và danh sách đơn ở `localStorage`; phiên quản trị ở `sessionStorage` |
| API | Không lưu trạng thái trong tiến trình |
| PostgreSQL | Toàn bộ dữ liệu, kể cả ảnh tải lên |
| Redis | Rate limit, cache bản đồ, broker Celery |
| Celery | Job định kỳ + IPN trễ của cổng giả lập ([workers/](../../backend/app/workers/)) |

## 2. Đường đi của một request

```
route (api/v1) → dependency: phiên DB, xác thực, quyền, rate limit
              → schema Pydantic kiểm đầu vào
              → service: luật nghiệp vụ, khóa dòng, commit
              → schema đầu ra
lỗi: service ném AppError → handler chung trả {detail, code, extra}
```

- API dùng một engine async, `pool_pre_ping=True`; mỗi request một `AsyncSession` ([db.py](../../backend/app/core/db.py)), `expire_on_commit=False`.
- Celery task là hàm đồng bộ: mỗi lần chạy tạo event loop và engine riêng (`NullPool`).
- Celery: `acks_late` và `reject_on_worker_lost`, nên task có thể chạy lại. **Viết job mới phải idempotent.** Lịch khai bằng giờ UTC ([celery_app.py](../../backend/app/workers/celery_app.py)); bảng giờ Việt Nam ở [BUSINESS.md §12](BUSINESS.md#12-job-tự-động-giờ-việt-nam).

## 3. Ba môi trường

| | Dev | CI | Production (Render) |
|---|---|---|---|
| API | `backend/Dockerfile`, mount code, `--reload` | cài trực tiếp trên runner | `Dockerfile` gốc → [start.sh](../../backend/scripts/start.sh) |
| Web | Vite `:5173`, proxy `/api`, `/mock-gateway` | `npm run build` | Static Site, rewrite `/*` → `/app.html` |
| Worker | container `worker` | không | chung container API (`RUN_WORKER_IN_WEB`) |
| Origin | cùng origin nhờ proxy | | web và API khác origin → CORS |

**Khởi động production:** chờ DB → `alembic upgrade head` → seed nếu `DEMO_MODE` và DB trống → Celery (tùy chọn) → uvicorn. Migration chạy tự động mỗi lần deploy, nên migration phải an toàn với dữ liệu đang có.

**Chế độ một dịch vụ:** đặt `FRONTEND_DIST_DIR` thì API phục vụ luôn bản build web ([main.py](../../backend/app/main.py)). `render.yaml` hiện không dùng chế độ này.

## 4. Cấu hình
Mọi biến đọc qua [config.py](../../backend/app/core/config.py) (tên biến = tên trường viết hoa). Mẫu: `.env.example`. Biến production: [DEPLOY.md](../DEPLOY.md).

| Nhóm | Biến |
|---|---|
| Bắt buộc | `JWT_SECRET` (≥32), `DATABASE_URL`, `REDIS_URL` |
| Nghiệp vụ | `ORDER_LEAD_TIME_MINUTES`, `BOOKING_WINDOW_DAYS`, `HOLD_MINUTES`, `DELIVERY_QUOTE_MINUTES`, `EVENT_RESERVE_WINDOW_DAYS`, `EVENT_QUOTE_VALID_DAYS`, `SHOP_TIMEZONE` |
| Thanh toán | `PAYMENT_PROVIDER`, `MOCK_PAY_SECRET`, `MOCK_GATEWAY_ENABLED`, `PUBLIC_BASE_URL`, `PAYMENT_RETURN_URL` |
| Web/API | `CORS_ORIGINS`, `FRONTEND_URL`, `FRONTEND_DIST_DIR`, `VITE_API_BASE_URL` (lúc build web) |
| Bảo vệ | `RATE_LIMIT_ENABLED`, `TRUST_PROXY_HEADERS` |
| Bản đồ | `GOONG_API_KEY`, `GOONG_BASE_URL`, `GOONG_TIMEOUT_SECONDS`, `ROAD_FACTOR` |
| Demo | `DEMO_MODE`, `DEMO_ACCOUNT_PASSWORD` |

Cài đặt chủ shop đổi được lúc đang chạy (phí ship, giảm giá) nằm trong bảng `shop_settings`, không phải biến môi trường.

## 5. Bảo mật

| Lớp | Cách làm |
|---|---|
| Mật khẩu | argon2; email không tồn tại vẫn so với hash giả để không lộ qua thời gian phản hồi ([security.py](../../backend/app/core/security.py)) |
| Phiên | JWT HS256 60 phút; kiểm lại tài khoản trong DB mỗi request |
| Khách | Link chứa token ngẫu nhiên; số điện thoại che bớt ở trang theo dõi đơn |
| Giá | Server tự tính; phí ship dựa trên token ký |
| Thanh toán | Chữ ký HMAC-SHA512, kiểm số tiền, idempotent |
| Chống lạm dụng | Rate limit ([API.md §5](API.md#5-giới-hạn-tần-suất)), bẫy bot ở form sự kiện |
| Upload | Nhận dạng theo nội dung file, giới hạn 5 MB |
| Production | Cổng giả lập mặc định tắt; seed demo bị từ chối nếu không có `DEMO_MODE` |

Chưa có đợt rà soát bảo mật độc lập (nằm trong kế hoạch ngày 14).
