# Giao diện: bản đồ màn hình

> Kỹ thuật (state, component, style): [frontend/AIAgent.md](../../frontend/AIAgent.md). File này cho biết **màn hình nào làm gì, ở đâu trong code**. Viết từ code, chưa đối chiếu bằng cách chạy giao diện.

## 1. Khu khách
Khai báo route ở [main.tsx](../../frontend/src/main.tsx). `/` là trang giới thiệu tĩnh [index.html](../../frontend/index.html), không thuộc app React.

| Đường dẫn | Màn hình | File trong `frontend/src/pages/` |
|---|---|---|
| `/mau-hoa` | Danh sách mẫu, "Tươi nhất hôm nay" | `HomePage.tsx` |
| `/mau/:slug` | Chi tiết mẫu, thêm vào giỏ | `TemplatePage.tsx` |
| `/gio-hang` | Giỏ, thanh tiến độ miễn phí ship | `CartPage.tsx` |
| `/dat-hang` | Ghim bản đồ → khung giờ → thông tin → đặt (tải tách riêng vì có Leaflet) | `CheckoutPage.tsx` |
| `/payment-result` | Kết quả sau cổng thanh toán, tự cập nhật khi chờ IPN | `PaymentResultPage.tsx` |
| `/don/:token` | Theo dõi đơn, đếm ngược giữ hoa, thanh toán lại | `TrackPage.tsx` |
| `/don-cua-toi` | Đơn đã đặt trên trình duyệt này, mở đơn bằng link | `MyOrdersPage.tsx` |
| `/dich-vu-su-kien` | Giới thiệu dịch vụ, gói, ảnh | `events/EventsLandingPage.tsx` |
| `/dich-vu-su-kien/dich-vu/:slug`, `…/goi/:slug` | Chi tiết | `events/EventDetailPages.tsx` |
| `/dich-vu-su-kien/tu-van` | Form yêu cầu, câu hỏi đổi theo loại sự kiện | `events/InquiryPage.tsx` |
| `/yeu-cau/:token`, `/bao-gia/:token` | Theo dõi yêu cầu; xem, chấp nhận, từ chối báo giá | `events/TokenPages.tsx` |

## 2. Khu quản trị (`/admin`)
Khai báo menu và route ở [AdminApp.tsx](../../frontend/src/admin/AdminApp.tsx). 🔒 = chỉ chủ shop. Trên điện thoại, 4 mục chính nằm ở thanh dưới, còn lại trong "Thêm".

| Đường dẫn sau `/admin` | Màn hình | File trong `admin/pages/` |
|---|---|---|
| (gốc) | Tổng quan hôm nay | `DashboardPage.tsx` |
| `/don-hang[/:id]` | Danh sách (tự làm mới 30 giây) và chi tiết đơn | `OrdersPage.tsx` |
| `/mau-bo[/moi, /:id]` | Mẫu bó, công thức, giá vốn, lịch sử giá | `TemplatesPage.tsx` |
| `/gia` | Hoa cần bán gấp, mức giảm và lý do | `PricingPage.tsx` |
| `/anh` | Thư viện ảnh | `MediaPage.tsx` |
| `/kho` | Tồn theo loại, lô, sổ kho | `InventoryPage.tsx` |
| `/loai-hoa`, `/nha-cung-cap` | Danh mục | `FlowerTypesPage.tsx`, `SuppliersPage.tsx` |
| `/du-bao` | Dự báo, gợi ý nhập, backtest, hệ số lễ | `ForecastPage.tsx`, `HolidaysCard.tsx` |
| `/su-kien` | Tổng quan sự kiện | `events/OverviewPage.tsx` |
| `/su-kien/yeu-cau[/:id]` 🔒 | Yêu cầu tư vấn | `events/InquiriesPage.tsx` |
| `/su-kien/bao-gia[/:id]` 🔒 | Soạn, gửi, sửa đổi báo giá | `events/QuotationsPage.tsx` |
| `/su-kien/du-an[/:id]` | Dự án, hoa, nhân viên, thanh toán | `events/ProjectsPage.tsx` |
| `/su-kien/lich` | Lịch tháng | `events/SchedulePage.tsx` |
| `/su-kien/dich-vu`, `/su-kien/goi[/:id]` | Catalog sự kiện (thợ chỉ xem) | `events/ServicesPage.tsx`, `events/PackagesPage.tsx` |
| `/nhan-vien` 🔒 | Tài khoản | `StaffPage.tsx` |
| `/giao-hang` 🔒 | Khung giờ, phí ship | `DeliveryPage.tsx` |
| `/cai-dat` 🔒 | Giảm giá động, sức chứa theo ngày | `SettingsPage.tsx` |

Ẩn menu và nút chỉ để tiện dùng; **quyền thật do API kiểm**.

## 3. Dữ liệu ở trình duyệt

| Khóa | Nơi | Nội dung |
|---|---|---|
| `maia.cart.v1` | localStorage | `template_id` + số lượng (tối đa 20/dòng), đồng bộ giữa các tab |
| `maia.orders.v1` | localStorage | Tối đa 30 đơn: mã, token, thời điểm |
| `maia.admin.session` | sessionStorage | Token, vai trò, hạn; đóng tab là đăng xuất |

## 4. Gọi API
- Khách: [api/client.ts](../../frontend/src/api/client.ts), sự kiện: [api/events.ts](../../frontend/src/api/events.ts).
- Quản trị: [admin/api.ts](../../frontend/src/admin/api.ts), [admin/eventsApi.ts](../../frontend/src/admin/eventsApi.ts); gặp 401 thì đăng xuất.
- TanStack Query: dữ liệu "tươi" 30 giây, không tự tải lại khi quay lại tab, không thử lại lỗi 4xx.
- Lỗi hiển thị qua [lib/errors.ts](../../frontend/src/lib/errors.ts).
- API đang ngủ (bản demo): [ServerWakeBanner](../../frontend/src/components/ServerWakeBanner.tsx).

## 5. Bản sao luật ở frontend (sửa backend thì sửa cả đây)

| Luật | Frontend | Backend |
|---|---|---|
| Bước chuyển trạng thái đơn | `TRANSITIONS` trong `admin/api.ts` | `order_workflow.py` |
| Tối đa 20 bó/dòng | `lib/cart.ts` | `schemas/orders.py` |
| Menu theo vai trò | `AdminApp.tsx` | `api/deps.py` + từng route |
| Mã lỗi → tiếng Việt | `lib/errors.ts` | nơi ném lỗi trong `services/` |
