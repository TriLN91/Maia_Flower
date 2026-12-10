# Nghiệp vụ

> Mô tả **hành vi thật của code**. Khi tài liệu và code khác nhau, tin code và sửa tài liệu.
> Dữ liệu: [DATABASE.md](DATABASE.md) · API & mã lỗi: [API.md](API.md).

## 1. Bài toán và vai trò

Một tiệm hoa bán **mẫu bó có công thức cố định**. Hoa mau hỏng, một đơn dùng nhiều loại hoa, nhu cầu tăng vọt ngày lễ, giao theo khung giờ có hạn mức.

| Vai trò | Đăng nhập | Quyền |
|---|---|---|
| Khách | Không | Xem, đặt, thanh toán, theo dõi bằng link bí mật; gửi yêu cầu sự kiện, duyệt báo giá |
| Thợ (`staff`) | JWT | Xem catalog/kho/đơn/giá/dự báo/dự án; nhập lô, ghi hao hụt, chỉnh độ tươi; chuyển trạng thái đơn và dự án (bước thường). **Không** xem yêu cầu và báo giá sự kiện |
| Chủ shop (`owner`) | JWT | Tất cả |

## 2. Kho theo lô

Nguồn: [services/inventory.py](../../backend/app/services/inventory.py).

### 2.1 Nhập lô
- Loại hoa và NCC phải đang hoạt động.
- `received_at` mặc định là bây giờ; không được ở tương lai (cho lệch 5 phút), lùi tối đa 30 ngày.
- Hạn mặc định = `received_at + vase_life_days`; phải sau ngày nhập.
- Ghi một dòng `import`.

### 2.2 Độ tươi
```
độ_tươi_theo_giờ = 1 − (đã_qua / tổng_hạn), kẹp [0,1]
độ_tươi = min(theo_giờ, freshness_override)   # thợ chỉ được HẠ, không làm hoa "tươi lại"
bán được ⇔ status=active ∧ tồn>0 ∧ độ_tươi>0 ∧ chưa quá hạn
```
Khi đặt hàng, lô còn phải **còn hạn tới giờ kết thúc khung giao** (`sellable_filter`).

### 2.3 Thao tác và trạng thái lô

| Thao tác | Ai | Hiệu ứng |
|---|---|---|
| Chỉnh `freshness_override` | staff | Không đổi tồn |
| Sửa hạn / giá vốn | owner (`FORBIDDEN_FIELDS` nếu thợ) | Gia hạn lô `needs_review` → bán lại |
| Ghi hao hụt (`waste`) | staff | Trừ tồn, cần lý do |
| Bỏ lô (`discard`) | owner | Trừ hết phần còn lại, status `discarded` (đóng, không sửa được) |
| Kiểm kê (`adjust`) | owner | Đặt tồn = số đếm, ghi chênh lệch; bằng nhau → `NO_CHANGE` |

```mermaid
stateDiagram-v2
  [*] --> active: nhập lô
  active --> depleted: tồn = 0
  depleted --> active: nhả giữ chỗ
  active --> needs_review: quá hạn (job đêm)
  needs_review --> active: owner gia hạn
  active --> discarded: bỏ lô
  needs_review --> discarded: bỏ lô
```

Loại biến động: `import`, `reserve`, `release`, `waste`, `adjust`. **Không có `sell`**: hoa đã bị trừ lúc giữ chỗ.

## 3. Catalog bán lẻ

Nguồn: [services/catalog.py](../../backend/app/services/catalog.py).

- Không tắt được loại hoa đang nằm trong công thức của mẫu **đang bán** (`FLOWER_IN_USE`).
- Công thức chỉ nhận loại hoa tồn tại và đang hoạt động; bật lại mẫu cũng kiểm lại điều này.
- Đổi giá mẫu → ghi `template_price_history`.
- Xóa cứng chỉ khi bản ghi chưa từng dùng, ngược lại `IN_USE` (hãy tắt thay vì xóa).
- Khách chỉ thấy mẫu `is_active`; sắp xếp `name|price_asc|price_desc|newest`, lọc khoảng giá.
- **Giá vốn mẫu** ([costing.py](../../backend/app/services/costing.py)) = giá TB có trọng số các lô còn hàng (làm tròn lên), chưa có lô thì dùng `reference_cost`. Cảnh báo `BELOW_COST` và `LOW_MARGIN_AT_MAX_DISCOUNT`.

