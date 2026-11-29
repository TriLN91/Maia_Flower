import { useQuery } from "@tanstack/react-query";
import { useEffect, useState, type ReactNode } from "react";
import { Link } from "react-router";
import { dateTime } from "../../../lib/format";
import { admin, useSession } from "../../api";
import { ev, type Activity } from "../../eventsApi";

/** Huy hiệu trạng thái: nền nhạt + chữ đậm cùng sắc, luôn kèm chữ (không chỉ dựa vào màu). */
export function Badge({ tone, children }: { tone: string; children: ReactNode }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${tone}`}>{children}</span>;
}

/** Đường dẫn ngược: Sự kiện / Báo giá / BG-001. */
export function Crumbs({ items }: { items: { to?: string; label: string }[] }) {
  return (
    <nav aria-label="Đường dẫn" className="mb-2 text-sm text-muted">
      <ol className="flex flex-wrap items-center gap-1.5">
        {items.map((it, i) => (
          <li key={i} className="flex items-center gap-1.5">
            {i > 0 && <span aria-hidden>/</span>}
            {it.to ? (
              <Link to={it.to} className="inline-flex min-h-11 items-center underline-offset-4 hover:text-ink hover:underline sm:min-h-8">{it.label}</Link>
            ) : (
              <span className="text-ink" aria-current="page">{it.label}</span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}

/** Hàng nhãn — giá trị trong thẻ chi tiết. Không có giá trị thì hiện "—". */
export function Detail({ label, children, wide }: { label: string; children: ReactNode; wide?: boolean }) {
  const empty = children === null || children === undefined || children === "" || children === false;
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 whitespace-pre-line break-words text-[15px] text-ink">{empty ? <span className="text-stone-500">—</span> : children}</dd>
    </div>
  );
}
export function Details({ children }: { children: ReactNode }) {
  return <dl className="grid gap-x-6 gap-y-4 sm:grid-cols-2">{children}</dl>;
}

/** Phân trang theo server (limit/offset). */
export function ServerPager({ total, limit, offset, onChange }: { total: number; limit: number; offset: number; onChange: (o: number) => void }) {
  if (total <= limit) return null;
  const page = Math.floor(offset / limit) + 1;
  const pages = Math.ceil(total / limit);
  const btn = "min-h-11 rounded-md border border-line px-4 text-sm font-medium transition hover:bg-paper disabled:opacity-40";
  return (
    <div className="mt-4 flex items-center justify-between gap-3 text-sm text-muted">
      <span className="tabular-nums">Trang {page}/{pages} · {total} mục</span>
      <div className="flex gap-2">
        <button type="button" className={btn} disabled={page <= 1} onClick={() => onChange(offset - limit)}>Trước</button>
        <button type="button" className={btn} disabled={page >= pages} onClick={() => onChange(offset + limit)}>Sau</button>
      </div>
    </div>
  );
}

/** Ô tìm kiếm chỉ gửi lên server khi ngừng gõ ~350ms. */
export function useDebounced<T>(value: T, ms = 350) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setV(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return v;
}

// ---------------------------------------------------------------- Ngày giờ
/** ISO → giá trị <input type="datetime-local"> theo giờ máy. */
export const toLocalInput = (iso: string | null | undefined) => {
  if (!iso) return "";
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
/** Giá trị datetime-local → ISO có múi giờ (backend lưu có tz). */
export const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);
export const fmtDate = (iso: string | null | undefined) =>
  iso ? new Date(iso.length === 10 ? `${iso}T00:00:00` : iso).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" }) : "—";
export const fmtDateTime = (iso: string | null | undefined) => (iso ? dateTime(iso) : "—");
export const fmtRange = (a: string | null, b: string | null) => {
  if (!a) return "—";
  if (!b) return dateTime(a);
  const sameDay = new Date(a).toDateString() === new Date(b).toDateString();
  return sameDay
    ? `${dateTime(a)} – ${new Date(b).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}`
    : `${dateTime(a)} – ${dateTime(b)}`;
};

// ---------------------------------------------------------------- Dữ liệu dùng chung
export const useCategories = () => useQuery({ queryKey: ["ev-categories"], queryFn: ev.categories });

/** Tên nhân viên theo id. Danh sách nhân viên chỉ chủ shop xem được (`/staff`). */
export function useStaffNames() {
  const owner = useSession()?.role === "owner";
  const q = useQuery({ queryKey: ["staff"], queryFn: admin.staff, enabled: owner });
  const name = (id: number | null | undefined) =>
    id == null ? null : (q.data?.find((s) => s.id === id)?.full_name ?? `Nhân viên #${id}`);
  return { staff: q.data ?? [], name };
}

