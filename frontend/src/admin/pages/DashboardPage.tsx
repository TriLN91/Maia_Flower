import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import { ErrorBox, Loading } from "../../components/ui";
import { friendlyError } from "../../lib/errors";
import { STATUS, money, vnDate } from "../../lib/format";
import { admin, useSession } from "../api";
import { Card, Notice, PageTitle, Stat } from "../ui";

const ACTIVE = new Set(["paid", "preparing", "delivering"]);

export function DashboardPage() {
  const session = useSession()!;
  const today = vnDate(0);
  const orders = useQuery({ queryKey: ["admin-orders", "", today], queryFn: () => admin.orders({ delivery_date: today }), refetchInterval: 30_000 });
  const urgency = useQuery({ queryKey: ["urgency"], queryFn: admin.urgency });
  const review = useQuery({ queryKey: ["batches", "needs_review"], queryFn: () => admin.batches({ status: "needs_review" }) });
  const audit = useQuery({ queryKey: ["audit"], queryFn: admin.audit, enabled: session.role === "owner" });

  if (orders.isPending) return <Loading />;
  if (orders.error) return <ErrorBox message={friendlyError(orders.error)} onRetry={() => orders.refetch()} />;

  const list = orders.data.items;
  const todo = list.filter((o) => ACTIVE.has(o.status));
  const revenue = list.filter((o) => o.status !== "cancelled" && o.status !== "expired").reduce((n, o) => n + o.total, 0);
  const bySlot = new Map<string, typeof list>();
  for (const o of todo) {
    const key = new Date(o.delivery_starts_at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh" });
    bySlot.set(key, [...(bySlot.get(key) ?? []), o]);
  }
  // Chỉ tính loại hoa đang thực sự được giảm (dư dưới ngưỡng tối thiểu thì không giảm)
  const hot = (urgency.data ?? []).filter((u) => u.discount_pct > 0);

  return (
    <div className="space-y-6">
      <PageTitle sub={`Hôm nay, ${new Date().toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit", timeZone: "Asia/Ho_Chi_Minh" })}`}>
        Chào {session.fullName}
      </PageTitle>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Đơn giao hôm nay" value={list.length} />
        <Stat tone="brand" label="Cần xử lý" value={todo.length} hint="đã trả tiền · đang bó · đang giao" />
        <Stat label="Doanh thu hôm nay" value={money(revenue)} />
        <Stat label="Hoa cần bán gấp" value={hot.length} hint={hot.length ? "đang tự giảm giá" : "không có"} />
      </div>

      <div className="grid items-start gap-4 md:grid-cols-2">
        <Card title="Việc hôm nay theo khung giờ" action={<Link to="/admin/don-hang" className="-my-2 inline-flex min-h-11 items-center text-sm font-medium text-brand-700 underline-offset-4 hover:underline">Tất cả →</Link>}>
          {todo.length === 0 && <p className="text-sm text-muted">Không còn đơn nào cần xử lý hôm nay.</p>}
          <div className="space-y-3">
            {[...bySlot.entries()].sort().map(([slot, items]) => (
              <div key={slot}>
                <p className="mb-1 px-3 text-[13px] tabular-nums text-muted">Khung {slot}</p>
                <ul className="space-y-1">
                  {items.map((o) => (
                    <li key={o.id}>
                      <Link to={`/admin/don-hang/${o.id}`} className="flex min-h-11 items-center justify-between gap-3 rounded-md px-3 transition hover:bg-paper/60">
                        <span><span className="tabular-nums text-sm font-medium">{o.code}</span> · {o.customer_name} · {o.item_count} bó</span>
                        <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${STATUS[o.status].tone}`}>{STATUS[o.status].label}</span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </Card>

        <div className="space-y-4">
          <Card title="Hoa cần bán gấp" action={<Link to="/admin/gia" className="-my-2 inline-flex min-h-11 items-center text-sm font-medium text-brand-700 underline-offset-4 hover:underline">Chi tiết →</Link>}>
            {hot.length === 0 ? <p className="text-sm text-muted">Không loại hoa nào dư thừa sắp hết hạn.</p> : (
              <ul className="space-y-1 text-sm">
                {hot.map((u) => (
                  <li key={u.flower_type_id} className="flex justify-between">
                    <span>{u.name}</span>
                    <span className="tabular-nums text-stone-600">dư {u.surplus} cành · giảm {u.discount_pct}%</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Lô cần xem xét" action={<Link to="/admin/kho" className="-my-2 inline-flex min-h-11 items-center text-sm font-medium text-brand-700 underline-offset-4 hover:underline">Kho →</Link>}>
            {review.data?.length ? (
              <ul className="space-y-1 text-sm">
                {review.data.map((b) => (
                  <li key={b.id} className="flex justify-between"><span>Lô #{b.id} · {b.flower_type.name}</span><span className="tabular-nums">{b.quantity_available} cành quá hạn</span></li>
                ))}
              </ul>
            ) : <p className="text-sm text-muted">Không có lô quá hạn chờ xử lý.</p>}
          </Card>
          {audit.data && (
            <Notice tone={audit.data.ok ? "ok" : "bad"}>
              Sổ kho {audit.data.ok ? "khớp" : "đang lệch"} trên {audit.data.batches_checked.toLocaleString("vi-VN")} lô
            </Notice>
          )}
        </div>
      </div>
    </div>
  );
}