## 4. Giỏ hàng và đặt đơn

Nguồn: [services/checkout.py](../../backend/app/services/checkout.py), [reservations.py](../../backend/app/services/reservations.py).

### 4.1 Giới hạn đầu vào
- Giỏ 1–10 dòng, mỗi mẫu một dòng, 1–20 bó/dòng.
- SĐT di động Việt Nam, chuẩn hóa về `0xxxxxxxxx` (nhận `+84`, `84`).

### 4.2 Tính tiền
```
thành_tiền_dòng = giá × số_bó × (100 − %giảm) // 100
discount_total  = Σ (giá × số_bó − thành_tiền_dòng)
total           = subtotal − discount_total + phí_ship
```
Server luôn tự tính. Trình duyệt chỉ lưu `template_id` + số lượng.

`POST /shop/cart/quote` **không giữ gì**; cờ `available` xét hoa bán được tại thời điểm hiện tại (không xét khung giao), nên đặt đơn vẫn có thể báo `OUT_OF_STOCK`.

### 4.3 Tạo đơn (một transaction, all-or-nothing)
1. Header `Idempotency-Key`: gửi lại cùng nội dung → trả đơn cũ; khác nội dung → `IDEMPOTENCY_KEY_REUSED` (422). Token báo giá ship không tính vào "nội dung".
2. Kiểm chữ ký báo giá ship, tính phí.
3. Khóa (khung, ngày), giữ 1 chỗ.
4. Gộp nhu cầu cành của cả giỏ theo loại hoa, khóa lô theo FEFO, thiếu bất kỳ loại nào → `OUT_OF_STOCK` kèm danh sách thiếu.
5. Phân bổ vào từng dòng đơn, ghi `reserve`.
6. Mã đơn `MF-YYMMDD-XXXX` (bỏ ký tự dễ nhầm 0/O/1/I), `tracking_token` ngẫu nhiên, giữ chỗ `HOLD_MINUTES` = 15.

## 5. Giao hàng

### 5.1 Khung giờ ([delivery_slots.py](../../backend/app/services/delivery_slots.py))
- Đặt từ hôm nay tới `BOOKING_WINDOW_DAYS` = 7 ngày (`SLOT_OUT_OF_WINDOW`).
- Phải trước giờ bắt đầu ít nhất `ORDER_LEAD_TIME_MINUTES` = 120 (`SLOT_TOO_LATE`).
- Owner ghi đè sức chứa hoặc đóng khung theo ngày; không hạ dưới số đã giữ.

### 5.2 Quãng đường ([maps.py](../../backend/app/services/maps.py))
Có `GOONG_API_KEY` → Goong; không có hoặc lỗi → Haversine × 1.3. Cache Redis. Gợi ý địa chỉ chỉ khi có key.

### 5.3 Báo giá ship có chữ ký ([delivery_quote.py](../../backend/app/services/delivery_quote.py))
JWT (audience riêng `maia:delivery-quote`, hạn 15 phút) chứa tọa độ + km. Lúc đặt hàng chỉ tin dữ liệu trong token.

### 5.4 Công thức phí ([delivery_fee.py](../../backend/app/services/delivery_fee.py))
Mặc định (owner sửa được):

| Tham số | Mặc định |
|---|---|
| Điểm shop | Chợ Bến Thành (10.7725, 106.6980) |
| Phí cơ bản | 20.000đ cho 3 km đầu |
| 3–10 km | 5.000đ/km |
| 10–15 km | 7.000đ/km |
| Tối đa | 15 km (`OUT_OF_DELIVERY_RANGE`) |
| Phụ phí ngày lễ | +20% (làm tròn lên nghìn) vào 14/2, 8/3, 20/10, 20/11, 24/12 |
| Miễn phí ship | tiền hàng sau giảm ≥ 1.500.000đ **và** ≤ 5 km |

