import type { OrderStatus } from "../api/types";

const vnd = new Intl.NumberFormat("vi-VN");
export const money = (n: number) => `${vnd.format(n)}đ`;

const TZ = "Asia/Ho_Chi_Minh";

export const timeRange = (start: string, end: string) => {
  const t = (iso: string) =>
    new Date(iso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", timeZone: TZ });
  const d = new Date(start).toLocaleDateString("vi-VN", {
    weekday: "long",
    day: "2-digit",
    month: "2-digit",
    timeZone: TZ,
  });
  return `${t(start)}–${t(end)}, ${d}`;
};

export const dateTime = (iso: string) =>
  new Date(iso).toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    timeZone: TZ,
  });

/** Ngày hôm nay theo giờ VN dạng YYYY-MM-DD, cộng thêm `offset` ngày. */
export function vnDate(offset = 0): string {
  const d = new Date(Date.now() + offset * 86_400_000);
  return d.toLocaleDateString("en-CA", { timeZone: TZ });
}

export const dayLabel = (iso: string, offset: number) => {
  if (offset === 0) return "Hôm nay";
  if (offset === 1) return "Ngày mai";
  const d = new Date(`${iso}T12:00:00+07:00`);
  return d.toLocaleDateString("vi-VN", { weekday: "short", day: "2-digit", month: "2-digit" });
};

/** Nhãn + tông màu trạng thái đơn, trong bảng màu Maia (không xanh dương / tím):
 * chờ = vàng đất, đang làm = đỏ rượu nhạt, xong = xanh xô thơm, dừng = xám ấm, cần hoàn = đỏ. */
export const STATUS: Record<OrderStatus, { label: string; tone: string }> = {
  pending_payment: { label: "Chờ thanh toán", tone: "bg-amber-100 text-amber-900" },
  paid: { label: "Đã thanh toán", tone: "bg-sage-100 text-sage-800" },
  preparing: { label: "Đang bó hoa", tone: "bg-brand-100 text-brand-800" },
  delivering: { label: "Đang giao", tone: "bg-paper text-ink ring-1 ring-inset ring-stone-300" },
  completed: { label: "Đã giao", tone: "bg-sage-700 text-white" },
  cancelled: { label: "Đã hủy", tone: "bg-stone-100 text-stone-600" },
  expired: { label: "Hết hạn giữ hoa", tone: "bg-stone-100 text-stone-600" },
  needs_refund: { label: "Chờ hoàn tiền", tone: "bg-red-100 text-red-800" },
};
