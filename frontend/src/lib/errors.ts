import { ApiError } from "../api/client";

/** Đổi mã lỗi backend thành câu tiếng Việt cho khách. Dựa vào `code`, không đọc `detail`. */
export function friendlyError(err: unknown): string {
  if (!(err instanceof ApiError)) return "Không kết nối được tới cửa hàng. Bạn kiểm tra mạng nhé.";
  const x = err.extra;
  switch (err.code) {
    case "OUT_OF_STOCK": {
      const items = (x.shortages as { name: string; needed: number; available: number }[]) ?? [];
      const list = items.map((s) => `${s.name} (cần ${s.needed}, còn ${s.available})`).join(", ");
      return `Rất tiếc, shop vừa hết hoa tươi cho đơn này: ${list}. Bạn bớt số lượng hoặc chọn mẫu khác nhé.`;
    }
    case "TEMPLATE_UNAVAILABLE":
      return "Có mẫu trong giỏ đã ngừng bán. Bạn xóa mẫu đó khỏi giỏ giúp shop nhé.";
    case "SLOT_FULL":
      return "Khung giờ này vừa kín chỗ. Bạn chọn khung giờ khác nhé.";
    case "SLOT_TOO_LATE":
      return "Khung giờ này quá gần, shop không kịp bó hoa. Bạn chọn khung muộn hơn nhé.";
    case "SLOT_OUT_OF_WINDOW":
    case "SLOT_CLOSED":
      return "Khung giờ này không nhận đơn. Bạn chọn ngày/giờ khác nhé.";
    case "OUT_OF_DELIVERY_RANGE":
      return `Địa chỉ cách shop khoảng ${x.distance_km} km — ngoài vùng giao (tối đa ${x.max_km} km).`;
    case "DELIVERY_QUOTE_EXPIRED":
    case "INVALID_DELIVERY_QUOTE":
      return "Báo giá ship đã hết hạn. Bạn chọn lại vị trí giao hàng nhé.";
    case "HOLD_EXPIRED":
      return "Đã quá 15 phút giữ hoa. Bạn đặt lại đơn mới nhé.";
    case "ORDER_NOT_PAYABLE":
      return "Đơn này không còn chờ thanh toán.";
    case "INVALID_SIGNATURE":
      return "Link kết quả thanh toán không hợp lệ. Mở đơn của bạn để xem trạng thái thật.";
    case "RATE_LIMITED":
      return `Bạn thao tác hơi nhanh, thử lại sau ${x.retry_after ?? 30} giây nhé.`;
    case "ADDRESS_SEARCH_UNAVAILABLE":
      return "Tìm địa chỉ đang tạm tắt — bạn ghim vị trí trên bản đồ nhé.";
    // ---- Quản trị (CRUD danh mục, kho, nhân viên, khung giờ)
    case "DUPLICATE":
      return "Tên này đã tồn tại. Bạn đặt tên khác nhé.";
    case "EMAIL_TAKEN":
      return "Email này đã có tài khoản.";
    case "CANNOT_DEMOTE_SELF":
      return "Bạn không thể tự hạ quyền hoặc khóa tài khoản của chính mình.";
    case "LAST_OWNER":
      return "Shop cần ít nhất một chủ shop đang hoạt động.";
    case "FLOWER_IN_USE":
      return "Loại hoa này đang nằm trong công thức của mẫu đang bán.";
    case "INACTIVE_FLOWER_TYPE":
    case "UNKNOWN_FLOWER_TYPE":
      return "Công thức có loại hoa đã ngừng dùng hoặc không tồn tại.";
    case "INACTIVE_SUPPLIER":
      return "Nhà cung cấp này đã ngừng hợp tác.";
    case "BATCH_CLOSED":
      return "Lô này đã đóng (hết hoặc đã bỏ), không chỉnh được nữa.";
    case "INSUFFICIENT_STOCK":
      return "Lô không còn đủ số cành đó.";
    case "NO_CHANGE":
      return "Số đếm bằng đúng số đang có, không cần điều chỉnh.";
    case "INVALID_EXPIRY":
      return "Hạn dùng phải sau ngày nhập lô.";
    case "INVALID_RECEIVED_AT":
      return "Ngày nhập không hợp lệ.";
    case "SLOT_OVERLAP":
      return "Khung giờ này trùng với một khung đã có.";
    case "CAPACITY_BELOW_RESERVED":
      return "Sức chứa không được thấp hơn số đơn đã đặt trong khung.";
    // ---- Thư viện ảnh
    case "UNSUPPORTED_IMAGE":
      return "Chỉ nhận ảnh JPEG, PNG hoặc WebP.";
    case "FILE_TOO_LARGE":
      return "Ảnh quá lớn (tối đa 5 MB sau khi nén).";
    case "EMPTY_FILE":
      return "File ảnh trống.";
    // ---- Dịch vụ sự kiện / B2B (services/events/*)
    case "IN_USE":
      return "Mục này đã được dùng trong báo giá hoặc gói nên không xóa được. Bạn tắt hiển thị thay vì xóa nhé.";
    case "INACTIVE_CATEGORY":
      return "Nhóm dịch vụ này đang tắt.";
    case "INACTIVE_PACKAGE":
      return "Gói này đã ngừng nhận.";
    case "UNKNOWN_EVENT_TYPE":
      return `Loại sự kiện không tồn tại: ${(x.slugs as string[] | undefined)?.join(", ") ?? ""}.`;
    case "UNKNOWN_SERVICE":
      return "Có dịch vụ đã ngừng hoặc không tồn tại.";
    case "UNKNOWN_TEMPLATE":
      return "Có mẫu bó đã ngừng hoặc không tồn tại.";
    case "INVALID_PRICE_RANGE":
      return "Giá đến phải lớn hơn hoặc bằng giá từ.";
    case "INVALID_RECURRENCE":
      return "Gói định kỳ cần chọn tần suất (tuần / tháng); gói một lần thì để trống.";
    case "INVALID_BUDGET":
      return "Ngân sách tối đa phải lớn hơn hoặc bằng mức tối thiểu.";
    case "EVENT_DATE_PAST":
      return "Ngày sự kiện đã qua. Bạn chọn ngày từ hôm nay trở đi nhé.";
    case "EVENT_DATE_REQUIRED":
      return "Cần có ngày giờ sự kiện trước khi làm bước này.";
    case "INVALID_EVENT_WINDOW":
    case "INVALID_WINDOW":
      return "Giờ kết thúc phải sau giờ bắt đầu (giao trước sự kiện, dựng xong trước giờ bắt đầu, tháo dỡ sau khi kết thúc).";
    case "INQUIRY_ARCHIVED":
    case "INQUIRY_CLOSED":
      return "Yêu cầu này đã đóng, không làm tiếp được.";
    case "INVALID_TRANSITION":
      return "Không chuyển sang trạng thái đó được từ trạng thái hiện tại.";
    case "CUSTOMER_REQUIRED":
      return "Báo giá độc lập cần tên và số điện thoại khách.";
    case "QUOTATION_EMPTY":
      return "Báo giá chưa có dòng nào.";
    case "QUOTATION_LOCKED":
      return "Phiên bản này đã gửi cho khách nên bị khóa. Tạo bản sửa đổi để thay đổi.";
    case "QUOTATION_SUPERSEDED":
      return "Báo giá này đã có phiên bản mới hơn.";
    case "QUOTATION_EXPIRED":
      return "Báo giá đã hết hạn.";
    case "QUOTATION_ACCEPTED":
      return "Báo giá đã được chấp nhận nên không sửa đổi được.";
    case "QUOTATION_NOT_ACCEPTED":
      return "Chỉ chuyển thành dự án khi báo giá đã được chấp nhận.";
    case "ALREADY_CONVERTED":
      return "Báo giá này đã được chuyển thành dự án.";
    case "ALREADY_DRAFT":
      return "Phiên bản hiện tại đang là nháp, sửa trực tiếp được.";
    case "INVALID_VALID_UNTIL":
      return "Hạn hiệu lực phải từ hôm nay trở đi.";
    case "DISCOUNT_TOO_LARGE":
      return "Giảm giá không được lớn hơn tạm tính.";
    case "REFUND_TOO_LARGE":
      return "Số tiền hoàn lớn hơn số đã thu.";
    case "PROJECT_CLOSED":
      return "Dự án đã kết thúc hoặc đã hủy.";
    case "DEPOSIT_REQUIRED":
      return "Khách chưa đủ tiền cọc. Ghi nhận cọc hoặc chọn giữ hoa không cần cọc.";
    case "RESERVE_TOO_EARLY":
      return "Chỉ giữ hoa trong 7 ngày trước sự kiện để hoa còn tươi.";
    case "EVENT_STARTED":
      return "Sự kiện đã bắt đầu.";
    case "ALREADY_RESERVED":
    case "STOCK_RESERVED":
      return "Dự án đã giữ hoa. Nhả hoa trước nếu muốn đổi giờ sự kiện.";
    case "STOCK_NOT_RESERVED":
      return "Phải giữ hoa xong mới chuyển sang chuẩn bị được.";
    case "NOT_RESERVED":
      return "Dự án chưa giữ hoa nên không có gì để nhả.";
    case "STOCK_IN_USE":
      return "Hoa đã rời shop nên không nhả lại được.";
    case "NO_FLOWER_REQUIREMENTS":
      return "Báo giá đã chấp nhận không có dòng hoa nào để giữ.";
    case "NO_TEARDOWN":
      return "Dự án này không có tháo dỡ.";
    case "TEARDOWN_REQUIRED":
      return "Dự án có tháo dỡ, phải qua bước tháo dỡ trước khi hoàn thành.";
    case "INACTIVE_STAFF":
      return "Nhân viên này đã bị khóa.";
    case "STAFF_CONFLICT": {
      const c = (x.conflicts as { project: string }[] | undefined)?.map((k) => k.project).join(", ");
      return `Nhân viên đã được phân công trùng giờ${c ? ` ở dự án ${c}` : ""}. Chọn khung giờ hoặc người khác.`;
    }
    case "FORBIDDEN":
      return "Tài khoản của bạn không có quyền làm thao tác này.";
    case "RETRY":
      return "Hệ thống đang bận, bạn thử lại nhé.";
    case "NULL_NOT_ALLOWED":
    case "FORBIDDEN_FIELDS":
      return "Có ô bắt buộc đang để trống.";
    case "VALIDATION_ERROR":
      return "Thông tin chưa hợp lệ, bạn kiểm tra lại các ô nhé.";
    case "NOT_FOUND":
      return "Không tìm thấy thông tin.";
    default:
      return "Có lỗi xảy ra, bạn thử lại sau ít phút nhé.";
  }
}