Km làm tròn **lên** 0,1. Danh sách ngày lễ phụ phí (cài đặt giao hàng) **tách biệt** với hệ số lễ của dự báo.

## 6. Thanh toán

Nguồn: [services/payments/](../../backend/app/services/payments/). Chỉ có cổng **giả lập**, ký HMAC-SHA512 theo chuẩn VNPay 2.1.0.

- Chỉ đơn `pending_payment` còn hạn giữ mới thanh toán được; mỗi lần bấm tạo `txn_ref` mới.
- **Chỉ IPN đổi trạng thái.** Return URL chỉ để hiển thị.
- IPN: sai chữ ký `97`, không thấy giao dịch `01`, sai tiền `04`, đã xử lý `02`, thành công `00`.

| Kết quả IPN | Đơn đang | Hệ quả |
|---|---|---|
| Thất bại / khách hủy | bất kỳ | Payment `failed`/`cancelled`; đơn giữ nguyên, thử lại được |
| Thành công | `pending_payment` | → `paid` |
| Thành công | `expired` (tiền về trễ) | Thử giữ lại hoa + khung giờ: được → `paid`, không → `needs_refund` |
| Thành công | khác (đã trả / đã hủy) | `payments.needs_refund = true`, trạng thái đơn không đổi |

**Hoàn tiền làm thủ công** ngoài hệ thống, rồi owner bấm `needs_refund → cancelled`.

## 7. Vòng đời đơn

Nguồn: [order_workflow.py](../../backend/app/services/order_workflow.py).

```mermaid
stateDiagram-v2
  [*] --> pending_payment
  pending_payment --> paid: IPN thành công
  pending_payment --> expired: quá 15' (job)
  pending_payment --> cancelled: owner
  expired --> paid: tiền về trễ, còn hoa
  expired --> needs_refund: tiền về trễ, hết hoa
  paid --> preparing: staff
  preparing --> delivering: staff
  delivering --> completed: staff
  paid --> needs_refund: owner hủy (nhả hoa)
  needs_refund --> cancelled: owner đã hoàn tiền
```

Hủy/hết hạn trả hoa **về đúng lô đã lấy** và nhả chỗ khung giờ. **Đơn đã `preparing` hoặc `delivering` không có đường hủy** trong hệ thống.

## 8. "Cần bán gấp", giảm giá động, dự báo

### 8.1 Giảm giá ([pricing.py](../../backend/app/services/pricing.py), chạy mỗi giờ)
```
mỗi loại hoa:
  sắp_hết_hạn = cành bán được hết hạn trong horizon_days (2)
  dư_thừa     = sắp_hết_hạn − ceil(nhu_cầu_dự_kiến trong horizon)
  nếu dư_thừa ≥ min_surplus_stems (5):
      %hoa = bậc theo số ngày còn lại (≤2 ngày: 10%, ≤1 ngày: 20%)
mỗi mẫu:
  raw    = trung bình %hoa có trọng số theo số cành trong công thức
  target = làm tròn(raw) → kẹp trần 30% → kẹp sàn biên lợi nhuận (giá sau giảm ≥ vốn × 1.2)
  mới    = đổi tối đa ±10 điểm % mỗi lần chạy
tắt công tắc tổng / mẫu khóa / mẫu ngừng bán → về 0% ngay
```
Nhu cầu dự kiến lấy từ dự báo đã lưu; chưa có thì TB 14 ngày. Mục "Tươi nhất hôm nay" = tối đa 6 mẫu đang giảm hoặc dùng hoa dư.

### 8.2 Dự báo ([forecast_model.py](../../backend/app/services/forecast_model.py), [forecasting.py](../../backend/app/services/forecasting.py))
```
dự_báo(hoa, ngày) = nền(hoa, thứ) × hệ_số_lễ
nền = TB cùng thứ trong 8 tuần, đã chia cho hệ số lễ của từng ngày
      (<3 điểm → TB mọi ngày gần đây)
```
- Hệ số riêng của loại hoa thắng hệ số chung; cùng cấp lấy lớn nhất.
- "Số bán" tính theo **ngày đặt** (giờ VN), bỏ đơn `cancelled/expired/needs_refund`. Đơn mất do hết hoa không được ghi nhận.
- Lưu 14 ngày tới, chạy 00:15 hằng đêm.
- Model version: `weekday-mean-8w+holiday-v1`.

