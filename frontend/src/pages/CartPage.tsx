import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "react-router";
import { api } from "../api/client";
import type { Template } from "../api/types";
import { BouquetArt } from "../components/BouquetArt";
import { BagIcon, ShieldIcon, TrashIcon, TruckIcon } from "../components/icons";
import { BottomBar, BtnArrow, Button, Empty, ErrorBox, Loading, PageHeader, Stepper, SumRow, btnCls } from "../components/ui";
import { cart, useCart } from "../lib/cart";
import { friendlyError } from "../lib/errors";
import { useTitle } from "../lib/title";
import { money } from "../lib/format";

/** Thanh tiến độ "còn X nữa để được miễn phí ship" — một mẫu tăng giá trị đơn rất phổ biến. */
function FreeShipProgress({ subtotal }: { subtotal: number }) {
  const shop = useQuery({ queryKey: ["shop-info"], queryFn: api.shopInfo, staleTime: 300_000 });
  const min = shop.data?.free_ship_min_subtotal;
  if (!min) return null;
  const left = Math.max(0, min - subtotal);
  const pct = Math.min(100, (subtotal / min) * 100);
  return (
    <div className="rounded-2xl border border-sage-100 bg-sage-50 p-4 text-sm text-sage-800">
      <p className="flex items-center gap-2">
        <TruckIcon className="text-sage-700" />
        {left > 0 ? (
          <span>
            Mua thêm <b className="font-medium">{money(left)}</b> để được miễn phí giao hàng (trong {shop.data!.free_ship_max_km} km)
          </span>
        ) : (
          <span>
            <b className="font-medium">Đơn của bạn được miễn phí giao hàng</b> (trong {shop.data!.free_ship_max_km} km)
          </span>
        )}
      </p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-white" aria-hidden>
        <div className="h-full rounded-full bg-sage-500 transition-all" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

export function CartPage() {
  useTitle("Giỏ hàng");
  const lines = useCart();
  const navigate = useNavigate();
  const quote = useQuery({
    queryKey: ["cart-quote", lines],
    queryFn: () => api.quoteCart(lines),
    enabled: lines.length > 0,
    placeholderData: keepPreviousData,
  });
  const catalog = useQuery({ queryKey: ["templates", "name"], queryFn: () => api.templates("name") });
  const byId = new Map<number, Template>((catalog.data?.items ?? []).map((t) => [t.id, t]));

  if (lines.length === 0)
    return (
      <Empty icon={<BagIcon />} title="Giỏ hàng đang trống">
        <p>Chọn một mẫu bó, thợ Maia bó và giao theo khung giờ bạn chọn.</p>
        <Link to="/mau-hoa" className={btnCls("primary", "mt-6")}>
          Xem các mẫu hoa <BtnArrow />
        </Link>
      </Empty>
    );

  const q = quote.data;
  const checkout = (
    <Button
      className="flex-1 lg:w-full"
      disabled={!q?.all_available || quote.isFetching}
      onClick={() => navigate("/dat-hang")}
    >
      <span className="whitespace-nowrap">
        <span className="sm:hidden">Đặt hàng</span>
        <span className="hidden sm:inline">Tiến hành đặt hàng</span>
      </span>
      <BtnArrow />
    </Button>
  );

  return (
    <div className="space-y-8">
      <PageHeader title="Giỏ hàng">
        <p>{lines.reduce((n, l) => n + l.quantity, 0)} bó hoa · phí giao tính ở bước sau theo nơi nhận</p>
      </PageHeader>
      {quote.isPending && <Loading text="Đang tính giá…" />}
      {quote.error && <ErrorBox message={friendlyError(quote.error)} onRetry={() => quote.refetch()} />}

      {q && (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_380px] lg:items-start lg:gap-12">
          <ul className="divide-y divide-line border-y border-line">
            {q.lines.map((l) => {
              const t = byId.get(l.template_id);
              return (
                <li key={l.template_id} className="flex gap-4 py-5 sm:gap-6">
                  <Link to={t ? `/mau/${t.slug}` : "#"} className="w-24 shrink-0 overflow-hidden rounded-2xl bg-paper transition hover:opacity-90 sm:w-32">
                    {t ? <BouquetArt template={t} /> : <div className="aspect-[4/5]" />}
                  </Link>
                  <div className="flex min-w-0 flex-1 flex-col">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-lg font-medium leading-snug tracking-tight text-ink">{l.name}</p>
                        <p className="mt-0.5 text-sm text-muted">
                          {money(l.unit_price)} / bó
                          {l.discount_pct > 0 && (
                            <span className="ml-2 rounded-md bg-brand-50 px-1.5 py-0.5 text-xs font-medium text-brand-700">
                              −{l.discount_pct}%
                            </span>
                          )}
                        </p>
                      </div>
                      <button
                        className="-mr-2 -mt-2 flex size-11 shrink-0 items-center justify-center rounded-md text-stone-400 transition hover:bg-red-50 hover:text-red-700"
                        onClick={() => cart.set(l.template_id, 0)}
                        aria-label={`Xóa ${l.name} khỏi giỏ`}
                      >
                        <TrashIcon className="size-[18px]" />
                      </button>
                    </div>
                    {!l.available && (
                      <p className="mt-2 rounded-md bg-amber-50 px-3 py-2 text-[13px] text-amber-900">
                        Hiện không đủ hoa tươi cho số lượng này, bạn thử giảm số bó nhé.
                      </p>
                    )}
                    <div className="mt-auto flex items-center justify-between gap-2 pt-3">
                      <Stepper value={l.quantity} onChange={(v) => cart.set(l.template_id, v)} label={`Số lượng ${l.name}`} />
                      <p className="font-medium tabular-nums text-ink">{money(l.line_total)}</p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <aside className="space-y-4 lg:sticky lg:top-28">
            <FreeShipProgress subtotal={q.total} />
            <div className="panel space-y-5 p-6">
              <h2 className="display text-2xl text-ink">Tóm tắt đơn</h2>
              <dl className="space-y-2.5 text-[15px]">
                <SumRow label="Tạm tính">{money(q.subtotal)}</SumRow>
                {q.discount_total > 0 && (
                  <SumRow label="Ưu đãi hoa tươi" tone="brand">
                    −{money(q.discount_total)}
                  </SumRow>
                )}
                <SumRow label="Phí giao hàng">
                  <span className="text-muted">Tính ở bước sau</span>
                </SumRow>
                <SumRow label="Tổng" strong>
                  {money(q.total)}
                </SumRow>
              </dl>
              <div className="hidden lg:block">{checkout}</div>
              <p className="flex items-center gap-2 text-[13px] text-muted">
                <ShieldIcon className="size-4 text-sage-700" /> Hoa được giữ 15 phút khi bạn thanh toán
              </p>
            </div>
            <Link to="/mau-hoa" className="block py-2 text-center text-sm text-muted underline-offset-4 transition hover:text-ink hover:underline">
              ← Tiếp tục chọn hoa
            </Link>
          </aside>

          <BottomBar desktopHidden>
            <div className="flex-1">
              <p className="text-xs text-muted">Tổng (chưa gồm ship)</p>
              <p className="text-lg font-medium tabular-nums">{money(q.total)}</p>
            </div>
            {checkout}
          </BottomBar>
        </div>
      )}
    </div>
  );
}
