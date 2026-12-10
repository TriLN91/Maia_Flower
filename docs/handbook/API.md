# API: quy ước dùng chung

> Danh sách đủ 141 endpoint kèm quyền, tham số, schema: [API_REFERENCE.md](API_REFERENCE.md) (sinh tự động). Chi tiết từng trường: Swagger `http://localhost:8000/docs`.

## 1. Quy ước
- Tiền tố `/api/v1` ([router.py](../../backend/app/api/v1/router.py)). Cổng giả lập nằm ngoài, ở `/mock-gateway/*` ([mock_gateway.py](../../backend/app/api/mock_gateway.py)), production mặc định tắt.
- `/shop/*` công khai; `/admin/*`, `/staff` cần đăng nhập.
- JSON; riêng đăng nhập là form OAuth2 (`username` = email), upload ảnh là multipart.

## 2. Xác thực và quyền
1. `POST /api/v1/auth/login` → `access_token` (HS256, hết hạn sau `JWT_EXPIRE_MINUTES` = 60, không có refresh).
2. Gửi `Authorization: Bearer <token>`.
3. Mỗi request đọc lại tài khoản từ DB, nên khóa hoặc đổi quyền có hiệu lực ngay ([deps.py](../../backend/app/api/deps.py)).

`CurrentStaff` = staff + owner; `CurrentOwner` = chỉ owner. Kiểm thêm trong service: thợ sửa lô chỉ được đổi độ tươi; một số bước chuyển trạng thái đơn / dự án chỉ owner ([BUSINESS.md](BUSINESS.md)).

Khách không đăng nhập; quyền xem dựa trên token bí mật trong URL: `tracking_token` (đơn, yêu cầu), `public_token` (báo giá).

## 3. Định dạng lỗi
```json
{"detail": "Not enough flowers", "code": "OUT_OF_STOCK", "extra": {"shortages": []}}
```
Frontend rẽ nhánh theo `code` và dịch sang tiếng Việt ở [lib/errors.ts](../../frontend/src/lib/errors.ts). **Ngoại lệ:** lỗi 401/403 của dependency và lỗi validate 422 của FastAPI chỉ có `detail`, không có `code`.

## 4. Mã lỗi theo nhóm