### 8.3 Gợi ý nhập hàng
```
số ngày phủ = min(cover_days (4), vase_life_days)
cần = dự_báo × (1 + an_toàn 15%) − (tồn còn dùng được − cành sự kiện chưa giữ)
làm tròn lên theo bó 10
```

### 8.4 Backtest
Rolling origin 56 ngày × 7 ngày tới. Theo README, trên dữ liệu mô phỏng: mô hình WAPE 40,4% so với 46,0% (TB 14 ngày) và 58,3% (cùng thứ tuần trước). Đây là số ghi lại, không được chạy lại khi viết tài liệu này.

## 9. Dịch vụ hoa sự kiện / B2B

Thiết kế gốc: [../EVENTS.md](../EVENTS.md). Nguồn: [services/events/](../../backend/app/services/events/).

```mermaid
flowchart LR
  I[Yêu cầu tư vấn] --> Q1[Báo giá v1] --> Qn[revise: v2…] --> A[accepted] --> C[convert] --> P[Dự án] --> D[Ghi cọc] --> R[Giữ hoa] --> W[Chuẩn bị → giao → dựng → xong]
```

### 9.1 Catalog
Nhóm → dịch vụ (`fixed|per_unit|per_table|per_area|recurring|quote`, giá "từ" chỉ tham khảo) và gói (`one_time`, hoặc `recurring` weekly/monthly; giá ước tính). Khách chỉ thấy mục đang bật **và** nhóm đang bật. Gói `recurring` chỉ là mô tả: **không có lịch tự sinh đơn/dự án định kỳ**.

### 9.2 Yêu cầu tư vấn (mã `EV-…`)
- Bắt buộc tên + SĐT. Ngày sự kiện không được ở quá khứ. Có trường bẫy bot `website`. Rate limit 5 lần / 10 phút / IP.
- Không giữ hoa. Owner có thể nhập yêu cầu nhận qua điện thoại/Zalo.

| Từ | Chuyển tay được tới |
|---|---|
| `new` | contacted, consultation, rejected, cancelled, archived |
| `contacted` | consultation, negotiation, rejected, cancelled, archived |
| `consultation` | contacted, negotiation, rejected, cancelled, archived |
| `quotation_sent` | negotiation, rejected, cancelled |
| `negotiation` | consultation, rejected, cancelled |
| `completed` | archived |
| `rejected`, `cancelled` | contacted (mở lại), archived |

Hệ thống tự đặt: `quotation_sent` (gửi báo giá), `negotiation` (revise), `confirmed` (tạo dự án), `completed/cancelled` (theo dự án). Yêu cầu `archived` không sửa được.

### 9.3 Báo giá (mã `BG-…`)
- Tạo từ yêu cầu (chép thông tin) hoặc độc lập; có thể đổ dòng từ gói (giá = giá mẫu bó / giá "từ" của dịch vụ).
- Dòng: `arrangement|service|labor|transport|setup|teardown|fee|other`; dòng hoa khai **số cành mỗi loại cho một đơn vị** (chọn mẫu bó thì tự chép công thức).
- Tiền: `tax = round((subtotal − discount) × tax_pct)` (0–20%), `deposit = round(total × deposit_pct)`, làm tròn nửa lên.
- Chỉ `draft` sửa được (`QUOTATION_LOCKED`).
- **Gửi** yêu cầu: có ≥1 dòng, có giờ sự kiện ở tương lai. Cấp `public_token`, hạn mặc định 14 ngày.
- **Revise**: tạo bản nháp mới; bản đang chờ duyệt thành `revised`; bản `accepted` không revise được.
- Khách mở link lần đầu → `viewed`. Link bản cũ → `QUOTATION_SUPERSEDED`. Quá hạn → `expired` (khi xem/duyệt và job đêm).
- Chấp nhận **chưa** tạo dự án và **chưa** giữ hoa.

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> sent: gửi
  sent --> viewed: khách mở
  sent --> accepted
  viewed --> accepted
  sent --> rejected
  viewed --> rejected
  sent --> expired
  viewed --> expired
  sent --> revised: revise
  viewed --> revised: revise
