import { useQueries } from "@tanstack/react-query";
import { Link } from "react-router";
import { api } from "../api/client";
import { ArrowRightIcon, ReceiptIcon } from "../components/icons";
import { BtnArrow, Empty, PageHeader, btnCls } from "../components/ui";
import { STATUS, money, timeRange } from "../lib/format";
import { savedOrders } from "../lib/orders";
import { useTitle } from "../lib/title";

export function MyOrdersPage() {
  useTitle("Đơn của tôi");
  const saved = savedOrders();
  const results = useQueries({
    queries: saved.map((o) => ({
      queryKey: ["order", o.token],
      queryFn: () => api.track(o.token),
      retry: false,
    })),
  });

  if (saved.length === 0)
    return (
      <Empty icon={<ReceiptIcon />} title="Chưa có đơn nào trên máy này">
        <p>Đơn bạn đặt trên trình duyệt này sẽ hiện ở đây. Đặt trên máy khác thì mở đường link theo dõi trong đơn.</p>
        <Link to="/mau-hoa" className={btnCls("primary", "mt-6")}>
          Chọn một bó hoa <BtnArrow />
        </Link>
      </Empty>
    );

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <PageHeader title="Đơn của tôi">
        <p>Đơn đặt trên trình duyệt này. Không cần tài khoản: giữ đường link theo dõi để xem trên máy khác.</p>
      </PageHeader>
      <ul className="divide-y divide-line border-y border-line">
        {saved.map((s, i) => {
          const o = results[i].data;
          return (
            <li key={s.code}>
              <Link
                to={`/don/${s.token}`}
                className="group flex items-center gap-4 py-5 transition"
              >
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-paper text-brand-700">
                  <ReceiptIcon />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-lg font-medium tabular-nums text-ink transition group-hover:text-brand-700">{s.code}</span>
                    {o && (
                      <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${STATUS[o.status].tone}`}>
                        {STATUS[o.status].label}
                      </span>
                    )}
                  </span>
                  {o && (
                    <span className="mt-0.5 block text-sm text-muted">
                      {timeRange(o.delivery_starts_at, o.delivery_ends_at)} · {money(o.total)}
                    </span>
                  )}
                </span>
                <ArrowRightIcon className="size-4 text-stone-400 transition group-hover:translate-x-[3px] group-hover:text-ink" />
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
