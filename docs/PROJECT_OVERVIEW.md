# Maia Flower — Tổng quan dự án

> Website bán hoa bó cho một cửa hàng, với backend được thiết kế quanh một đặc tính: **hoa là hàng mau hỏng**.

| | |
|---|---|
| **Web cho khách** | https://maia-flower-web.onrender.com |
| **Trang quản trị** | https://maia-flower-web.onrender.com/admin |
| **API (Swagger)** | https://maia-flower.onrender.com/docs |
| **Mã nguồn** | https://github.com/TriLN91/Maia_Flower |
| **Loại dự án** | Dự án cá nhân, full-stack (trọng tâm backend), làm trong 2 tuần |

*API chạy gói miễn phí của Render nên có thể "ngủ" — lần đầu mở mất khoảng 1 phút để khởi động. Thanh toán dùng cổng giả lập, không có tiền thật.*

---

## 1. Bài toán

Một tiệm hoa bán theo **mẫu bó có sẵn** (vd. "5 hồng + 3 baby + 4 bạch đàn"). Khác với hàng thông thường:

- **Mỗi cành hoa có hạn dùng vài ngày.** Nhập về mà không bán kịp là mất trắng.
- **Một bó dùng nhiều loại hoa**, một đơn lại có nhiều bó → kiểm tra tồn kho phải tính cho cả giỏ.
- **Nhu cầu dao động mạnh theo ngày lễ** (14/2, 8/3, 20/10, 20/11, Ngày của Mẹ, Tết…).
- **Giao theo khung giờ**, mỗi khung chỉ nhận được số đơn giới hạn.

Dự án giải quyết bằng ba khối nghiệp vụ liên kết với nhau:

```
 Dự báo nhu cầu  ──▶  "Cần bán gấp" + giảm giá động  ──▶  Tồn kho theo lô + FEFO
 (biết sẽ bán bao     (biết hoa nào sẽ THỪA trước khi     (khi bán, luôn lấy đúng
  nhiêu, theo lễ)      hết hạn → tự giảm giá có kiểm soát)   lô sắp hết hạn trước)
```

## 2. Người dùng

| Vai trò | Đăng nhập | Làm được gì |
|---|---|---|
| **Khách** | Không cần | Xem mẫu, lọc theo màu/giá, thêm vào giỏ, ghim địa chỉ trên bản đồ để tính phí ship, chọn khung giờ, thanh toán, theo dõi đơn qua link bí mật |
| **Thợ bó** | JWT | Xem đơn cần làm, biết lấy hoa từ lô nào, cập nhật trạng thái đơn, ghi nhận hoa hỏng |
| **Chủ shop** | JWT | Mọi quyền của thợ + nhập lô, quản lý loại hoa / mẫu / giá, cấu hình phí ship, khung giờ, giảm giá; xem dự báo và gợi ý nhập hàng |

## 3. Tính năng chính

### Khách hàng
- Trang chủ có mục **"Tươi nhất hôm nay"** (mẫu dùng hoa cần bán gấp, đang được giảm giá), bộ lọc màu/giá, sắp xếp.
- Chi tiết mẫu: thành phần bó, mức ưu đãi và lý do, khung giờ giao sớm nhất.
- Giỏ hàng nhiều bó, thanh tiến độ miễn phí ship.
- Checkout không cần tài khoản: bản đồ ghim vị trí (Leaflet/OpenStreetMap), phí ship tính theo quãng đường, chọn khung giờ, lời nhắn thiệp.
- Hoa và khung giờ được **giữ 15 phút** chờ thanh toán, có đồng hồ đếm ngược.
- Theo dõi đơn theo thời gian thực (tự làm mới), "Đơn của tôi" lưu trên trình duyệt.

### Quản trị
- **Tổng quan** theo khung giờ trong ngày.
- **Đơn hàng:** chuyển trạng thái theo quy trình (state machine), nhật ký trạng thái.
- **Kho theo lô:** thanh độ tươi từng lô, nhập lô, ghi hao hụt, kiểm tra sổ kho.
- **Mẫu & giá:** giá vốn hiện tại, cảnh báo biên lợi nhuận, danh sách "Cần bán gấp" kèm lý do giảm giá.
- **Dự báo:** biểu đồ nhu cầu theo loại hoa, gợi ý lượng cần nhập, kết quả backtest.
- **Cài đặt:** giảm giá động (trần, sàn biên lợi nhuận, công tắc tổng), khung giờ và sức chứa.