// ---------------------------------------------------------------- Lịch sử
const ACTIVITY_LABEL: Record<string, string> = {
  created: "Tạo mới",
  status: "Đổi trạng thái",
  assigned: "Đổi người phụ trách",
  updated: "Sửa thông tin",
  note: "Ghi chú nội bộ",
  quotation: "Báo giá",
  staff: "Phân công nhân viên",
  payment: "Ghi nhận thanh toán",
  stock: "Giữ / nhả hoa",
};
export function Timeline({ items, statusLabel, staffName }: { items: Activity[]; statusLabel: (s: string) => string; staffName: (id: number | null) => string | null }) {
  if (items.length === 0) return <p className="text-sm text-muted">Chưa có hoạt động nào.</p>;
  return (
    <ol className="relative space-y-4 border-l border-line pl-5">
      {[...items].reverse().map((a) => (
        <li key={a.id} className="relative">
          <span className={`absolute -left-[25px] top-1.5 size-2.5 rounded-full ring-4 ring-white ${a.kind === "note" ? "bg-amber-500" : a.kind === "status" ? "bg-brand-700" : "bg-stone-300"}`} aria-hidden />
          <p className="text-sm text-ink">
            <span className="font-medium">{ACTIVITY_LABEL[a.kind] ?? a.kind}</span>
            {a.from_status && a.to_status && <span className="text-stone-600">: {statusLabel(a.from_status)} → {statusLabel(a.to_status)}</span>}
            {!a.from_status && a.to_status && <span className="text-stone-600">: {statusLabel(a.to_status)}</span>}
          </p>
          {a.note && <p className="mt-0.5 whitespace-pre-line text-sm text-stone-600">{a.note}</p>}
          <p className="mt-0.5 text-xs text-muted">{dateTime(a.created_at)}{a.actor_id != null && staffName(a.actor_id) ? ` · ${staffName(a.actor_id)}` : ""}</p>
        </li>
      ))}
    </ol>
  );
}

/** Danh sách link ảnh (http/https), mỗi dòng một link — backend chưa có upload. */
export function ImageUrlsField({ value, onChange, max = 10 }: { value: string[]; onChange: (v: string[]) => void; max?: number }) {
  const text = value.join("\n");
  const bad = value.find((u) => !/^https?:\/\/\S+$/.test(u));
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-stone-700">Link ảnh</span>
      <textarea
        rows={3}
        value={text}
        onChange={(e) => onChange(e.target.value.split("\n").map((s) => s.trim()).filter(Boolean).slice(0, max))}
        className="field min-h-24 py-2"
        placeholder="https://… (mỗi dòng một link)"
      />
      {bad ? <span className="block text-xs text-red-700">"{bad}" chưa phải link http(s).</span> : <span className="block text-xs text-muted">Tối đa {max} ảnh. Shop chưa có chỗ tải ảnh lên nên dùng link.</span>}
      {value.length > 0 && !bad && (
        <span className="flex flex-wrap gap-2 pt-1">
          {value.map((u) => <img key={u} src={u} alt="" className="size-14 rounded-md border border-line object-cover" loading="lazy" />)}
        </span>
      )}
    </label>
  );
}
export const validUrls = (v: string[]) => v.every((u) => /^https?:\/\/\S+$/.test(u));

/** Số tiền nhập tay: rỗng = null. */
export const numOrNull = (v: string) => (v.trim() === "" ? null : Math.max(0, Math.round(+v)));
