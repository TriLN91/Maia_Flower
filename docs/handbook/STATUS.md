# Hiện trạng dự án

> Chụp ngày **2026-12-10**, nhánh `feature/event-services-frontend`. File này cũ nhanh nhất: cập nhật sau mỗi đợt làm việc.

## 1. Kết quả kiểm tra ngày 2026-12-10 (trên máy dev, gồm thư viện ảnh)

| Kiểm tra | Kết quả |
|---|---|
| `ruff format --check`, `ruff check` | Sạch |
| `pytest -q` | **271 passed**, 2 cảnh báo |
| `alembic check` | Không lệch giữa model và migration |
| `npm run build` | Thành công |
| Thử tay trên trình duyệt | **Không thực hiện** |
| CI GitHub, bản đang chạy trên Render | **Không kiểm tra** |

## 2. Đã làm được

| Mảng | Nội dung |
|---|---|
| Nền tảng | FastAPI, Postgres, Redis, Celery, Docker, CI 3 job, đăng nhập JWT 2 vai trò |
| Bán lẻ | Catalog, mẫu bó + công thức + lịch sử giá, giỏ hàng, đặt không cần đăng nhập, theo dõi đơn |
| Kho | Lô, sổ kho chỉ-thêm, FEFO, độ tươi, hao hụt, kiểm kê, đối soát |
| Giao hàng | Phí theo quãng đường, khung giờ có hạn mức, ghi đè theo ngày |
| Thanh toán | Cổng giả lập kiểu VNPay, IPN idempotent, xử lý tiền về trễ |
| Thông minh | Giảm giá động có rào chắn, dự báo nhu cầu, gợi ý nhập hàng, backtest |
| Sự kiện / B2B | Dịch vụ, gói, yêu cầu, báo giá nhiều phiên bản, dự án, cọc, giữ hoa, phân công, lịch (backend + web) |
| Quản trị | Web đầy đủ cho các mảng trên |
| Ảnh | Thư viện ảnh lưu trong DB, chọn ảnh cho mẫu, loại hoa, dịch vụ, gói |
| Vận hành | Image production, `render.yaml`, chế độ demo, seed 365 ngày, rate limit |

Theo README, 13/14 ngày của lộ trình đã xong; bản demo: web `https://maia-flower-web.onrender.com`, API `https://maia-flower.onrender.com`.

## 3. Việc chưa đưa lên `main`

- Các commit trên nhánh hiện tại chưa có ở `origin/main` (xem `git log origin/main..HEAD`): giao diện sự kiện, CRUD quản trị, thư viện ảnh, tài liệu.
- Thư viện ảnh, chỉnh giao diện, ảnh sự kiện và tài liệu đã được commit trên nhánh này ngày 2026-12-10, **chưa push**.
- Các thư mục `.agents/`, `.claude/skills/`, `.taste-skill/`, `skills-lock.json` là công cụ trợ lý, không thuộc sản phẩm; quyết định commit hay bỏ qua trước khi `git add`.

## 4. Chưa làm

| Việc | Ghi chú |
|---|---|
| Test tải (Locust), video demo | Ngày 14 của [ROADMAP](../ROADMAP.md) |
| VNPay thật | `payment_provider` chỉ có `mock` |
| Hoàn tiền trong hệ thống | Đang làm tay |
| Thanh toán online cho sự kiện | Owner ghi nhận tay |
| Thông báo Zalo / SMS / email | |
| Lịch lặp cho gói định kỳ | Gói `recurring` chỉ là mô tả |
| API tổng hợp doanh thu / công nợ sự kiện | Theo [EVENTS.md](../EVENTS.md) |
| API lịch rảnh nhân viên | Trùng lịch chỉ báo khi phân công |
| Khách tải ảnh tham khảo lên | Vẫn nhập link |
| Test frontend | Chưa có |
| Shop 3D, thay hoa thông minh, ảnh xác nhận bó, chấm điểm NCC, dự báo ML | Giai đoạn 2 trong ROADMAP |

## 5. Hạn chế và điểm cần để ý

| # | Vấn đề | Ảnh hưởng | Gợi ý |
|---|---|---|---|
| 1 | Đơn `preparing`/`delivering` không có đường hủy | Không xử lý được khách hủy muộn, giao thất bại | Quyết định chính sách rồi thêm transition |
| 2 | Cờ "còn hàng" khi tính giỏ không xét giờ giao | Giỏ báo còn nhưng đặt bị `OUT_OF_STOCK` | Truyền giờ giao vào quote |
| 3 | `restock_suggestions` truy vấn nhu cầu sự kiện trong vòng lặp từng loại hoa | N truy vấn | Gọi một lần ngoài vòng lặp |
| 4 | Hệ số lễ âm lịch / Ngày của Mẹ chỉ khai tới 2027 | Từ sau đó dự báo bỏ qua các dịp này | Thêm năm 2028 qua trang Dự báo hoặc migration |
| 5 | Ngày lễ phụ phí ship và hệ số lễ dự báo là hai danh sách riêng | Dễ cập nhật thiếu | Sửa cả hai |
| 6 | Pydantic cảnh báo kiểu `HttpUrl` vs `str` khi serialize ảnh (2 cảnh báo test) | Chưa gây lỗi test | Thống nhất kiểu URL trong schema sự kiện |
| 7 | Ảnh lưu `bytea` trong Postgres | DB phình, tốn dung lượng gói miễn phí | Chuyển object storage khi ảnh nhiều |
| 8 | Trang giới thiệu ghi cứng "11 mẫu", seed demo có 12 mẫu | Có thể lệch số trên web | Đối chiếu dữ liệu thật, sửa `frontend/index.html` |
| 9 | `TRUST_PROXY_HEADERS` lấy IP **đầu tiên** của `X-Forwarded-For` (`rate_limit.py`) | Nếu proxy nối thêm thay vì ghi đè header, khách có thể giả IP để lách giới hạn theo IP. **Chưa kiểm chứng trên Render** | Gửi thử request kèm header giả lên bản deploy; nếu lách được thì lấy IP do proxy thêm vào |
| 10 | Script `gen_appendix.py` nằm ngoài phạm vi lint của CI | Lỗi trong script chỉ lộ khi chạy | Chạy lại sau khi đổi model / API |
| 11 | JWT không refresh | Hết 60 phút phải đăng nhập lại | |
| 12 | Render miễn phí: web service ngủ (job dừng theo), Postgres hết hạn sau 30 ngày | Demo mất dữ liệu | Xem [DEPLOY.md](../DEPLOY.md) |
| 13 | Dữ liệu và độ chính xác dự báo là **mô phỏng** | Không phải số liệu kinh doanh thật | Backtest lại khi có dữ liệu thật |
| 14 | Định dạng request/response Goong chưa kiểm chứng với API thật (ghi chú trong `maps.py`) | Khi gắn key có thể lỗi và rơi về đường chim bay | Thử với key thật |

## 6. Bước tiếp theo đề xuất

1. Thử tay thư viện ảnh trên trình duyệt.
2. Mở PR vào `main`, chờ CI (merge là Render tự deploy, có migration mới).
3. Sửa mục 8 (nhỏ) và kiểm tra mục 9.
4. Quyết định chính sách hủy đơn muộn (mục 1).
5. Test tải + video demo.
6. VNPay sandbox.

## 7. Câu hỏi cần chủ shop xác nhận
Xem [EVENTS.md §9](../EVENTS.md): điều kiện giữ hoa (đủ cọc, trong 7 ngày), chuyển dự án thủ công, thu tiền sự kiện ngoài hệ thống, VAT nhập tay, trường bắt buộc, quyền của thợ.