### Dịch vụ hoa sự kiện / B2B (web cho khách + quản trị)
- Catalog dịch vụ và gói (tiệc cưới, nhà hàng – khách sạn, doanh nghiệp, khai trương…) do chủ shop cấu hình.
- Yêu cầu tư vấn công khai → báo giá có phiên bản (khóa khi đã gửi, khách xem / chấp nhận qua link) → dự án.
- Dự án: đặt cọc, phân công nhân viên (chặn trùng lịch), giữ hoa qua cùng sổ kho FEFO với đơn lẻ.
- Chi tiết: [docs/EVENTS.md](EVENTS.md).

## 4. Điểm kỹ thuật nổi bật

1. **Chống bán vượt cho cả giỏ hàng.** Gộp nhu cầu của mọi bó theo loại hoa, phân bổ trong một transaction all-or-nothing, khóa dòng (`SELECT … FOR UPDATE`) theo thứ tự cố định để tránh deadlock. Có test bắn 50 request đặt hàng đồng thời: không bán vượt.
2. **FEFO có xét giờ giao.** Lấy lô hết hạn sớm nhất *mà vẫn còn hạn tới giờ kết thúc khung giao*; đơn hết hạn giữ chỗ thì hoa được nhả về **đúng lô cũ**.
3. **Sổ kho bất biến (ledger).** Mọi thay đổi tồn kho (nhập, giữ, nhả, hỏng, điều chỉnh) là một dòng `inventory_movements`; tồn kho luôn tính lại được từ lịch sử, có API đối soát.
4. **Giữ hai tài nguyên khan hiếm cùng lúc.** Hoa và chỗ trong khung giờ được giữ trong cùng một transaction — cùng thành công hoặc cùng thất bại.
5. **Thanh toán an toàn.** Cổng giả lập ký **HMAC-SHA512 theo chuẩn VNPay**, nên phần xác minh chữ ký, kiểm tra số tiền, IPN idempotent, xử lý IPN đến trễ / gửi trùng là code thật. Thay bằng VNPay chỉ cần thêm một provider mới.
6. **Guest checkout an toàn.** Link theo dõi dùng token ngẫu nhiên không đoán được, **idempotency key** chống đặt trùng khi bấm 2 lần, rate limit bằng Redis (cửa sổ trượt, script Lua nguyên tử) chống dò mã và spam đơn giữ hoa.
7. **Phí ship không giả mạo được.** Server tự tính quãng đường (Goong, dự phòng Haversine khi lỗi), cache Redis, báo giá có hạn và có chữ ký HMAC; client không gửi phí lên.
8. **Giảm giá tự động nhưng có rào chắn.** Chỉ giảm khi dự báo cho thấy thật sự thừa; có trần giảm, sàn biên lợi nhuận, giới hạn biến động mỗi lần chạy, khóa theo mẫu, công tắc tổng và nhật ký lý do cho từng lần đổi giá.
9. **Dự báo nhu cầu có kiểm chứng.** Mô hình *thứ trong tuần × hệ số lễ*, backtest rolling-origin trên 5.880 điểm: **WAPE 40,4%**, tốt hơn trung bình 14 ngày (46,0%) và "cùng thứ tuần trước" (58,3%). Dùng WAPE thay MAPE vì MAPE bùng nổ ở ngày chỉ bán 1–2 cành.
10. **Thiết kế có thể thay thế (ports & adapters).** `PaymentProvider`, `DistanceProvider` — đổi mock sang dịch vụ thật không đụng logic nghiệp vụ.

## 5. Kiến trúc

```
┌────────────────────┐        ┌──────────────────────────────────────────┐
│ React (Static Site)│  REST  │ FastAPI                                  │
│  • web cho khách   │───────▶│  catalog · checkout · orders · inventory │
│  • trang quản trị  │◀───────│  pricing · forecasting · delivery        │
└────────────────────┘        │  payments (PaymentProvider)              │
                              └────────┬──────────────────┬──────────────┘
   Cổng thanh toán giả lập ───IPN────▶ │                  │
   Goong / Haversine ◀────────────────▶│                  │
                                 ┌─────▼──────┐     ┌─────▼─────┐   ┌──────────────┐
                                 │ PostgreSQL │     │   Redis   │◀──│ Celery worker│
                                 └────────────┘     └───────────┘   │ + beat       │
                                                (cache, rate limit, └──────────────┘
                                                 broker)
```

**Job nền (Celery beat):**

