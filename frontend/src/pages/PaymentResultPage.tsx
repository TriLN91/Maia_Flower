import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { ApiError, api } from "../api/client";
import type { PaymentReturn } from "../api/types";
import { CheckIcon, ClockIcon, PinIcon, ReceiptIcon } from "../components/icons";
import { OrderItems } from "../components/OrderItems";
import { BtnArrow, Empty, ErrorBox, Loading, btnCls } from "../components/ui";
import { friendlyError } from "../lib/errors";
import { timeRange } from "../lib/format";
import { tokenForCode } from "../lib/orders";
import { useTitle } from "../lib/title";

/** Chờ xác nhận (IPN) tối đa 40 giây khi cổng đã báo thành công. */
const WAIT_MS = 40_000;

type Tone = "ok" | "wait" | "bad" | "off";
type Outcome = { tone: Tone; title: string; text: string; retry: boolean };

/**
 * Kết luận dựa trên trạng thái ĐƠN mà backend đọc từ DB (do IPN cập nhật) — không dựa vào tham số
 * trên URL. Đơn đã qua bước thanh toán (đang bó, đang giao, đã giao) vẫn là thanh toán thành công.
 */
function outcomeOf(r: PaymentReturn, gaveUp: boolean): Outcome {
  switch (r.order_status) {
    case "paid":
    case "preparing":
    case "delivering":
    case "completed":
      return { tone: "ok", title: "Cảm ơn bạn đã đặt hoa", text: "Shop đã nhận tiền và đơn của bạn. Thợ Maia sẽ bó hoa trước giờ giao.", retry: false };
    case "needs_refund":
      return { tone: "bad", title: "Shop sẽ hoàn tiền cho bạn", text: "Tiền đã về nhưng shop không thể giao đơn này (thường do thanh toán về sau khi hết giờ giữ hoa). Shop sẽ liên hệ hoàn tiền.", retry: false };
    case "expired":
      return { tone: "off", title: "Đã hết thời gian giữ hoa", text: "Đơn chưa được thanh toán trong thời gian giữ hoa nên đã hủy. Bạn chưa bị trừ tiền; đặt lại đơn mới nhé.", retry: false };
    case "cancelled":
      return { tone: "off", title: "Đơn đã hủy", text: "Đơn này đã bị hủy. Bạn có thể đặt một đơn mới.", retry: false };
    case "pending_payment":
      if (r.gateway_success)
        return gaveUp
          ? { tone: "wait", title: "Shop chưa nhận được xác nhận", text: "Cổng báo đã thanh toán nhưng shop chưa nhận được xác nhận. Đừng thanh toán lại; mở đơn để xem trạng thái mới nhất.", retry: false }
          : { tone: "wait", title: "Đang xác nhận thanh toán", text: "Cổng đã báo thành công, shop đang chờ xác nhận. Trang tự cập nhật sau vài giây.", retry: false };
      return r.payment_status === "cancelled"
        ? { tone: "bad", title: "Bạn đã hủy thanh toán", text: "Shop vẫn giữ hoa và khung giờ cho bạn tới khi hết hạn. Bạn có thể thanh toán lại ngay.", retry: true }
        : { tone: "bad", title: "Chưa thanh toán được", text: "Giao dịch không thành công và bạn chưa bị trừ tiền. Shop vẫn giữ hoa tới khi hết hạn, bạn có thể thử lại.", retry: true };
  }
}

const ICON: Record<Tone, { cls: string; icon: ReactNode }> = {
  ok: { cls: "bg-sage-100 text-sage-700", icon: <CheckIcon className="size-8" /> },
  wait: { cls: "bg-amber-100 text-amber-800", icon: <ClockIcon className="size-8" /> },
  bad: { cls: "bg-red-100 text-red-700", icon: <span className="text-2xl font-medium" aria-hidden>!</span> },
  off: { cls: "bg-stone-100 text-stone-600", icon: <ReceiptIcon className="size-7" /> },
};

/** Cổng thanh toán redirect về đây kèm tham số đã ký. Trang chỉ HIỂN THỊ: trạng thái thật do
 * IPN (server-to-server) cập nhật — backend đọc từ DB, không tin tham số trên URL. */