```

### 9.4 Dự án (mã `DA-…`)
Tạo bằng `convert` từ phiên bản `accepted` (một lần duy nhất). Chép khách, sự kiện, `total`, `deposit_required`.

| Chuyển | Ai | Điều kiện |
|---|---|---|
| confirmed → planning | owner | |
| confirmed/planning → preparing | staff | Đã giữ hoa, nếu báo giá có dòng hoa |
| preparing → ready → delivering → setup | staff | |
| setup → teardown → completed | staff | khi `teardown_required` |
| setup → completed | staff | khi không cần tháo dỡ |
| confirmed/planning/preparing/ready → cancelled | owner | Nhả hoa đã giữ |

- Ràng buộc giờ: giao bắt đầu trước sự kiện; dựng xong trước sự kiện; tháo dỡ sau sự kiện.
- Đang giữ hoa thì không đổi được giờ sự kiện (`STOCK_RESERVED`).
- Phân công: chặn trùng khung giờ giữa các dự án đang chạy (`STAFF_CONFLICT`).
- Thanh toán ghi tay (`deposit|balance|refund`); hoàn không vượt số đã thu. Trạng thái tiền suy ra: `unpaid, partial, deposit_paid, paid, overpaid`.
- Thợ xem bản "ops" không có thông tin tiền.

### 9.5 Giữ hoa cho dự án
Điều kiện (mỗi điều không đạt là một "blocker"): dự án ở `confirmed/planning/preparing`; chưa giữ; đủ cọc (owner có thể bỏ qua, được ghi lịch sử); trong vòng 7 ngày trước sự kiện; sự kiện chưa bắt đầu. Hoa phải còn hạn tới khi sự kiện kết thúc (mặc định bắt đầu + 6 giờ). All-or-nothing, cùng FEFO và sổ kho với đơn lẻ. Nhả được khi còn `confirmed…ready`.

## 10. Thư viện ảnh
JPEG/PNG/WebP (nhận dạng theo nội dung file), ≤ 5 MB; trình duyệt nén WebP cạnh dài 1600px trước khi gửi. Trùng nội dung dùng lại ảnh cũ. Chỉ xóa được ảnh không còn nơi nào dùng (`IN_USE` kèm danh sách). Dùng cho mẫu bó, loại hoa, dịch vụ, gói. Ảnh tham khảo của khách vẫn là link ngoài.

## 11. Tài khoản
Mật khẩu 8–128 ký tự (argon2), email chuẩn hóa chữ thường. Không tự hạ quyền/khóa chính mình; phải còn ít nhất một owner hoạt động. Không xóa tài khoản, chỉ khóa. JWT 60 phút, không refresh.

## 12. Job tự động (giờ Việt Nam)

| Job | Khi nào | Việc |
|---|---|---|
| `expire_unpaid_orders` | mỗi phút (tối đa 100 đơn/lần) | Nhả đơn quá hạn giữ |
| `recompute_pricing` | phút 05 mỗi giờ | Giá động |
| `recompute_forecasts` | 00:15 | Dự báo |
| `mark_expired_batches` | 00:30 | Lô quá hạn → `needs_review` |
| `expire_event_quotations` | 00:45 | Báo giá hết hạn |
| `demo_auto_restock` | 06:00 | Chỉ khi `DEMO_MODE` |

## 13. Từ điển thuật ngữ

| Thuật ngữ | Nghĩa |
|---|---|
| FEFO | First Expired, First Out |
| Lô (batch) | Một lần nhập một loại hoa |
| Giữ chỗ (hold) | Trừ tồn + chiếm khung giờ trong khi chờ trả tiền |
| IPN | Cổng thanh toán gọi server-to-server báo kết quả |
| WAPE | Σ\|thực − dự báo\| / Σ thực |
| Surplus | Số cành sắp hết hạn dự kiến không bán kịp |
