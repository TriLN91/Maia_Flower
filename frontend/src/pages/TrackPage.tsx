import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { ApiError, api } from "../api/client";
import type { OrderStatus } from "../api/types";
import { CheckIcon, ClockIcon, GiftIcon, PinIcon, ReceiptIcon, UserIcon } from "../components/icons";
import { OrderItems } from "../components/OrderItems";
import { BtnArrow, Button, Empty, ErrorBox, Loading, btnCls } from "../components/ui";
import { friendlyError } from "../lib/errors";
import { useTitle } from "../lib/title";
import { STATUS, dateTime, money, timeRange } from "../lib/format";

const MESSAGE: Partial<Record<OrderStatus, string>> = {
  paid: "Shop đã nhận đơn. Thợ sẽ bắt đầu bó hoa trước giờ giao.",
  preparing: "Thợ đang chọn những cành tươi nhất và bó hoa cho bạn.",
  delivering: "Bó hoa đang trên đường tới nơi nhận.",
  completed: "Hoa đã được giao. Cảm ơn bạn đã chọn Maia!",
};

function CopyLink() {
  const [copied, setCopied] = useState(false);
  return (
    <button
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(window.location.href);
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2000);
        } catch {
          /* trình duyệt chặn clipboard: bỏ qua */
        }
      }}
      className="inline-flex min-h-10 items-center gap-1.5 rounded-md border border-stone-300 bg-white px-4 text-sm text-stone-700 transition hover:border-stone-400 hover:text-ink active:scale-[.98]"
    >
      {copied ? <CheckIcon className="size-4 text-sage-700" /> : null}
      {copied ? "Đã sao chép link" : "Sao chép link theo dõi"}
    </button>
  );
}

const FLOW: OrderStatus[] = ["paid", "preparing", "delivering", "completed"];
const FINAL: OrderStatus[] = ["completed", "cancelled", "expired", "needs_refund"];