export function PaymentResultPage() {
  useTitle("Kết quả thanh toán");
  const [params] = useSearchParams();
  const query = params.toString();
  // Cổng báo thành công nhưng IPN chưa tới -> hỏi lại mỗi 2 giây, tối đa WAIT_MS rồi dừng và báo cho khách
  const [gaveUp, setGaveUp] = useState(false);
  const result = useQuery({
    queryKey: ["payment-return", query],
    queryFn: () => api.paymentReturn(query),
    enabled: query.length > 0,
    retry: (n, e) => !(e instanceof ApiError) && n < 2,
    refetchInterval: (q) =>
      !gaveUp && q.state.data?.gateway_success && q.state.data.order_status === "pending_payment" ? 2000 : false,
  });
  const waiting = !!result.data?.gateway_success && result.data.order_status === "pending_payment";
  useEffect(() => {
    if (!waiting) return;
    const id = window.setTimeout(() => setGaveUp(true), WAIT_MS);
    return () => window.clearTimeout(id);
  }, [waiting]);

  const token = result.data ? tokenForCode(result.data.order_code) : undefined;
  const order = useQuery({
    queryKey: ["order", token],
    queryFn: () => api.track(token!),
    enabled: !!token,
  });

  if (!query)
    return (
      <Empty icon={<ReceiptIcon />} title="Không có giao dịch nào để xem">
        <p>Trang này chỉ mở sau khi bạn thanh toán. Đơn đã đặt nằm ở mục Đơn của tôi.</p>
        <Link to="/don-cua-toi" className={btnCls("primary", "mt-6")}>
          Xem đơn của tôi <BtnArrow />
        </Link>
      </Empty>
    );
  if (result.isPending) return <Loading text="Đang xác nhận thanh toán với shop…" />;
  if (result.error)
    return (
      <div className="mx-auto max-w-lg space-y-4 py-10">
        <ErrorBox message={friendlyError(result.error)} onRetry={result.error instanceof ApiError ? undefined : () => result.refetch()} />
        <Link to="/don-cua-toi" className={btnCls("secondary", "w-full")}>
          Xem đơn của tôi
        </Link>
      </div>
    );

  const r = result.data;
  const out = outcomeOf(r, gaveUp);
  const icon = ICON[out.tone];
  const trackTo = token ? `/don/${token}` : null;

  return (
    <div className="mx-auto max-w-lg space-y-6 py-6 text-center sm:py-10">
      <div className={`mx-auto flex size-16 items-center justify-center rounded-2xl ${icon.cls}`}>{icon.icon}</div>
      <div className="space-y-3" role="status" aria-live="polite">
        <h1 className="display text-4xl text-ink sm:text-5xl">{out.title}</h1>
        <p className="text-stone-600">{out.text}</p>
      </div>
      <p className="inline-flex items-center gap-2 rounded-md border border-line bg-white px-4 py-2 text-sm text-muted">
        Mã đơn <b className="font-medium tabular-nums text-ink">{r.order_code}</b>
      </p>
      <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
        {trackTo ? (
          <Link to={trackTo} className={btnCls("primary")}>
            {out.retry ? "Thanh toán lại" : out.tone === "ok" ? "Theo dõi đơn hàng" : "Xem đơn hàng"} <BtnArrow />
          </Link>
        ) : (
          // Đơn đặt trên máy khác: không có link theo dõi ở đây
          <Link to="/don-cua-toi" className={btnCls("primary")}>
            Xem đơn của tôi <BtnArrow />
          </Link>
        )}
        {(out.tone === "off" || out.tone === "ok") && (
          <Link to="/mau-hoa" className={btnCls("secondary")}>
            {out.tone === "off" ? "Đặt đơn mới" : "Tiếp tục mua hoa"}
          </Link>
        )}
      </div>
      {!trackTo && (
        <p className="text-sm text-muted">Đơn này được đặt trên trình duyệt khác. Mở đường link theo dõi trong đơn để xem chi tiết.</p>
      )}

      {order.data && (
        <section className="panel space-y-4 p-6 text-left" aria-label="Tóm tắt đơn">
          <div className="space-y-3 text-sm">
            <p className="flex gap-3">
              <ClockIcon className="shrink-0 text-sage-700" />
              <span>
                <span className="block text-[13px] text-muted">Giao lúc</span>
                <b className="font-medium text-ink">{timeRange(order.data.delivery_starts_at, order.data.delivery_ends_at)}</b>
              </span>
            </p>
            <p className="flex gap-3">
              <PinIcon className="shrink-0 text-sage-700" />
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
