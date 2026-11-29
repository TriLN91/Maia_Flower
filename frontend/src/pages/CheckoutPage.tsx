import { useMutation, useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError, api } from "../api/client";
import { AddressMap, type LatLng } from "../components/AddressMap";
import { BouquetArt } from "../components/BouquetArt";
import { BagIcon, GiftIcon, ShieldIcon } from "../components/icons";
import { BottomBar, BtnArrow, Button, Empty, ErrorBox, Loading, SumRow, btnCls } from "../components/ui";
import { cart, useCart } from "../lib/cart";
import { friendlyError } from "../lib/errors";
import { useTitle } from "../lib/title";
import { dayLabel, money, vnDate } from "../lib/format";
import { saveOrder } from "../lib/orders";

const PHONE_RE = /^(0|\+?84)[35789]\d{8}$/;
const normalizePhone = (s: string) => s.replace(/[\s.\-()]/g, "");

function Step({ n, title, children }: { n: number; title: string; children: ReactNode }) {
  return (
    <section className="panel space-y-5 p-5 sm:p-6">
      <h2 className="flex items-baseline gap-3 text-ink">
        <span className="text-sm tabular-nums text-brand-700">{String(n).padStart(2, "0")}</span>
        <span className="display text-2xl">{title}</span>
      </h2>
      {children}
    </section>
  );
}

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-stone-700">{label}</span>
      {children}
      {error && (
        <span className="block text-[13px] text-red-700" role="alert">
          {error}
        </span>
      )}
    </label>
  );
}

const inputCls = "field";

