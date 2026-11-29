import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import { api } from "../api/client";
import { CheckIcon, ClockIcon, PinIcon } from "../components/icons";
import { OrderItems } from "../components/OrderItems";
import { BtnArrow, ErrorBox, Loading, btnCls } from "../components/ui";
import { friendlyError } from "../lib/errors";
import { timeRange } from "../lib/format";
import { tokenForCode } from "../lib/orders";
import { useTitle } from "../lib/title";

/** Cổng thanh toán redirect về đây kèm tham số đã ký. Trang chỉ HIỂN THỊ: trạng thái thật do
 * IPN (server-to-server) cập nhật — backend đọc từ DB, không tin tham số trên URL. */
export function PaymentResultPage() {
  useTitle("Kết quả thanh toán");
  const [params] = useSearchParams();
  const query = params.toString();
  const result = useQuery({
    queryKey: ["payment-return", query],
    queryFn: () => api.paymentReturn(query),
    // Cổng báo thành công nhưng IPN chưa tới -> hỏi lại vài lần
    refetchInterval: (q) =>
      q.state.data && q.state.data.gateway_success && q.state.data.order_status === "pending_payment"
        ? 2000
        : false,
  });

  const token = result.data ? tokenForCode(result.data.order_code) : undefined;
  const order = useQuery({
    queryKey: ["order", token],
    queryFn: () => api.track(token!),
    enabled: !!token,
  });

  if (result.isPending) return <Loading text="Đang xác nhận thanh toán…" />;
  if (result.error) return <ErrorBox message={friendlyError(result.error)} />;

  const r = result.data;
  const ok = r.order_status === "paid";

  return (
    <div className="mx-auto max-w-lg space-y-6 py-6 text-center sm:py-10">
      <div
        className={`mx-auto flex size-16 items-center justify-center rounded-2xl ${ok ? "bg-sage-100 text-sage-700" : r.gateway_success ? "bg-amber-100 text-amber-800" : "bg-red-100 text-red-700"}`}
      >
        {ok ? <CheckIcon className="size-8" /> : r.gateway_success ? <ClockIcon className="size-8" /> : <span className="text-2xl font-medium">!</span>}
      </div>
      <div className="space-y-3">
        <h1 className="display text-4xl text-ink sm:text-5xl">
          {ok ? "Cảm ơn bạn đã đặt hoa" : r.gateway_success ? "Đang xác nhận thanh toán" : "Chưa thanh toán được"}
        </h1>
        <p className="text-stone-600">{r.message}</p>
        {ok && <p className="text-muted">Thợ Maia sẽ bắt đầu bó hoa cho bạn trước giờ giao.</p>}
      </div>
      <p className="inline-flex items-center gap-2 rounded-md border border-line bg-white px-4 py-2 text-sm text-muted">
        Mã đơn <b className="font-medium tabular-nums text-ink">{r.order_code}</b>
      </p>
      <div>
        {token ? (
          <Link to={`/don/${token}`} className={btnCls("primary")}>
            {ok ? "Theo dõi đơn hàng" : "Xem đơn hoặc thanh toán lại"} <BtnArrow />
          </Link>
        ) : (
          <Link to="/mau-hoa" className={btnCls("secondary")}>
            Về danh sách mẫu hoa
          </Link>
        )}
      </div>

      {order.data && (
        <section className="panel space-y-4 p-6 text-left">
          <div className="space-y-2 text-sm">
            <p className="flex gap-3">
              <ClockIcon className="text-sage-700" />
              <span>
                <span className="block text-[13px] text-muted">Giao lúc</span>
                <b className="font-medium text-ink">{timeRange(order.data.delivery_starts_at, order.data.delivery_ends_at)}</b>
              </span>
            </p>
            <p className="flex gap-3">
              <PinIcon className="text-sage-700" />
              <span>
                <span className="block text-[13px] text-muted">Giao tới</span>
                {order.data.delivery_address}
              </span>
            </p>
          </div>
          <div className="border-t border-line pt-4">
            <OrderItems order={order.data} />
          </div>
        </section>
      )}
    </div>
  );
}