| Job | Lịch | Việc |
|---|---|---|
| `expire_unpaid_orders` | mỗi phút | Nhả hoa + khung giờ của đơn quá 15 phút chưa thanh toán |
| `recompute_pricing` | mỗi giờ | Tính lại điểm "cần bán gấp" và mức giảm giá |
| `recompute_forecasts` | 00:15 hằng đêm | Cập nhật dự báo nhu cầu |
| `mark_expired_batches` | 00:30 hằng đêm | Đánh dấu lô quá hạn cần kiểm tra |
| `demo_auto_restock` | 06:00 hằng sáng | Tự nhập hàng cho bản demo công khai |

## 6. Công nghệ

| Lớp | Công nghệ |
|---|---|
| **Backend** | Python 3.12, FastAPI, SQLAlchemy 2 (async), Alembic, Pydantic, Celery, argon2, JWT |
| **Dữ liệu** | PostgreSQL, Redis |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS 4, TanStack Query, React Router, Leaflet |
| **Kiểm thử & chất lượng** | pytest (DB test riêng, test đồng thời), ruff, `tsc` |
| **Hạ tầng** | Docker Compose, GitHub Actions CI, Render (Blueprint `render.yaml`) |

## 7. Quy mô

| Hạng mục | Số lượng |
|---|---|
| API endpoint | 141 |
| Bảng cơ sở dữ liệu | 37 |
| Migration (Alembic) | 10 |
| Test tự động (backend) | 271 test, 24 file — tất cả pass (2026-12-10) |
| Dòng code Python (app / test) | ~13.200 / ~4.500 |
| Dòng code TypeScript (frontend) | ~12.100 |

**Dữ liệu demo:** script mô phỏng 365 ngày bán hàng, tái lập được bằng seed (nhập lô theo lịch, đơn theo thứ trong tuần và ngày lễ, lấy hoa FEFO, hoa hỏng theo chất lượng nhà cung cấp). Với `--seed 42`: 7.346 đơn, ngày đông nhất 14/2 (126 đơn), hao hụt 13,5%, sổ kho khớp 100%. *Đây là dữ liệu mô phỏng, không phải số liệu kinh doanh thật.*

## 8. Mô hình dữ liệu (rút gọn)

```
flower_types ─┬─< batches ──< inventory_movements          (tồn kho theo lô + sổ kho)
              │       └────< order_allocations              (kết quả FEFO)
              ├─< template_items >── bouquet_templates ─┬─< template_price_history
              ├─< urgency_scores                        ├── template_discounts
              └─< demand_forecasts                      └─< template_discount_log

orders ─┬─< order_items ──< order_allocations
        ├─< order_events                                    (nhật ký trạng thái)
        ├─< payments
        └── delivery_slot_days >── delivery_slots           (khung giờ + sức chứa theo ngày)

staff_users · suppliers · holiday_factors · shop_settings
```

Vòng đời đơn: `pending_payment → paid → preparing → delivering → completed`, cùng các nhánh `cancelled`, `expired`, `needs_refund` (thanh toán về sau khi giữ chỗ đã hết hạn và không còn hoa).

## 9. Chạy thử trên máy

Yêu cầu: Docker Desktop, Node.js 20+.

```bash
cp .env.example .env                       # đặt JWT_SECRET và DEMO_ACCOUNT_PASSWORD
docker compose up -d --build               # Postgres + Redis + API + Celery worker
docker compose exec api python -m app.cli seed-demo --reset --demo-accounts
npm --prefix frontend install && npm --prefix frontend run dev
```

- Web: http://localhost:5173 · Quản trị: http://localhost:5173/admin
- Tài khoản demo: `owner@maiaflower.vn` (chủ shop), `tho@maiaflower.vn` (thợ bó), mật khẩu là `DEMO_ACCOUNT_PASSWORD`.
- Chạy test: `docker compose exec api pytest -q`

Chi tiết hơn: [Sổ tay dự án](handbook/README.md) · [README](../README.md) · [Tài liệu thiết kế](DESIGN.md) · [Hướng dẫn deploy](DEPLOY.md) · [Lộ trình](ROADMAP.md)

## 10. Hướng phát triển

- Test tải bằng Locust (RPS, độ trễ p95 khi nhiều người đặt cùng lúc).
- Tích hợp VNPay thật (chỉ cần thêm `VNPayProvider`).
- Thông báo SMS/Zalo khi đơn đổi trạng thái.
- Thay thế hoa thông minh khi thiếu một loại, chấm điểm nhà cung cấp.
- Dự báo bằng mô hình ML (Prophet / gradient boosting) mà không đổi API.
