# Hướng dẫn vận hành cho chủ shop và thợ bó

> Tên nút và màn hình lấy từ code giao diện; chưa được đối chiếu bằng cách bấm thử. Luật đầy đủ: [BUSINESS.md](BUSINESS.md).

**Đăng nhập:** mở `/admin`, nhập email và mật khẩu. Đóng tab hoặc sau 60 phút phải đăng nhập lại. 🔒 = chỉ chủ shop.

## 1. Chuẩn bị lần đầu 🔒
1. **Nhân viên** → *Thêm nhân viên*, chọn vai trò Chủ shop hoặc Thợ bó.
2. **Loại hoa** → *Thêm loại hoa*: màu, số ngày tươi, giá vốn tham khảo.
3. **Nhà cung cấp** → *Thêm nhà cung cấp*.
4. **Kho** → *Nhập lô*.
5. **Mẫu bó hoa** → *Tạo mẫu mới*: công thức cành, giá, ảnh. Mẫu hiện ở cửa hàng ngay khi lưu.
6. **Giao hàng**: địa chỉ shop, bậc phí theo km, khung giờ và sức chứa.
7. **Cài đặt**: mức giảm giá tự động.

## 2. Việc mỗi ngày

### Buổi sáng
| Việc | Ở đâu |
|---|---|
| Xem đơn giao hôm nay theo khung giờ, lô cần xem xét | **Tổng quan** |
| Xem nên nhập bao nhiêu | **Dự báo** → *Gợi ý nhập hàng sáng mai* (xem từ hôm trước) |
| Nhập hoa mới về | **Kho** → *Nhập lô* |
| Loại hoa héo, hỏng | **Kho** → chọn loại hoa → *Ghi hỏng* |

### Xử lý đơn
| Đơn đang | Bấm | Ai |
|---|---|---|
| Đã thanh toán | *Bắt đầu bó* | thợ |
| Đang bó | *Giao cho shipper* | thợ |
| Đang giao | *Đã giao xong* | thợ |
| Chờ thanh toán | *Hủy đơn* (hoặc để tự hết hạn sau 15 phút) | 🔒 |
| Đã thanh toán, shop không làm được | *Hủy & hoàn tiền* | 🔒 |
| Chờ hoàn tiền | Chuyển tiền cho khách **bên ngoài hệ thống**, rồi bấm *Đã hoàn tiền* | 🔒 |

⚠️ Đơn đã bấm *Bắt đầu bó* thì **không hủy được** nữa.

Trong chi tiết đơn có mục *Thanh toán*: dòng ghi "cần hoàn" là khoản tiền thu thừa, phải trả lại khách.

### Cuối ngày
- Đếm lại hoa: **Kho** → *Kiểm kê* 🔒, nhập số đếm được thực tế.
- Lô quá hạn được đánh dấu *Cần xem xét* lúc 00:30: bỏ lô (🔒 *Bỏ lô*) hoặc 🔒 gia hạn nếu hoa còn tốt.
- Hoa còn bán được nhưng xuống sắc: sửa lô, đặt *Độ tươi chỉnh tay* (chỉ hạ được độ tươi).

## 3. Giá và giảm giá
- **Giá & giảm giá** cho biết hoa nào dư, mẫu nào đang giảm và *vì sao giá thay đổi*.
- Giá tự cập nhật mỗi giờ; 🔒 *Tính lại giảm giá* để áp ngay.
- Không muốn một mẫu bị giảm: bật *Không áp giảm giá động*. Tắt toàn bộ: **Cài đặt** → *Bật giảm giá tự động*.

## 4. Chuẩn bị ngày lễ 🔒
1. **Dự báo** → *Hệ số ngày lễ*: kiểm tra có dịp đó chưa (Tết và Ngày của Mẹ phải thêm theo năm). Hệ số 2 = gấp đôi ngày thường.
2. Bấm *Tính lại dự báo*, xem gợi ý nhập hàng.
3. **Cài đặt** → *Khung giờ giao theo ngày*: tăng sức chứa, hoặc đóng khung ngày nghỉ.
4. **Giao hàng** → *Ngày lễ áp phụ thu* (danh sách riêng, dạng MM-DD).

## 5. Sự kiện

### 5.1 Từ yêu cầu tới dự án 🔒
1. **Yêu cầu tư vấn**: yêu cầu từ web, hoặc *Nhập yêu cầu* khi khách gọi/nhắn.
2. Gọi khách, cập nhật trạng thái, phân người phụ trách, ghi chú nội bộ.
3. *Tạo báo giá* từ yêu cầu. Thêm hạng mục; với dòng hoa nhớ khai **công thức cành / 1 đơn vị** (không khai thì hệ thống không biết cần giữ hoa).
4. *Lưu nháp* → *Xem trước* → *Gửi khách* → *Chép link* gửi qua Zalo/email. Hệ thống không tự gửi.
   ⚠️ Đừng tự mở link của khách: lần mở đầu được tính là khách đã xem.
5. Khách muốn đổi: *Tạo bản sửa đổi*. Khách trả lời qua điện thoại: *Ghi nhận khách chấp nhận / từ chối*.
6. Khi đã chấp nhận: *Chuyển thành dự án*.

### 5.2 Chạy dự án
1. 🔒 Mục thanh toán → *Ghi nhận cọc*.
2. 🔒 Mục hoa → giữ hoa, trong 7 ngày trước sự kiện. Thiếu hoa thì nhập thêm lô rồi thử lại.
3. 🔒 *Phân công* nhân viên theo khung giờ.
4. Chuyển tiến độ: chuẩn bị → sẵn sàng → giao → dựng → (tháo dỡ) → hoàn thành.
5. 🔒 *Ghi nhận tất toán*.

Khách đổi ngày khi đã giữ hoa: *Nhả hoa* → sửa giờ → giữ lại.

Thợ xem **Dự án** (*Chỉ dự án của tôi*) và **Lịch sự kiện**; không thấy tiền.

## 6. Ảnh 🔒
**Thư viện ảnh**: kéo thả ảnh, thêm *Mô tả ảnh*. Chỉ xóa được ảnh không còn dùng; xóa là mất hẳn.

## 7. Gặp sự cố

| Thông báo / hiện tượng | Cách xử lý |
|---|---|
| Không tắt được loại hoa | Loại hoa còn trong mẫu đang bán: sửa công thức hoặc ngừng bán mẫu trước |
| Không xóa được (đã từng dùng) | Dùng *Ngừng dùng* / *Ẩn* |
| Khách báo không đặt được khung giờ | Khung kín, đóng, hoặc còn dưới 2 giờ |
| Khách ở xa | Chỉ giao trong bán kính đã cài (mặc định 15 km) |
| Khách đã trả tiền mà đơn "Chờ hoàn tiền" | Tiền về sau khi hết giờ giữ và không còn hoa: hoàn tiền rồi bấm *Đã hoàn tiền* |
| Tổng quan báo kho "đang lệch" | Báo người phát triển; đừng sửa số bằng kiểm kê để che |
| "Người này đã có lịch trùng giờ" | Đổi khung giờ hoặc chọn người khác |
