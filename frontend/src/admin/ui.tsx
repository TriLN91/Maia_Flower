import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Button, ErrorBox } from "../components/ui";

export function Card({ title, action, children, className = "", id }: { title?: string; action?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`panel scroll-mt-20 p-5 ${className}`}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          {title && <h2 className="text-[17px] font-medium tracking-tight text-ink">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function Stat({ label, value, hint, tone }: { label: string; value: ReactNode; hint?: ReactNode; tone?: "brand" }) {
  return (
    <div className={`rounded-3xl p-5 ${tone === "brand" ? "bg-brand-700 text-white" : "panel"}`}>
      <p className={`text-[13px] ${tone === "brand" ? "text-brand-100" : "text-muted"}`}>{label}</p>
      <p className="display mt-2 text-3xl tabular-nums">{value}</p>
      {hint && <p className={`mt-1 text-xs ${tone === "brand" ? "text-brand-100" : "text-muted"}`}>{hint}</p>}
    </div>
  );
}

/** Thanh độ tươi: 1 = vừa nhập, 0 = hết hạn. Kèm chữ % để không phụ thuộc màu. */
export function FreshnessBar({ value }: { value: number | null }) {
  if (value == null) return <span className="text-xs text-stone-500">—</span>;
  const pct = Math.round(value * 100);
  const tone = pct > 60 ? "bg-sage-500" : pct > 30 ? "bg-amber-500" : "bg-red-600";
  return (
    <span className="flex items-center gap-2" title={`Độ tươi ${pct}%`}>
      <span className="h-1.5 w-10 overflow-hidden sm:w-20 rounded-full bg-stone-100">
        <span className={`block h-full rounded-full ${tone}`} style={{ width: `${pct}%` }} />
      </span>
      <span className="text-xs tabular-nums text-stone-600">{pct}%</span>
    </span>
  );
}

export const inputCls = "field min-h-11";

export function PageTitle({ children, action, sub }: { children: ReactNode; action?: ReactNode; sub?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
      <div className="space-y-1">
        <h1 className="display text-3xl text-ink sm:text-4xl">{children}</h1>
        {sub && <p className="text-sm text-muted">{sub}</p>}
      </div>
      {action}
    </div>
  );
}

/** Chú thích ngắn dưới bảng / thẻ. */
export function Note({ children }: { children: ReactNode }) {
  return <p className="mt-3 text-xs leading-relaxed text-muted">{children}</p>;
}

/** Dòng thông báo kết quả (đã lưu, sổ kho khớp/lệch…), thay cho emoji. */
export function Notice({ tone = "ok", children }: { tone?: "ok" | "warn" | "bad"; children: ReactNode }) {
  const cls = {
    ok: "border-sage-200 bg-sage-50 text-sage-800",
    warn: "border-amber-200 bg-amber-50 text-amber-900",
    bad: "border-red-200 bg-red-50 text-red-800",
  }[tone];
  return <p className={`rounded-md border px-3 py-2 text-sm ${cls}`}>{children}</p>;
}

/** Đầu bảng dùng chung. */
export const thCls = "pb-2 pr-3 text-left text-xs font-normal text-muted";
export const trCls = "border-t border-line";

/* ================================================================
 * Thành phần cho các trang quản lý (CRUD): hộp thoại, ô nhập, bảng, phân trang
 * ================================================================ */

/** Hộp thoại dùng thẻ <dialog> gốc: tự bẫy focus, Esc để đóng. Điện thoại: trượt từ đáy lên. */
export function Dialog({
  open,
  title,
  onClose,
  children,
  footer,
  wide,
}: {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  // Portal ra <body>: <dialog> đặt trong ô bảng sẽ thừa hưởng text-right/nowrap của ô đó.
  return createPortal(
    <dialog
      ref={ref}
      onClick={(e) => e.stopPropagation()}
      // close/cancel của hộp con (vd. chọn ảnh trong form) lan qua cây React lên hộp cha —
      // chỉ xử lý khi sự kiện đến từ chính hộp này.
      onClose={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      onCancel={(e) => {
        if (e.target !== e.currentTarget) return;
        e.preventDefault();
        onClose();
      }}
      aria-labelledby={titleId}
      className={`m-0 mt-auto max-h-[92dvh] w-full max-w-none overflow-hidden rounded-t-2xl bg-cream p-0 text-ink shadow-xl backdrop:bg-ink/40 sm:m-auto sm:rounded-2xl ${wide ? "sm:max-w-2xl" : "sm:max-w-lg"}`}
    >
      {open && (
        <div className="flex max-h-[92dvh] flex-col">
          <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-3">
            <h2 id={titleId} className="text-lg font-medium tracking-tight">{title}</h2>
            <button type="button" onClick={onClose} className="-mr-2 flex size-11 items-center justify-center rounded-md text-2xl leading-none text-muted transition hover:bg-paper hover:text-ink" aria-label="Đóng">
              ×
            </button>
          </div>
          <div className="overflow-y-auto px-5 py-4">{children}</div>
          {footer && <div className="pb-safe flex flex-wrap justify-end gap-2 border-t border-line px-5 py-3">{footer}</div>}
        </div>
      )}
    </dialog>,
    document.body,
  );
}

/** Ô nhập có nhãn hiện rõ, dòng gợi ý và lỗi riêng dưới ô. */
export function Field({
  label,
  hint,
  error,
  children,
  className = "",
}: {
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
  className?: string;
}) {
  return (
    <label className={`block space-y-1.5 ${className}`}>
      <span className="text-sm font-medium text-stone-700">{label}</span>
      {children}
      {error ? <span className="block text-xs text-red-700">{error}</span> : hint ? <span className="block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

/** Nhãn trạng thái đang dùng / ngừng. */
export function ActiveBadge({ active, on = "Đang dùng", off = "Ngừng" }: { active: boolean; on?: string; off?: string }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium ${active ? "bg-sage-50 text-sage-800" : "bg-stone-100 text-stone-600"}`}>
      <span className={`size-1.5 rounded-full ${active ? "bg-sage-600" : "bg-stone-400"}`} aria-hidden />
      {active ? on : off}
    </span>
  );
}

/** Thanh công cụ trên danh sách: ô tìm kiếm + các bộ lọc. */
export function Toolbar({
  search,
  onSearch,
  placeholder = "Tìm theo tên…",
  children,
}: {
  search: string;
  onSearch: (v: string) => void;
  placeholder?: string;
  children?: ReactNode;
}) {
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2">
      <input
        type="search"
        value={search}
        onChange={(e) => onSearch(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className={`${inputCls} w-full sm:w-64`}
      />
      {children}
    </div>
  );
}

/** Ô chọn gọn dùng trong thanh lọc. */
export function FilterSelect<V extends string>({
  label,
  value,
  onChange,
  options,
}: {
  label: string;
  value: V;
  onChange: (v: V) => void;
  options: { value: V; label: string }[];
}) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as V)} aria-label={label} className={`${inputCls} w-auto`}>
      {options.map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  );
}

/** Bỏ dấu tiếng Việt + chữ thường, để tìm "hong" ra "Hồng". */
export const fold = (s: string) =>
  s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/đ/g, "d").replace(/Đ/g, "D").toLowerCase();

export interface Column<T> {
  key: string;
  label: string;
  render: (row: T) => ReactNode;
  sort?: (row: T) => string | number;
  align?: "right";
  /** Cột chính: in đậm, làm tiêu đề thẻ trên điện thoại */
  primary?: boolean;
}

/** Phân trang phía client cho các danh sách API trả nguyên mảng. */
export function usePaged<T>(rows: T[], size = 20) {
  const [page, setPage] = useState(0);
  const pages = Math.max(1, Math.ceil(rows.length / size));
  const cur = Math.min(page, pages - 1);
  return { items: rows.slice(cur * size, cur * size + size), page: cur, pages, setPage, total: rows.length };
}

export function Pager({ page, pages, total, setPage }: { page: number; pages: number; total: number; setPage: (n: number) => void }) {
  if (pages <= 1) return <p className="mt-3 text-xs text-muted">{total} mục</p>;
  const btn = "min-h-11 min-w-11 rounded-md border border-stone-300 bg-white px-3 text-sm transition hover:border-stone-400 disabled:opacity-40";
  return (
    <nav className="mt-4 flex items-center justify-between gap-3 text-sm" aria-label="Phân trang">
      <span className="text-muted">{total} mục · trang {page + 1}/{pages}</span>
      <span className="flex gap-2">
        <button type="button" className={btn} disabled={page === 0} onClick={() => setPage(page - 1)}>Trước</button>
        <button type="button" className={btn} disabled={page >= pages - 1} onClick={() => setPage(page + 1)}>Sau</button>
      </span>
    </nav>
  );
}

/** Bảng có sắp xếp theo cột; trên điện thoại mỗi dòng thành một thẻ nhãn – giá trị. */
export function DataTable<T>({
  rows,
  columns,
  rowKey,
  onRowClick,
  empty,
  pageSize = 20,
}: {
  rows: T[];
  columns: Column<T>[];
  rowKey: (r: T) => string | number;
  onRowClick?: (r: T) => void;
  empty: ReactNode;
  pageSize?: number;
}) {
  const [sort, setSort] = useState<{ key: string; dir: 1 | -1 } | null>(null);
  const sorted = useMemo(() => {
    const col = columns.find((c) => c.key === sort?.key);
    if (!col?.sort || !sort) return rows;
    const get = col.sort;
    return [...rows].sort((a, b) => {
      const x = get(a);
      const y = get(b);
      return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y), "vi")) * sort.dir;
    });
  }, [rows, columns, sort]);
  const paged = usePaged(sorted, pageSize);
  if (rows.length === 0) return <div className="py-8 text-center text-sm text-muted">{empty}</div>;
  const primary = columns.find((c) => c.primary) ?? columns[0];
  const open = (r: T) => onRowClick?.(r);
  return (
    <>
      <table className="hidden w-full text-sm md:table">
        <thead>
          <tr>
            {columns.map((c) => (
              <th key={c.key} className={`${thCls} ${c.align === "right" ? "text-right" : ""}`} aria-sort={sort?.key === c.key ? (sort.dir === 1 ? "ascending" : "descending") : undefined}>
                {c.sort ? (
                  <button type="button" className="inline-flex min-h-8 items-center gap-1 transition hover:text-ink"
                    onClick={() => setSort((s) => (s?.key === c.key ? (s.dir === 1 ? { key: c.key, dir: -1 } : null) : { key: c.key, dir: 1 }))}>
                    {c.label}
                    <span aria-hidden className="text-[10px]">{sort?.key === c.key ? (sort.dir === 1 ? "▲" : "▼") : "↕"}</span>
                  </button>
                ) : c.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {paged.items.map((r) => (
            <tr key={rowKey(r)} className={`${trCls} ${onRowClick ? "cursor-pointer transition hover:bg-paper/60" : ""}`} onClick={() => open(r)}>
              {columns.map((c) => (
                <td key={c.key} className={`py-2.5 pr-3 ${c.align === "right" ? "text-right tabular-nums" : ""} ${c.primary ? "font-medium" : ""}`}>
                  {c.primary && onRowClick ? (
                    <button type="button" className="min-h-9 text-left font-medium underline-offset-4 hover:underline" onClick={(e) => { e.stopPropagation(); open(r); }}>
                      {c.render(r)}
                    </button>
                  ) : c.render(r)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      <ul className="divide-y divide-line md:hidden">
        {paged.items.map((r) => {
          // Cột không nhãn là nút hành động: đặt ngoài vùng bấm của thẻ để không lồng <button> trong <button>.
          const actions = columns.filter((c) => c !== primary && !c.label);
          return (
            <li key={rowKey(r)} className={`py-3 ${onRowClick ? "cursor-pointer" : ""}`} onClick={onRowClick ? () => open(r) : undefined}>
              {onRowClick ? (
                <button type="button" className="block min-h-11 w-full text-left font-medium text-ink" onClick={(e) => { e.stopPropagation(); open(r); }}>
                  {primary.render(r)}
                </button>
              ) : <span className="block font-medium text-ink">{primary.render(r)}</span>}
              <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
                {columns.filter((c) => c !== primary && c.label).map((c) => (
                  <div key={c.key} className="contents">
                    <dt className="text-muted">{c.label}</dt>
                    <dd className="text-right tabular-nums">{c.render(r)}</dd>
                  </div>
                ))}
              </dl>
              {actions.length > 0 && <div className="mt-1 flex justify-end gap-1">{actions.map((c) => <span key={c.key}>{c.render(r)}</span>)}</div>}
            </li>
          );
        })}
      </ul>
      <Pager {...paged} />
    </>
  );
}

/** Hộp xác nhận cho thao tác khó hoàn tác (ngừng dùng, bỏ lô, khóa tài khoản...). */
export function ConfirmDialog({
  open,
  title,
  children,
  confirmLabel,
  danger,
  busy,
  error,
  onConfirm,
  onClose,
}: {
  open: boolean;
  title: string;
  children: ReactNode;
  confirmLabel: string;
  danger?: boolean;
  busy?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={open}
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Hủy</Button>
          <Button variant={danger ? "danger" : "primary"} loading={busy} onClick={onConfirm}>{confirmLabel}</Button>
        </>
      }
    >
      <div className="space-y-3 text-sm text-stone-700">
        {children}
        {error && <ErrorBox message={error} />}
      </div>
    </Dialog>
  );
}