function Countdown({ until, onDone }: { until: string; onDone: () => void }) {
  const [left, setLeft] = useState(() => new Date(until).getTime() - Date.now());
  useEffect(() => {
    const id = window.setInterval(() => {
      const ms = new Date(until).getTime() - Date.now();
      setLeft(ms);
      if (ms <= 0) {
        window.clearInterval(id);
        onDone();
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [until, onDone]);
  const s = Math.max(0, Math.floor(left / 1000));
  return (
    <span className="display block text-6xl tabular-nums text-ink">
      {String(Math.floor(s / 60)).padStart(2, "0")}:{String(s % 60).padStart(2, "0")}
    </span>
  );
}

export function TrackPage() {
  const { token = "" } = useParams();
  const order = useQuery({
    queryKey: ["order", token],
    queryFn: () => api.track(token),
    // Đơn chưa xong thì tự làm mới để thấy trạng thái thợ cập nhật
    refetchInterval: (q) => (q.state.data && FINAL.includes(q.state.data.status) ? false : 10_000),
  });
  useTitle(order.data ? `Đơn ${order.data.code}` : "Theo dõi đơn");
  const pay = useMutation({
    mutationFn: () => api.startPayment(token),
    onSuccess: (p) => window.location.assign(p.payment_url),
  });

  if (order.isPending) return <Loading />;
  if (order.error)
    return order.error instanceof ApiError && order.error.status === 404 ? (
      <Empty icon={<ReceiptIcon />} title="Không tìm thấy đơn">
        <p>Link theo dõi không đúng hoặc đã bị cắt mất ký tự. Bạn mở lại đúng đường link shop gửi khi đặt hàng nhé.</p>
        <Link to="/don-cua-toi" className={btnCls("primary", "mt-6")}>
          Xem đơn của tôi <BtnArrow />
        </Link>
      </Empty>
    ) : (
      <div className="mx-auto max-w-xl py-10">
        <ErrorBox message={friendlyError(order.error)} onRetry={() => order.refetch()} />
      </div>
    );

  const o = order.data;
  const status = STATUS[o.status];
  const reached = new Set(o.timeline.map((t) => t.to_status));
  const at = (s: OrderStatus) => o.timeline.find((t) => t.to_status === s)?.created_at;
  const current = FLOW.reduce((acc, s, i) => (reached.has(s) ? i : acc), -1);

  const info = (icon: ReactNode, label: string, children: ReactNode) => (
    <div className="flex gap-3 py-4">
      <span className="mt-0.5 text-sage-700">{icon}</span>
      <div className="min-w-0">
        <p className="text-[13px] text-muted">{label}</p>
        <div className="text-ink">{children}</div>
      </div>
    </div>
  );

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <header className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="space-y-2">
            <p className="eyebrow">Đơn hàng · đặt lúc {dateTime(o.created_at)}</p>
            <h1 className="display text-4xl tabular-nums text-ink sm:text-5xl">{o.code}</h1>
          </div>
          <span className={`rounded-md px-3 py-1.5 text-sm font-medium ${status.tone}`}>{status.label}</span>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          {MESSAGE[o.status] ? <p className="text-stone-600">{MESSAGE[o.status]}</p> : <span />}
          <CopyLink />
        </div>
      </header>

      {o.status === "pending_payment" && o.hold_expires_at && (
        <section className="space-y-4 rounded-3xl bg-paper p-6 text-center sm:p-8">
          <p className="flex items-center justify-center gap-2 text-sm text-stone-600">
            <ClockIcon className="text-brand-700" /> Shop đang giữ hoa và khung giờ cho bạn trong
          </p>
          <Countdown until={o.hold_expires_at} onDone={() => order.refetch()} />
          <Button className="w-full" loading={pay.isPending} onClick={() => pay.mutate()}>
            Thanh toán {money(o.total)} <BtnArrow />
          </Button>
          {pay.error && <ErrorBox message={friendlyError(pay.error)} />}
        </section>
      )}
      {(o.status === "expired" || o.status === "cancelled") && (
        <section className="space-y-4 rounded-3xl bg-paper p-6 sm:p-8">
          <p className="text-stone-700">
            {o.status === "expired"
              ? "Đơn đã hết thời gian giữ hoa mà chưa thanh toán nên shop đã nhả hoa và khung giờ. Bạn chưa bị trừ tiền."
              : "Đơn này đã bị hủy. Nếu bạn đã thanh toán, shop đã hoặc sẽ liên hệ hoàn tiền."}
          </p>
          <Link to="/mau-hoa" className={btnCls("primary", "w-full sm:w-auto")}>
            Đặt đơn mới <BtnArrow />
          </Link>
        </section>
      )}
      {o.status === "needs_refund" && (
        <ErrorBox message="Shop rất tiếc không thể giao đơn này. Shop sẽ liên hệ hoàn tiền cho bạn." />
      )}

      {current >= 0 && (
        <section aria-label="Tiến trình đơn" className="panel p-5 sm:p-6">
          <ol className="grid grid-cols-4 gap-1">
            {FLOW.map((s, i) => {
              const done = i <= current;
              return (
                <li key={s} className="relative flex flex-col items-center gap-2 text-center" aria-current={i === current ? "step" : undefined}>
                  {i > 0 && (
                    <span
                      className={`absolute right-1/2 top-4 h-px w-full -translate-y-1/2 ${i <= current ? "bg-sage-500" : "bg-stone-200"}`}
                      aria-hidden
                    />
                  )}
                  <span
                    className={`relative flex size-8 items-center justify-center rounded-full text-sm tabular-nums ${done ? "bg-sage-700 text-white" : "border border-stone-300 bg-white text-stone-400"} ${i === current && s !== "completed" ? "ring-4 ring-sage-100" : ""}`}
                  >
                    {done ? <CheckIcon className="size-4" /> : i + 1}
                  </span>
                  <span className={`text-[13px] leading-tight ${done ? "font-medium text-ink" : "text-stone-400"}`}>
                    {STATUS[s].label}
                  </span>
                  {at(s) && <span className="text-[11px] tabular-nums text-muted">{dateTime(at(s)!)}</span>}
                </li>
              );
            })}
          </ol>
        </section>
      )}

      <section className="divide-y divide-line border-y border-line">
        {info(<ClockIcon />, "Giao lúc", <b className="font-medium">{timeRange(o.delivery_starts_at, o.delivery_ends_at)}</b>)}
        {info(<PinIcon />, "Giao tới", o.delivery_address)}
        {info(
          <UserIcon />,
          o.recipient_name ? "Người đặt · người nhận" : "Người đặt",
          <>
            {o.customer_name} · {o.customer_phone_masked}
            {o.recipient_name && <span className="block">Gửi tới {o.recipient_name}</span>}
          </>,
        )}
        {o.card_message &&
          info(<GiftIcon />, "Lời nhắn trên thiệp", <p className="text-lg italic leading-relaxed text-brand-900">“{o.card_message}”</p>)}
      </section>

      <section className="space-y-4">
        <h2 className="display text-2xl text-ink">Bó hoa trong đơn</h2>
        <OrderItems order={o} />
      </section>

      {o.status !== "expired" && o.status !== "cancelled" && (
        <Link to="/mau-hoa" className={btnCls("secondary", "w-full")}>
          Tiếp tục mua hoa
        </Link>
      )}
    </div>
  );
}
