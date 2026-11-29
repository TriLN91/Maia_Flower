import { useQuery } from "@tanstack/react-query";
import { api } from "../api/client";
import type { Order } from "../api/types";
import { money } from "../lib/format";
import { BouquetArt } from "./BouquetArt";
import { SumRow } from "./ui";

/** Danh sách bó trong đơn, kèm hình minh hoạ từng mẫu (dùng ở trang theo dõi & kết quả). */
export function OrderItems({ order, showTotals = true }: { order: Order; showTotals?: boolean }) {
  const catalog = useQuery({ queryKey: ["templates", "name"], queryFn: () => api.templates("name") });
  const byId = new Map((catalog.data?.items ?? []).map((t) => [t.id, t]));
  return (
    <div className="space-y-4 text-[15px]">
      <ul className="space-y-4">
        {order.items.map((i) => {
          const t = byId.get(i.template_id);
          return (
            <li key={i.template_id} className="flex items-center gap-3">
              <span className="relative w-14 shrink-0">
                <span className="block overflow-hidden rounded-lg bg-paper">
                  {t ? <BouquetArt template={t} /> : <span className="block aspect-[4/5]" />}
                </span>
                <span className="absolute -right-1.5 -top-1.5 min-w-5 rounded-full bg-ink px-1 text-center text-[11px] font-semibold leading-5 text-cream ring-2 ring-cream">
                  {i.quantity}
                </span>
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-medium text-ink">{i.template_name}</span>
                {i.discount_pct > 0 && (
                  <span className="text-[13px] text-brand-700">Ưu đãi −{i.discount_pct}%</span>
                )}
              </span>
              <span className="tabular-nums">{money(i.line_total)}</span>
            </li>
          );
        })}
      </ul>
      {showTotals && (
        <dl className="space-y-2.5 border-t border-line pt-4">
          <SumRow label="Phí giao hàng">{order.delivery_fee ? money(order.delivery_fee) : "Miễn phí"}</SumRow>
          <SumRow label="Tổng" strong>
            {money(order.total)}
          </SumRow>
        </dl>
      )}
    </div>
  );
}