export function CheckoutPage() {
  useTitle("Đặt hàng");
  const lines = useCart();
  const navigate = useNavigate();
  const shop = useQuery({ queryKey: ["shop-info"], queryFn: api.shopInfo, staleTime: 300_000 });
  const catalog = useQuery({ queryKey: ["templates", "name"], queryFn: () => api.templates("name") });
  const byId = new Map((catalog.data?.items ?? []).map((x) => [x.id, x]));

  const [pos, setPos] = useState<LatLng | null>(null);
  const [address, setAddress] = useState("");
  const [date, setDate] = useState(vnDate(0));
  const [slotId, setSlotId] = useState<number | null>(null);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [gift, setGift] = useState(false);
  const [recipientName, setRecipientName] = useState("");
  const [recipientPhone, setRecipientPhone] = useState("");
  const [cardMessage, setCardMessage] = useState("");
  const [note, setNote] = useState("");
  const [touched, setTouched] = useState(false);

  // Báo giá ship: đo quãng đường ở server, nhận token đã ký (dùng khi đặt hàng)
  const delivery = useQuery({
    queryKey: ["delivery-quote", pos?.lat, pos?.lng, date, lines],
    queryFn: () => api.deliveryQuote(pos!.lat, pos!.lng, lines, date),
    enabled: !!pos && lines.length > 0,
    retry: false,
    refetchInterval: 10 * 60_000, // token sống 15 phút -> làm mới trước khi hết hạn
  });
  const token = delivery.data?.quote_token;

  const slots = useQuery({ queryKey: ["slots", date], queryFn: () => api.slots(date) });
  useEffect(() => {
    setSlotId(null);
  }, [date]);

  const totals = useQuery({
    queryKey: ["checkout-quote", lines, token, date],
    queryFn: () => api.quoteCart(lines, token, date),
    enabled: lines.length > 0,
  });

  const days = useMemo(
    () =>
      Array.from({ length: (shop.data?.booking_window_days ?? 7) + 1 }, (_, i) => ({
        iso: vnDate(i),
        label: dayLabel(vnDate(i), i),
      })),
    [shop.data],
  );

  const errors = {
    pos: !pos ? "Bạn ghim vị trí nhận hoa trên bản đồ nhé." : null,
    address: address.trim().length < 5 ? "Nhập số nhà, tên đường, phường…" : null,
    slot: !slotId ? "Chọn một khung giờ giao." : null,
    name: name.trim() ? null : "Nhập tên người đặt.",
    phone: PHONE_RE.test(normalizePhone(phone)) ? null : "Số điện thoại di động chưa đúng.",
    recipientPhone:
      gift && recipientPhone && !PHONE_RE.test(normalizePhone(recipientPhone))
        ? "Số điện thoại người nhận chưa đúng."
        : null,
  };
  const valid = Object.values(errors).every((e) => !e) && !!token && !delivery.isFetching;

  const body = useMemo(
    () => ({
      items: lines,
      customer_name: name.trim(),
      customer_phone: normalizePhone(phone),
      recipient_name: gift && recipientName.trim() ? recipientName.trim() : null,
      recipient_phone: gift && recipientPhone ? normalizePhone(recipientPhone) : null,
      delivery_address: address.trim(),
      delivery_date: date,
      slot_id: slotId,
      card_message: cardMessage.trim() || null,
      note: note.trim() || null,
    }),
    [lines, name, phone, gift, recipientName, recipientPhone, address, date, slotId, cardMessage, note],
  );

  // Idempotency-Key: giữ nguyên khi bấm lại cùng nội dung (mạng chập chờn, bấm 2 lần) ->
  // server trả lại đúng đơn cũ; đổi nội dung đơn thì tạo khóa mới.
  const keyRef = useRef<{ body: string; key: string } | null>(null);
  const idempotencyKey = () => {
    const b = JSON.stringify(body);
    if (keyRef.current?.body !== b) keyRef.current = { body: b, key: crypto.randomUUID() };
    return keyRef.current.key;
  };

  const placeOrder = useMutation({
    mutationFn: async () => {
      const order = await api.createOrder(
        { ...body, delivery_quote_token: token },
        idempotencyKey(),
      );
      saveOrder({ code: order.code, token: order.tracking_token!, createdAt: order.created_at });
      cart.clear();
      try {
        const pay = await api.startPayment(order.tracking_token!);
        window.location.assign(pay.payment_url);
      } catch {
        navigate(`/don/${order.tracking_token}`);
      }
    },
    onError: (err) => {
      if (err instanceof ApiError && err.code.includes("DELIVERY_QUOTE")) delivery.refetch();
      if (err instanceof ApiError && err.code.startsWith("SLOT_")) slots.refetch();
    },
  });

  if (lines.length === 0 && !placeOrder.isPending)
    return (
      <Empty icon={<BagIcon />} title="Giỏ hàng đang trống">
        <Link to="/mau-hoa" className={btnCls("primary", "mt-2")}>
          Chọn một bó hoa <BtnArrow />
        </Link>
      </Empty>
    );
  if (shop.isPending) return <Loading />;
  if (shop.error) return <ErrorBox message={friendlyError(shop.error)} onRetry={() => shop.refetch()} />;

  const show = (e: string | null) => (touched ? e : null);
  const t = totals.data;

  return (
    <form
      className="mx-auto max-w-2xl space-y-6 lg:max-w-6xl"
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (valid) placeOrder.mutate();
      }}
    >
      <div className="space-y-3 pb-2">
        <ol className="flex flex-wrap items-center gap-2 text-[13px] text-stone-400" aria-label="Tiến trình">
          <li>
            <Link to="/gio-hang" className="underline-offset-4 transition hover:text-ink hover:underline">1. Giỏ hàng</Link>
          </li>
          <li aria-hidden>/</li>
          <li className="font-medium text-ink" aria-current="step">2. Giao hàng</li>
          <li aria-hidden>/</li>
          <li>3. Thanh toán</li>
        </ol>
        <h1 className="display text-4xl text-ink sm:text-5xl">Đặt hàng</h1>
      </div>

      <div className="space-y-4 lg:grid lg:grid-cols-[minmax(0,1fr)_400px] lg:items-start lg:gap-10 lg:space-y-0">
      <div className="space-y-4">
      <Step n={1} title="Giao tới đâu?">
        <AddressMap
          shop={shop.data}
          value={pos}
          onChange={setPos}
          onAddressFound={(a) => setAddress(a)}
        />
        {show(errors.pos) && <p className="text-[13px] text-red-700" role="alert">{errors.pos}</p>}
        {delivery.isFetching && <p className="text-sm text-muted">Đang tính phí ship…</p>}
        {delivery.error && <ErrorBox message={friendlyError(delivery.error)} />}
        {delivery.data && !delivery.isFetching && (
          <p className="rounded-md border border-sage-100 bg-sage-50 px-3.5 py-2.5 text-sm text-sage-800">
            Cách shop ~{delivery.data.distance_km} km
            {delivery.data.provider === "haversine" && " (ước tính)"} · Phí ship{" "}
            <b className="font-medium">{delivery.data.free_shipping ? "Miễn phí" : money(delivery.data.fee)}</b>
            {delivery.data.holiday_surcharge > 0 && " (đã gồm phụ phí ngày lễ)"}
          </p>
        )}
        <Field label="Địa chỉ chi tiết" error={show(errors.address)}>
          <input
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Số nhà, tên đường, phường, quận"
            className={inputCls}
            autoComplete="street-address"
          />
        </Field>
      </Step>

      <Step n={2} title="Giao lúc nào?">
        <div className="no-scrollbar -mx-5 flex gap-2 overflow-x-auto px-5 pb-1 sm:-mx-6 sm:px-6" role="radiogroup" aria-label="Ngày giao">
          {days.map((d) => (
            <button
              type="button"
              key={d.iso}
              role="radio"
              aria-checked={date === d.iso}
              onClick={() => setDate(d.iso)}
              className={`min-h-11 shrink-0 rounded-full border px-4 text-sm transition active:scale-[.97] ${date === d.iso ? "border-ink bg-ink text-cream" : "border-stone-300 bg-white text-stone-700 hover:border-stone-400"}`}
            >
              {d.label}
            </button>
          ))}
        </div>
        {slots.isPending && <Loading text="Đang xem khung giờ…" />}
        {slots.data && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Khung giờ">
            {slots.data.map((s) => (
              <button
                type="button"
                key={s.slot_id}
                role="radio"
                aria-checked={slotId === s.slot_id}
                disabled={!s.bookable}
                onClick={() => setSlotId(s.slot_id)}
                className={`min-h-16 rounded-xl border px-4 py-2.5 text-left transition active:scale-[.98] disabled:cursor-not-allowed disabled:border-dashed disabled:bg-stone-50 disabled:text-stone-400 ${slotId === s.slot_id ? "border-brand-700 bg-brand-700 text-white" : "border-stone-300 bg-white hover:border-brand-400"}`}
              >
                <span className="block font-medium tabular-nums">
                  {s.start_time.slice(0, 5)}–{s.end_time.slice(0, 5)}
                </span>
                <span className="block text-xs opacity-80">
                  {s.bookable
                    ? s.remaining <= 2
                      ? `Còn ${s.remaining} chỗ`
                      : "Còn chỗ"
                    : { FULL: "Kín chỗ", CLOSED: "Nghỉ", TOO_LATE: "Không kịp", OUT_OF_WINDOW: "—" }[
                        s.reason ?? "FULL"
                      ]}
                </span>
              </button>
            ))}
          </div>
        )}
        {show(errors.slot) && <p className="text-[13px] text-red-700" role="alert">{errors.slot}</p>}
      </Step>

      <Step n={3} title="Thông tin người đặt">
        <Field label="Họ tên" error={show(errors.name)}>
          <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} autoComplete="name" />
        </Field>
        <Field label="Số điện thoại" error={show(errors.phone)}>
          <input
            value={phone}
            onChange={(e) => setPhone(e.target.value)}
            className={inputCls}
            inputMode="tel"
            autoComplete="tel"
            placeholder="09xx xxx xxx"
          />
        </Field>
        <label
          className={`flex cursor-pointer items-center gap-3 rounded-xl border p-4 transition ${gift ? "border-brand-300 bg-brand-50" : "border-stone-300 hover:border-stone-400"}`}
        >
          <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-paper text-brand-700">
            <GiftIcon />
          </span>
          <span className="flex-1">
            <span className="block font-medium text-ink">Gửi tặng người khác</span>
            <span className="block text-[13px] text-muted">Thêm người nhận và lời nhắn viết tay trên thiệp</span>
          </span>
          <input type="checkbox" checked={gift} onChange={(e) => setGift(e.target.checked)} className="size-5 accent-brand-700" />
        </label>
        {gift && (
          <div className="space-y-4 border-l-2 border-brand-200 pl-4">
            <Field label="Tên người nhận">
              <input value={recipientName} onChange={(e) => setRecipientName(e.target.value)} className={inputCls} />
            </Field>
            <Field label="SĐT người nhận (để shipper gọi)" error={show(errors.recipientPhone)}>
              <input value={recipientPhone} onChange={(e) => setRecipientPhone(e.target.value)} className={inputCls} inputMode="tel" />
            </Field>
            <Field label={`Lời nhắn trên thiệp (${cardMessage.length}/300)`}>
              <textarea
                value={cardMessage}
                onChange={(e) => setCardMessage(e.target.value.slice(0, 300))}
                rows={3}
                className={`${inputCls} py-2.5`}
              />
            </Field>
          </div>
        )}
        <Field label="Ghi chú cho shop (không bắt buộc)">
          <input value={note} onChange={(e) => setNote(e.target.value.slice(0, 500))} className={inputCls} />
        </Field>
      </Step>

      </div>

      <aside className="space-y-4 lg:sticky lg:top-28">
        <section className="panel space-y-5 p-6 text-sm">
          <h2 className="display text-2xl text-ink">Đơn hàng của bạn</h2>
          {!t && <Loading text="Đang tính giá…" />}
          {t && (
            <>
              <ul className="space-y-3">
                {t.lines.map((l) => {
                  const tpl = byId.get(l.template_id);
                  return (
                    <li key={l.template_id} className="flex items-center gap-3">
                      <span className="relative w-14 shrink-0">
                        <span className="block overflow-hidden rounded-lg bg-paper">
                          {tpl ? <BouquetArt template={tpl} /> : <span className="block aspect-[4/5]" />}
                        </span>
                        <span className="absolute -right-1.5 -top-1.5 min-w-5 rounded-full bg-ink px-1 text-center text-[11px] font-semibold leading-5 text-cream ring-2 ring-white">
                          {l.quantity}
                        </span>
                      </span>
                      <span className="min-w-0 flex-1 font-medium text-ink">{l.name}</span>
                      <span className="tabular-nums">{money(l.line_total)}</span>
                    </li>
                  );
                })}
              </ul>
              <dl className="space-y-2.5 border-t border-line pt-4 text-[15px]">
                {t.discount_total > 0 && (
                  <SumRow label="Đã gồm ưu đãi hoa tươi" tone="brand">
                    −{money(t.discount_total)}
                  </SumRow>
                )}
                <SumRow label="Phí giao hàng">
                  {t.delivery_fee == null ? (
                    <span className="text-muted">Ghim địa chỉ để tính</span>
                  ) : t.delivery_fee === 0 ? (
                    "Miễn phí"
                  ) : (
                    money(t.delivery_fee)
                  )}
                </SumRow>
                <SumRow label="Tổng thanh toán" strong>
                  {t.delivery_fee != null ? money(t.total) : "—"}
                </SumRow>
              </dl>
            </>
          )}
          <Button type="submit" className="hidden w-full lg:flex" loading={placeOrder.isPending} disabled={touched && !valid}>
            Đặt & thanh toán <BtnArrow />
          </Button>
        </section>

        {placeOrder.error && <ErrorBox message={friendlyError(placeOrder.error)} />}
        <p className="flex items-start justify-center gap-2 text-center text-[13px] text-muted">
          <ShieldIcon className="size-4 text-sage-700" />
          Sau khi đặt, shop giữ hoa và khung giờ cho bạn trong {shop.data.hold_minutes} phút để thanh toán.
        </p>
      </aside>
      </div>

      <BottomBar desktopHidden>
        <div className="flex-1">
          <p className="text-xs text-muted">Tổng thanh toán</p>
          <p className="text-lg font-medium tabular-nums">
            {t && t.delivery_fee != null ? money(t.total) : "—"}
          </p>
        </div>
        <Button type="submit" className="flex-1" loading={placeOrder.isPending} disabled={touched && !valid}>
          Đặt & thanh toán
        </Button>
      </BottomBar>
    </form>
  );
}
