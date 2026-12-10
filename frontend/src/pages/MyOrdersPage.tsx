import { useMutation, useQueries } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { ApiError, api } from "../api/client";
import type { Order, OrderStatus } from "../api/types";
import { ArrowRightIcon, ReceiptIcon } from "../components/icons";
import { BtnArrow, Button, Empty, PageHeader, btnCls } from "../components/ui";
import { friendlyError } from "../lib/errors";
import { STATUS, dateTime, money, timeRange } from "../lib/format";
import { saveOrder, savedOrders, type SavedOrder } from "../lib/orders";
import { useTitle } from "../lib/title";

const OPEN: OrderStatus[] = ["pending_payment", "paid", "preparing", "delivering"];
type Show = "all" | "open" | "done";

/** Lấy tracking token từ đường link theo dõi (…/don/<token>) hoặc từ chính token khách dán vào. */
function tokenFrom(input: string): string | null {
  const s = input.trim();
  const m = s.match(/\/don\/([A-Za-z0-9_-]{16,})/);
  if (m) return m[1];
  return /^[A-Za-z0-9_-]{16,}$/.test(s) ? s : null;
}

/** Đặt trên máy khác: dán link theo dõi để mở đơn và lưu vào danh sách trên máy này. */
function FindOrder({ compact }: { compact?: boolean }) {
  const nav = useNavigate();
  const [value, setValue] = useState("");
  const [invalid, setInvalid] = useState(false);
  const find = useMutation({
    mutationFn: (token: string) => api.track(token).then((o) => ({ o, token })),
    onSuccess: ({ o, token }) => {
      saveOrder({ code: o.code, token, createdAt: o.created_at });
      nav(`/don/${token}`);
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const token = tokenFrom(value);
    setInvalid(!token);
    if (token) find.mutate(token);
  };
  const error = invalid
    ? "Đây không phải link theo dõi đơn. Link có dạng …/don/ kèm một chuỗi ký tự."
    : find.error
      ? find.error instanceof ApiError && find.error.status === 404
        ? "Không tìm thấy đơn với link này. Bạn kiểm tra lại link nhé."
        : friendlyError(find.error)
      : null;
  return (
    <form onSubmit={submit} noValidate className={compact ? "space-y-2" : "panel space-y-3 p-5 sm:p-6"}>
      <label htmlFor="link-don" className="block font-medium text-ink">
        {compact ? "Đặt trên máy khác?" : "Mở đơn bằng link theo dõi"}
      </label>
      <p id="link-don-hint" className="text-sm text-muted">Dán đường link theo dõi shop hiện sau khi bạn đặt hàng.</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          id="link-don"
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setInvalid(false);
            find.reset();
          }}
          placeholder="https://…/don/…"
          autoComplete="off"
          spellCheck={false}
          aria-invalid={!!error}
          aria-describedby={error ? "link-don-hint link-don-err" : "link-don-hint"}
          className="field flex-1"
        />
        <Button type="submit" variant="secondary" loading={find.isPending} disabled={!value.trim()}>
          Mở đơn
        </Button>
      </div>
      {error && (
        <p id="link-don-err" role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
    </form>
  );
}

function Row({ s, o, pending, failed }: { s: SavedOrder; o?: Order; pending: boolean; failed: boolean }) {
  const names = o?.items.map((i) => `${i.quantity} × ${i.template_name}`).join(", ");
  return (
    <li>
      <Link to={`/don/${s.token}`} className="group flex items-start gap-4 py-5">
        <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-paper text-brand-700">
          <ReceiptIcon />
        </span>
        <span className="min-w-0 flex-1 space-y-1">
          <span className="flex flex-wrap items-center gap-2">
            <span className="text-lg font-medium tabular-nums text-ink transition group-hover:text-brand-700">{s.code}</span>
            {o && <span className={`rounded-md px-2 py-0.5 text-xs font-medium ${STATUS[o.status].tone}`}>{STATUS[o.status].label}</span>}
          </span>
          <span className="block text-[13px] text-muted">Đặt lúc {dateTime(o?.created_at ?? s.createdAt)}</span>
          {pending && <span className="block h-4 w-2/3 animate-pulse rounded bg-stone-100" aria-hidden />}
          {failed && <span className="block text-sm text-red-700">Không tải được đơn này. Bấm để mở và thử lại.</span>}
          {o && (
            <>
              <span className="block truncate text-sm text-stone-700">{names}</span>
              <span className="block text-sm text-muted">
                Giao {timeRange(o.delivery_starts_at, o.delivery_ends_at)} · <b className="font-medium tabular-nums text-ink">{money(o.total)}</b>
              </span>
            </>
          )}
        </span>
        <ArrowRightIcon className="mt-3 size-4 shrink-0 text-stone-400 transition group-hover:translate-x-[3px] group-hover:text-ink" />
      </Link>
    </li>
  );
}

export function MyOrdersPage() {
  useTitle("Đơn của tôi");
  const saved = savedOrders();
  const [show, setShow] = useState<Show>("all");
  const results = useQueries({
    queries: saved.map((o) => ({
      queryKey: ["order", o.token],
      queryFn: () => api.track(o.token),
      retry: false,
    })),
  });

  if (saved.length === 0)
    return (
      <div className="mx-auto max-w-xl space-y-10">
        <Empty icon={<ReceiptIcon />} title="Chưa có đơn nào trên máy này">
          <p>Đơn bạn đặt trên trình duyệt này sẽ hiện ở đây, không cần tài khoản.</p>
          <Link to="/mau-hoa" className={btnCls("primary", "mt-6")}>
            Chọn một bó hoa <BtnArrow />
          </Link>
        </Empty>
        <FindOrder />
      </div>
    );

  const rows = saved.map((s, i) => ({ s, q: results[i] }));
  const visible = rows.filter(({ q }) => {
    if (show === "all" || !q.data) return show === "all";
    return (show === "open") === OPEN.includes(q.data.status);
  });
  const openCount = rows.filter(({ q }) => q.data && OPEN.includes(q.data.status)).length;
  const tabs: { id: Show; label: string }[] = [
    { id: "all", label: `Tất cả · ${saved.length}` },
    { id: "open", label: `Đang xử lý · ${openCount}` },
    { id: "done", label: "Đã xong" },
  ];

  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <PageHeader title="Đơn của tôi">
        <p>Đơn đặt trên trình duyệt này. Không cần tài khoản: giữ đường link theo dõi để xem trên máy khác.</p>
      </PageHeader>
      <div className="flex flex-wrap gap-2" role="group" aria-label="Lọc đơn">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            aria-pressed={show === t.id}
            onClick={() => setShow(t.id)}
            className={`min-h-10 rounded-full border px-4 text-sm tabular-nums transition active:scale-[.97] ${show === t.id ? "border-ink bg-ink text-cream" : "border-stone-300 bg-white text-stone-700 hover:border-stone-400 hover:text-ink"}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {visible.length === 0 ? (
        <p className="border-y border-line py-10 text-center text-muted">Không có đơn nào trong mục này.</p>
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {visible.map(({ s, q }) => (
            <Row key={s.code} s={s} o={q.data} pending={q.isPending} failed={q.isError} />
          ))}
        </ul>
      )}
      <FindOrder compact />
    </div>
  );
}