| Nhóm | Mã |
|---|---|
| Chung | `BAD_REQUEST`, `NOT_FOUND`, `CONFLICT`, `RATE_LIMITED`, `DUPLICATE`, `IN_USE`, `NULL_NOT_ALLOWED`, `FORBIDDEN`, `INVALID_TRANSITION` |
| Catalog | `FLOWER_IN_USE`, `UNKNOWN_FLOWER_TYPE`, `INACTIVE_FLOWER_TYPE` |
| Kho | `INSUFFICIENT_STOCK`, `INVALID_RECEIVED_AT`, `INVALID_EXPIRY`, `FORBIDDEN_FIELDS`, `NO_CHANGE`, `BATCH_CLOSED`, `INACTIVE_*` |
| Đặt hàng | `TEMPLATE_UNAVAILABLE`, `OUT_OF_STOCK`, `IDEMPOTENCY_KEY_REUSED`, `SLOT_NOT_FOUND`, `SLOT_FULL`, `SLOT_CLOSED`, `SLOT_TOO_LATE`, `SLOT_OUT_OF_WINDOW` |
| Giao hàng | `OUT_OF_DELIVERY_RANGE`, `DELIVERY_QUOTE_EXPIRED`, `INVALID_DELIVERY_QUOTE` |
| Thanh toán | `ORDER_NOT_PAYABLE`, `HOLD_EXPIRED`, `INVALID_SIGNATURE` |
| Tài khoản | `EMAIL_TAKEN`, `CANNOT_DEMOTE_SELF`, `LAST_OWNER`, `WRONG_PASSWORD` |
| Ảnh | `EMPTY_FILE`, `FILE_TOO_LARGE`, `UNSUPPORTED_IMAGE` |
| Sự kiện: catalog, yêu cầu | `INACTIVE_CATEGORY`, `INACTIVE_PACKAGE`, `UNKNOWN_EVENT_TYPE`, `UNKNOWN_SERVICE`, `UNKNOWN_TEMPLATE`, `INVALID_RECURRENCE`, `INVALID_PRICE_RANGE`, `EVENT_DATE_PAST`, `INVALID_BUDGET`, `INQUIRY_ARCHIVED`, `INACTIVE_STAFF`, `INVALID_SUBMISSION` |
| Sự kiện: báo giá | `CUSTOMER_REQUIRED`, `INQUIRY_CLOSED`, `INVALID_EVENT_WINDOW`, `DISCOUNT_TOO_LARGE`, `QUOTATION_LOCKED`, `QUOTATION_EMPTY`, `EVENT_DATE_REQUIRED`, `INVALID_VALID_UNTIL`, `ALREADY_DRAFT`, `QUOTATION_ACCEPTED`, `QUOTATION_SUPERSEDED`, `QUOTATION_EXPIRED`, `QUOTATION_NOT_ACCEPTED`, `ALREADY_CONVERTED` |
| Sự kiện: dự án, hoa | `NO_TEARDOWN`, `TEARDOWN_REQUIRED`, `PROJECT_CLOSED`, `INVALID_WINDOW`, `STAFF_CONFLICT`, `REFUND_TOO_LARGE`, `ALREADY_RESERVED`, `NOT_RESERVED`, `DEPOSIT_REQUIRED`, `RESERVE_TOO_EARLY`, `EVENT_STARTED`, `NO_FLOWER_REQUIREMENTS`, `STOCK_NOT_RESERVED`, `STOCK_RESERVED`, `STOCK_IN_USE`, `PROJECT_<TRẠNG_THÁI>` |

## 5. Giới hạn tần suất
Redis, cửa sổ trượt ([rate_limit.py](../../backend/app/core/rate_limit.py)). Vượt → 429 + `Retry-After`. **Redis lỗi thì cho qua.** `TRUST_PROXY_HEADERS` chỉ bật khi đứng sau proxy tin cậy.

| Việc | Theo IP | Theo định danh |
|---|---|---|
| Đăng nhập | 5 / phút | 10 / 15 phút / email |
| Tính giỏ | 60 / phút | |
| Tạo đơn | 20 / phút | 5 / 10 phút / SĐT |
| Theo dõi đơn | 30 / phút | |
| Bắt đầu thanh toán | 10 / phút | |
| Gợi ý địa chỉ, chi tiết địa điểm | 30 / phút mỗi loại | |
| Báo giá ship | 20 / phút | |
| Gửi yêu cầu sự kiện | 5 / 10 phút | 3 / giờ / SĐT |
| Xem yêu cầu / báo giá | 60 / phút | |
| Duyệt, từ chối báo giá | 10 / phút | |

## 6. Header đáng chú ý
- `Idempotency-Key` khi `POST /shop/orders` (xem [BUSINESS.md §4.3](BUSINESS.md#43-tạo-đơn-một-transaction-all-or-nothing)).

## 7. Luồng đặt hàng đầu cuối

```mermaid
sequenceDiagram
  participant W as Web
  participant A as API
  participant G as Cổng giả lập
  W->>A: POST /shop/delivery/quote
  A-->>W: phí + token ký (15')
  W->>A: POST /shop/cart/quote
  W->>A: POST /shop/orders (Idempotency-Key)
  A-->>W: mã đơn + tracking_token (giữ 15')
  W->>A: POST /shop/orders/track/{token}/pay
  A-->>W: payment_url
  W->>G: khách thanh toán
  G->>A: GET /payments/mock/ipn (đổi trạng thái)
  G-->>W: redirect /payment-result (chỉ hiển thị)
```
