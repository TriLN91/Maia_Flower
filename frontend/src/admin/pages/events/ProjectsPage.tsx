import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import type { PaymentKind, PaymentMethod, ProjectStatus } from "../../../api/events";
import { ApiError } from "../../../api/client";
import { Button, ErrorBox, Loading } from "../../../components/ui";
import { friendlyError } from "../../../lib/errors";
import { money } from "../../../lib/format";
import { useTitle } from "../../../lib/title";
import { useSession } from "../../api";
import {
  ev,
  isFullProject,
  PAYMENT_KIND,
  PAYMENT_METHOD,
  PAYMENT_STATE,
  PROJECT_FLOW,
  PROJECT_NEXT,
  PROJECT_STATUS,
  STOCK_STATUS,
  blockerLabel,
  type ProjectAdmin,
  type ProjectOps,
  type ProjectPatch,
  type ProjectSummary,
} from "../../eventsApi";
import { Card, ConfirmDialog, DataTable, Dialog, Field, FilterSelect, Notice, PageTitle, Toolbar, inputCls, type Column } from "../../ui";
import { Badge, Crumbs, Detail, Details, ServerPager, Timeline, fmtDateTime, fmtRange, fromLocalInput, toLocalInput, useDebounced, useStaffNames } from "./shared";

const LIMIT = 20;
type Preset = "active" | "upcoming" | "done" | "all";
const ACTIVE: ProjectStatus[] = ["confirmed", "planning", "preparing", "ready", "delivering", "setup", "teardown"];

export function ProjectStatusBadge({ s }: { s: ProjectStatus }) {
  return <Badge tone={PROJECT_STATUS[s].tone}>{PROJECT_STATUS[s].label}</Badge>;
}
const today = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });

export function EventProjectsPage() {
  const owner = useSession()?.role === "owner";
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim());
  const [preset, setPreset] = useState<Preset>("active");
  const [mine, setMine] = useState(!owner);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [offset, setOffset] = useState(0);
  const status = preset === "active" || preset === "upcoming" ? ACTIVE : preset === "done" ? (["completed", "cancelled"] as ProjectStatus[]) : undefined;
  const list = useQuery({
    queryKey: ["ev-projects", { q, preset, mine, from, to }, offset],
    queryFn: () => ev.projects({ q, status, mine: mine || undefined, date_from: preset === "upcoming" ? today() : from || undefined, date_to: to || undefined, sort: preset === "done" ? "-event_starts_at" : "event_starts_at", limit: LIMIT, offset }),
    placeholderData: (prev) => prev,
  });
  const reset = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setOffset(0); };
  const columns: Column<ProjectSummary>[] = [
    { key: "title", label: "Dự án", primary: true, render: (p) => <span>{p.title}<span className="block text-xs font-normal tabular-nums text-muted">{p.code}</span></span> },
    { key: "who", label: "Khách", render: (p) => p.customer_name },
    { key: "date", label: "Sự kiện", render: (p) => <span className="tabular-nums">{fmtDateTime(p.event_starts_at)}</span> },
    { key: "venue", label: "Địa điểm", render: (p) => p.venue_name ?? "—" },
    { key: "status", label: "Trạng thái", render: (p) => <ProjectStatusBadge s={p.status} /> },
    { key: "stock", label: "Hoa", render: (p) => <span className={p.stock_status === "reserved" ? "text-sage-700" : "text-stone-600"}>{STOCK_STATUS[p.stock_status]}</span> },
    ...(owner ? [
      { key: "total", label: "Tổng", align: "right" as const, render: (p: ProjectSummary) => (p.total_amount != null ? money(p.total_amount) : "—") },
      { key: "pay", label: "Thanh toán", render: (p: ProjectSummary) => (p.payment_state ? <Badge tone={PAYMENT_STATE[p.payment_state].tone}>{PAYMENT_STATE[p.payment_state].label}</Badge> : "—") },
    ] : []),
  ];
  return (
    <div className="space-y-6">
      <div>
        <Crumbs items={[{ to: "/admin/su-kien", label: "Sự kiện" }, { label: "Dự án" }]} />
        <PageTitle sub={owner ? "Sự kiện đã chốt từ báo giá được chấp nhận" : "Sự kiện bạn cần chuẩn bị, giao và dựng"}>Dự án sự kiện</PageTitle>
      </div>
      <Card>
        <Toolbar search={search} onSearch={reset(setSearch)} placeholder="Tìm mã, tên dự án, khách…">
          <FilterSelect<Preset> label="Trạng thái" value={preset} onChange={reset(setPreset)}
            options={[{ value: "active", label: "Đang thực hiện" }, { value: "upcoming", label: "Sắp diễn ra (từ hôm nay)" }, { value: "done", label: "Đã xong / hủy" }, { value: "all", label: "Tất cả" }]} />
          {preset !== "upcoming" && (
            <>
              <label className="flex items-center gap-2 text-sm text-muted">Từ <input type="date" value={from} onChange={(e) => reset(setFrom)(e.target.value)} className={`${inputCls} w-auto`} /></label>
              <label className="flex items-center gap-2 text-sm text-muted">đến <input type="date" value={to} min={from || undefined} onChange={(e) => reset(setTo)(e.target.value)} className={`${inputCls} w-auto`} /></label>
            </>
          )}
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" checked={mine} onChange={(e) => reset(setMine)(e.target.checked)} className="size-5 accent-brand-700" /> Chỉ dự án của tôi
          </label>
        </Toolbar>
        {list.isPending ? <Loading /> : list.error ? <ErrorBox message={friendlyError(list.error)} onRetry={() => list.refetch()} /> : (
          <>
            <DataTable rows={list.data.items} columns={columns} rowKey={(p) => p.id} pageSize={LIMIT} onRowClick={(p) => navigate(`/admin/su-kien/du-an/${p.id}`)}
              empty={mine ? "Bạn chưa được phân công dự án nào khớp bộ lọc." : "Không có dự án nào khớp bộ lọc."} />
            <ServerPager total={list.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
          </>
        )}
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- Chi tiết
export function EventProjectDetailPage() {
  const id = Number(useParams().id);
  const owner = useSession()?.role === "owner";
  const p = useQuery({ queryKey: ["ev-project", id], queryFn: () => ev.project(id) });
  useTitle(p.data ? `${p.data.code} · ${p.data.title}` : "Dự án");
  if (p.isPending) return <Loading />;
  if (p.error) return <ErrorBox message={friendlyError(p.error)} onRetry={() => p.refetch()} />;
  const pr = p.data;
  const full = isFullProject(pr) ? pr : null;
  return (
    <div className="space-y-6">
      <div>
        <Crumbs items={[{ to: "/admin/su-kien", label: "Sự kiện" }, { to: "/admin/su-kien/du-an", label: "Dự án" }, { label: pr.code }]} />
        <PageTitle sub={<span className="flex flex-wrap items-center gap-2"><ProjectStatusBadge s={pr.status} /><span>{pr.code} · {fmtRange(pr.event_starts_at, pr.event_ends_at)}</span></span>}>{pr.title}</PageTitle>
      </div>
      <StatusCard pr={pr} owner={owner} />
      <div className="grid items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <OverviewCard pr={pr} full={full} owner={owner} />
          <StockCard pr={pr} owner={owner} />
          <AssignmentsCard pr={pr} owner={owner} />
        </div>
        <div className="space-y-6">
          {full && <PaymentCard pr={full} />}
          {full && <HistoryCard id={pr.id} />}
          {!full && <Notice tone="warn">Bạn đang xem bản vận hành: không gồm tiền, thanh toán và ghi chú nội bộ.</Notice>}
        </div>
      </div>
    </div>
  );
}

function useProjectRefresh(id: number) {
  const qc = useQueryClient();
  return (p?: ProjectAdmin | ProjectOps) => {
    if (p) qc.setQueryData(["ev-project", id], p);
    else qc.invalidateQueries({ queryKey: ["ev-project", id] });
    qc.invalidateQueries({ queryKey: ["ev-projects"] });
    qc.invalidateQueries({ queryKey: ["ev-project-history", id] });
    qc.invalidateQueries({ queryKey: ["ev-project-stock", id] });
    qc.invalidateQueries({ queryKey: ["ev-project-alloc", id] });
  };
}

function StatusCard({ pr, owner }: { pr: ProjectAdmin | ProjectOps; owner: boolean }) {
  const refresh = useProjectRefresh(pr.id);
  const [target, setTarget] = useState<ProjectStatus | null>(null);
  const [note, setNote] = useState("");
  const move = useMutation({
    mutationFn: () => ev.projectStatus(pr.id, target!, note.trim()),
    onSuccess: (x) => { refresh(x); setTarget(null); setNote(""); },
  });
  const next = PROJECT_NEXT.filter((t) => t.from === pr.status && (owner || !t.ownerOnly) && (t.teardown === undefined || t.teardown === pr.teardown_required));
  const flow = PROJECT_FLOW.filter((s) => s !== "teardown" || pr.teardown_required);
  const at = flow.indexOf(pr.status);
  return (
    <Card>
      {pr.status === "cancelled" ? (
        <Notice tone="bad">Dự án đã hủy{isFullProject(pr) && pr.cancelled_reason ? `: ${pr.cancelled_reason}` : "."}</Notice>
      ) : (
        <ol className="flex gap-1 overflow-x-auto pb-1" aria-label="Tiến độ dự án">
          {flow.map((s, i) => (
            <li key={s} className="min-w-[88px] flex-1">
              <div className={`h-1.5 rounded-full ${i <= at ? "bg-brand-700" : "bg-stone-200"}`} />
              <p className={`mt-1.5 text-xs ${i === at ? "font-medium text-ink" : i < at ? "text-stone-600" : "text-stone-500"}`} aria-current={i === at ? "step" : undefined}>{PROJECT_STATUS[s].label}</p>
            </li>
          ))}
        </ol>
      )}
      {next.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {next.map((t) => (
            <Button key={t.to} variant={t.to === "cancelled" ? "danger" : "primary"} className={t.to === "cancelled" ? "" : ""} onClick={() => setTarget(t.to)}>
              {t.to === "cancelled" ? "Hủy dự án" : `Chuyển sang: ${PROJECT_STATUS[t.to].label}`}
            </Button>
          ))}
        </div>
      )}
      {next.some((t) => t.needsStock) && pr.stock_status !== "reserved" && <p className="mt-2 text-xs text-muted">Muốn chuyển sang chuẩn bị thì phải giữ hoa xong (nếu báo giá có dòng hoa).</p>}
      <ConfirmDialog open={target !== null} title={target === "cancelled" ? "Hủy dự án?" : `Chuyển sang "${target ? PROJECT_STATUS[target].label : ""}"?`}
        confirmLabel={target === "cancelled" ? "Hủy dự án" : "Xác nhận"} danger={target === "cancelled"} busy={move.isPending}
        error={move.error ? friendlyError(move.error) : null} onConfirm={() => move.mutate()} onClose={() => { setTarget(null); move.reset(); }}>
        {target === "cancelled" && <p>Hoa đã giữ cho dự án sẽ được nhả về đúng các lô cũ. Không hoàn tác được.</p>}
        <label className="block space-y-1.5">
          <span className="font-medium text-stone-700">{target === "cancelled" ? "Lý do hủy" : "Ghi chú (tùy chọn)"}</span>
          <input maxLength={500} required={target === "cancelled"} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
        </label>
      </ConfirmDialog>
    </Card>
  );
}

function OverviewCard({ pr, full, owner }: { pr: ProjectAdmin | ProjectOps; full: ProjectAdmin | null; owner: boolean }) {
  const [editing, setEditing] = useState(false);
  const closed = pr.status === "completed" || pr.status === "cancelled";
  return (
    <Card title="Sự kiện & hậu cần" action={owner && !closed && <Button variant="ghost" onClick={() => setEditing(true)}>Sửa</Button>}>
      <Details>
        {full && <Detail label="Khách">{full.customer_name}{full.business_name ? ` · ${full.business_name}` : ""}</Detail>}
        {full && <Detail label="SĐT khách"><a href={`tel:${full.customer_phone}`} className="-my-3 inline-flex min-h-11 items-center tabular-nums text-brand-700 underline-offset-4 hover:underline sm:my-0 sm:min-h-0">{full.customer_phone}</a></Detail>}
        <Detail label="Người liên hệ tại sự kiện">{pr.contact_person}{pr.contact_phone && <> · <a href={`tel:${pr.contact_phone}`} className="-my-3 inline-flex min-h-11 items-center tabular-nums text-brand-700 underline-offset-4 hover:underline sm:my-0 sm:min-h-0">{pr.contact_phone}</a></>}</Detail>
        <Detail label="Thời gian sự kiện">{fmtRange(pr.event_starts_at, pr.event_ends_at)}</Detail>
        <Detail label="Địa điểm">{pr.venue_name}</Detail>
        <Detail label="Địa chỉ">{pr.venue_address}</Detail>
        <Detail label="Giao hoa">{pr.delivery_starts_at ? fmtRange(pr.delivery_starts_at, pr.delivery_ends_at) : null}</Detail>
        <Detail label="Dựng">{pr.setup_starts_at ? fmtRange(pr.setup_starts_at, pr.setup_ends_at) : null}</Detail>
        <Detail label="Tháo dỡ">{pr.teardown_required ? (pr.teardown_starts_at ? fmtRange(pr.teardown_starts_at, pr.teardown_ends_at) : "Có, chưa xếp giờ") : "Không"}</Detail>
        {full && <Detail label="Báo giá"><Link to={`/admin/su-kien/bao-gia/${full.quotation_id}`} className="text-brand-700 underline-offset-4 hover:underline">Xem báo giá đã chấp nhận →</Link></Detail>}
        <Detail label="Yêu cầu" wide>{pr.requirements}</Detail>
        <Detail label="Ghi chú vận chuyển" wide>{pr.transport_notes}</Detail>
        {full && <Detail label="Ghi chú nội bộ" wide>{full.internal_notes}</Detail>}
        {full && <Detail label="Ghi chú cho khách" wide>{full.customer_notes}</Detail>}
      </Details>
      {full && (
        <Dialog wide open={editing} title="Sửa sự kiện & hậu cần" onClose={() => setEditing(false)}>
          {editing && <LogisticsForm pr={full} onClose={() => setEditing(false)} />}
        </Dialog>
      )}
    </Card>
  );
}

function LogisticsForm({ pr, onClose }: { pr: ProjectAdmin; onClose: () => void }) {
  const refresh = useProjectRefresh(pr.id);
  const init = {
    title: pr.title,
    event_starts_at: toLocalInput(pr.event_starts_at),
    event_ends_at: toLocalInput(pr.event_ends_at),
    venue_name: pr.venue_name ?? "",
    venue_address: pr.venue_address ?? "",
    contact_person: pr.contact_person ?? "",
    contact_phone: pr.contact_phone ?? "",
    requirements: pr.requirements ?? "",
    delivery_starts_at: toLocalInput(pr.delivery_starts_at),
    delivery_ends_at: toLocalInput(pr.delivery_ends_at),
    setup_starts_at: toLocalInput(pr.setup_starts_at),
    setup_ends_at: toLocalInput(pr.setup_ends_at),
    teardown_required: pr.teardown_required,
    teardown_starts_at: toLocalInput(pr.teardown_starts_at),
    teardown_ends_at: toLocalInput(pr.teardown_ends_at),
    transport_notes: pr.transport_notes ?? "",
    internal_notes: pr.internal_notes ?? "",
    customer_notes: pr.customer_notes ?? "",
  };
  const [f, setF] = useState(init);
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const save = useMutation({
    mutationFn: () => {
      // Chỉ gửi trường đã đổi: dự án đã giữ hoa thì backend không cho đổi giờ sự kiện.
      const body: ProjectPatch = {};
      const s = (v: string) => v.trim() || null;
      const dt = ["event_starts_at", "event_ends_at", "delivery_starts_at", "delivery_ends_at", "setup_starts_at", "setup_ends_at", "teardown_starts_at", "teardown_ends_at"] as const;
      const tx = ["venue_name", "venue_address", "contact_person", "contact_phone", "requirements", "transport_notes", "internal_notes", "customer_notes"] as const;
      if (f.title !== init.title) body.title = f.title.trim();
      for (const k of dt) if (f[k] !== init[k]) body[k] = fromLocalInput(f[k]);
      for (const k of tx) if (f[k] !== init[k]) body[k] = s(f[k]);
      if (f.teardown_required !== init.teardown_required) body.teardown_required = f.teardown_required;
      return ev.patchProject(pr.id, body);
    },
    onSuccess: (x) => { refresh(x); onClose(); },
  });
  const dtField = (k: keyof typeof f, label: string, min?: string) => (
    <Field label={label}><input type="datetime-local" value={f[k] as string} min={min || undefined} onChange={(e) => set(k, e.target.value as never)} className={inputCls} /></Field>
  );
  return (
    <form onSubmit={(e: FormEvent) => { e.preventDefault(); save.mutate(); }} className="space-y-5">
      {pr.stock_status === "reserved" && <Notice tone="warn">Dự án đã giữ hoa: muốn đổi giờ sự kiện thì nhả hoa trước, đổi giờ, rồi giữ lại.</Notice>}
      <Field label="Tên dự án"><input required maxLength={200} value={f.title} onChange={(e) => set("title", e.target.value)} className={inputCls} /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        {dtField("event_starts_at", "Sự kiện bắt đầu")}
        {dtField("event_ends_at", "Sự kiện kết thúc", f.event_starts_at)}
        {dtField("delivery_starts_at", "Giao hoa từ")}
        {dtField("delivery_ends_at", "Giao hoa đến", f.delivery_starts_at)}
        {dtField("setup_starts_at", "Dựng từ")}
        {dtField("setup_ends_at", "Dựng xong lúc", f.setup_starts_at)}
      </div>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" checked={f.teardown_required} onChange={(e) => set("teardown_required", e.target.checked)} className="size-5 accent-brand-700" /> Có tháo dỡ sau sự kiện
      </label>
      {f.teardown_required && (
        <div className="grid gap-4 sm:grid-cols-2">
          {dtField("teardown_starts_at", "Tháo dỡ từ", f.event_ends_at)}
          {dtField("teardown_ends_at", "Tháo dỡ xong", f.teardown_starts_at)}
        </div>
      )}
      <p className="text-xs text-muted">Giao phải bắt đầu trước sự kiện, dựng xong trước giờ bắt đầu, tháo dỡ sau khi sự kiện kết thúc. Server kiểm tra lại khi lưu.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Địa điểm"><input maxLength={200} value={f.venue_name} onChange={(e) => set("venue_name", e.target.value)} className={inputCls} /></Field>
        <Field label="Địa chỉ"><input maxLength={500} value={f.venue_address} onChange={(e) => set("venue_address", e.target.value)} className={inputCls} /></Field>
        <Field label="Người liên hệ"><input maxLength={120} value={f.contact_person} onChange={(e) => set("contact_person", e.target.value)} className={inputCls} /></Field>
        <Field label="SĐT liên hệ"><input type="tel" pattern="\+?[0-9 .\-]{8,20}" value={f.contact_phone} onChange={(e) => set("contact_phone", e.target.value)} className={`${inputCls} tabular-nums`} /></Field>
      </div>
      <Field label="Yêu cầu"><textarea maxLength={5000} rows={3} value={f.requirements} onChange={(e) => set("requirements", e.target.value)} className="field min-h-24 py-2" /></Field>
      <Field label="Ghi chú vận chuyển"><textarea maxLength={5000} rows={2} value={f.transport_notes} onChange={(e) => set("transport_notes", e.target.value)} className="field min-h-20 py-2" /></Field>
      <Field label="Ghi chú nội bộ" hint="Thợ không thấy"><textarea maxLength={5000} rows={2} value={f.internal_notes} onChange={(e) => set("internal_notes", e.target.value)} className="field min-h-20 py-2" /></Field>
      <Field label="Ghi chú cho khách"><textarea maxLength={5000} rows={2} value={f.customer_notes} onChange={(e) => set("customer_notes", e.target.value)} className="field min-h-20 py-2" /></Field>
      {save.error && <ErrorBox message={friendlyError(save.error)} />}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose}>Hủy</Button>
        <Button type="submit" loading={save.isPending}>Lưu</Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------- Hoa
function StockCard({ pr, owner }: { pr: ProjectAdmin | ProjectOps; owner: boolean }) {
  const refresh = useProjectRefresh(pr.id);
  const stock = useQuery({ queryKey: ["ev-project-stock", pr.id], queryFn: () => ev.stock(pr.id) });
  const alloc = useQuery({ queryKey: ["ev-project-alloc", pr.id], queryFn: () => ev.allocations(pr.id), enabled: pr.stock_status !== "none" });
  const [reserving, setReserving] = useState(false);
  const [override, setOverride] = useState(false);
  const [note, setNote] = useState("");
  const [releasing, setReleasing] = useState(false);
  const [reason, setReason] = useState("");
  const reserve = useMutation({ mutationFn: () => ev.reserve(pr.id, override, note.trim()), onSuccess: (x) => { refresh(x); setReserving(false); setNote(""); setOverride(false); } });
  const release = useMutation({ mutationFn: () => ev.release(pr.id, reason.trim()), onSuccess: (x) => { refresh(x); setReleasing(false); setReason(""); } });
  const shortList = reserve.error instanceof ApiError && reserve.error.code === "OUT_OF_STOCK"
    ? ((reserve.error.extra.shortages as { name: string; needed: number; available: number }[]) ?? []) : null;
  const nameOf = (fid: number) => stock.data?.lines.find((l) => l.flower_type_id === fid)?.name ?? `Hoa #${fid}`;
  const onlyDeposit = stock.data && stock.data.blockers.length === 1 && stock.data.blockers[0] === "DEPOSIT_REQUIRED";

  return (
    <Card title="Hoa cho dự án" action={<span className={`text-sm ${pr.stock_status === "reserved" ? "font-medium text-sage-700" : "text-muted"}`}>{STOCK_STATUS[pr.stock_status]}</span>}>
      {stock.isPending ? <Loading /> : stock.error ? <ErrorBox message={friendlyError(stock.error)} onRetry={() => stock.refetch()} /> : stock.data.lines.length === 0 ? (
        <p className="text-sm text-muted">Báo giá đã chấp nhận không có dòng hoa có công thức cành, nên dự án không cần giữ hoa.</p>
      ) : (
        <>
          <p className="mb-3 text-sm text-muted">Lô phải còn tươi tới {fmtDateTime(stock.data.deliver_by)}. Giữ theo FEFO, ghi vào sổ kho chung với bán lẻ.</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted [&_th]:pb-2 [&_th]:pr-3 [&_th]:font-normal">
                  <th>Loại hoa</th><th className="text-right">Cần</th><th className="text-right">Đã giữ</th><th className="text-right">Còn thiếu</th><th className="text-right">Tồn tươi</th><th className="text-right">Phải nhập</th>
                </tr>
              </thead>
              <tbody>
                {stock.data.lines.map((l) => (
                  <tr key={l.flower_type_id} className="border-t border-line tabular-nums [&_td]:py-2 [&_td]:pr-3">
                    <td className="font-medium text-ink">{l.name}</td>
                    <td className="text-right">{l.required}</td>
                    <td className="text-right text-sage-700">{l.reserved}</td>
                    <td className="text-right">{l.still_needed}</td>
                    <td className="text-right text-stone-600">{l.available_fresh}</td>
                    <td className={`text-right ${l.shortage > 0 ? "font-medium text-red-700" : "text-stone-500"}`}>{l.shortage || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {stock.data.blockers.length > 0 && pr.stock_status !== "reserved" && (
            <ul className="mt-3 space-y-1 text-sm text-amber-800">
              {stock.data.blockers.map((b) => <li key={b}>• {blockerLabel(b)}</li>)}
            </ul>
          )}
          {owner && (
            <div className="mt-4 flex flex-wrap gap-2">
              {pr.stock_status !== "reserved" && (stock.data.can_reserve || onlyDeposit) && (
                <Button onClick={() => { setOverride(!stock.data.can_reserve); setReserving(true); }}>Giữ hoa</Button>
              )}
              {pr.stock_status === "reserved" && !["delivering", "setup", "teardown", "completed", "cancelled"].includes(pr.status) && (
                <Button variant="secondary" onClick={() => setReleasing(true)}>Nhả hoa</Button>
              )}
            </div>
          )}
        </>
      )}
      {pr.stock_status !== "none" && alloc.data && alloc.data.length > 0 && (
        <details className="mt-4 rounded-lg border border-line px-3">
          <summary className="flex min-h-11 cursor-pointer items-center text-sm font-medium text-ink">Lô đã phân bổ ({alloc.data.length})</summary>
          <ul className="divide-y divide-line pb-2 text-sm">
            {alloc.data.map((a) => (
              <li key={a.id} className="flex justify-between gap-3 py-2">
                <span>{nameOf(a.flower_type_id)} · <Link to="/admin/kho" className="-my-3 inline-flex min-h-11 items-center tabular-nums text-brand-700 underline-offset-4 hover:underline sm:my-0 sm:min-h-0">lô #{a.batch_id}</Link></span>
                <span className="tabular-nums">{a.quantity} cành</span>
              </li>
            ))}
          </ul>
        </details>
      )}
      <ConfirmDialog open={reserving} title="Giữ hoa cho dự án?" confirmLabel="Giữ hoa" busy={reserve.isPending}
        error={reserve.error && !shortList ? friendlyError(reserve.error) : null} onConfirm={() => reserve.mutate()} onClose={() => { setReserving(false); reserve.reset(); }}>
        <p>Hệ thống trừ hoa khỏi kho bán lẻ theo FEFO. Thiếu một loại thì không giữ gì cả.</p>
        {shortList && (
          <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-800">
            <p className="font-medium">Kho chưa đủ hoa còn tươi tới ngày sự kiện:</p>
            <ul className="mt-1 list-disc pl-5">{shortList.map((s) => <li key={s.name}>{s.name}: cần {s.needed}, còn {s.available}</li>)}</ul>
            <p className="mt-1">Nhập thêm lô ở trang Kho rồi thử lại.</p>
          </div>
        )}
        {(override || onlyDeposit) && (
          <label className="flex min-h-11 items-center gap-3">
            <input type="checkbox" checked={override} onChange={(e) => setOverride(e.target.checked)} className="size-5 accent-brand-700" />
            Giữ dù khách chưa đủ cọc (được ghi vào lịch sử)
          </label>
        )}
        <label className="block space-y-1.5">
          <span className="font-medium text-stone-700">Ghi chú (tùy chọn)</span>
          <input maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
        </label>
      </ConfirmDialog>
      <ConfirmDialog open={releasing} title="Nhả hoa về kho?" confirmLabel="Nhả hoa" danger busy={release.isPending}
        error={release.error ? friendlyError(release.error) : null} onConfirm={() => reason.trim() && release.mutate()} onClose={() => { setReleasing(false); release.reset(); }}>
        <p>Số cành đã giữ được trả về đúng các lô cũ và bán lẻ dùng lại được.</p>
        <label className="block space-y-1.5">
          <span className="font-medium text-stone-700">Lý do</span>
          <input required maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} placeholder="vd. Khách dời ngày" />
        </label>
      </ConfirmDialog>
    </Card>
  );
}

// ---------------------------------------------------------------- Phân công
function AssignmentsCard({ pr, owner }: { pr: ProjectAdmin | ProjectOps; owner: boolean }) {
  const refresh = useProjectRefresh(pr.id);
  const { staff, name } = useStaffNames();
  const [adding, setAdding] = useState(false);
  const [removing, setRemoving] = useState<number | null>(null);
  const defStart = toLocalInput(pr.setup_starts_at ?? pr.delivery_starts_at ?? pr.event_starts_at);
  const defEnd = toLocalInput(pr.setup_ends_at ?? pr.event_ends_at ?? null);
  const [f, setF] = useState({ staff_id: "", role: "Dựng hoa", starts_at: defStart, ends_at: defEnd, note: "" });
  const add = useMutation({
    mutationFn: () => ev.assign(pr.id, { staff_id: +f.staff_id, role: f.role.trim(), starts_at: fromLocalInput(f.starts_at)!, ends_at: fromLocalInput(f.ends_at)!, note: f.note.trim() || null }),
    onSuccess: () => { refresh(); setAdding(false); setF({ ...f, staff_id: "", note: "" }); },
  });
  const remove = useMutation({ mutationFn: (aid: number) => ev.unassign(pr.id, aid), onSuccess: () => { refresh(); setRemoving(null); } });
  const conflicts = add.error instanceof ApiError && add.error.code === "STAFF_CONFLICT"
    ? ((add.error.extra.conflicts as { project: string; starts_at: string; ends_at: string }[]) ?? []) : null;
  const windowErr = f.starts_at && f.ends_at && f.ends_at <= f.starts_at ? "Giờ kết thúc phải sau giờ bắt đầu." : null;
  const closed = pr.status === "completed" || pr.status === "cancelled";
  const sorted = [...pr.assignments].sort((a, b) => a.starts_at.localeCompare(b.starts_at));

  return (
    <Card title="Nhân viên" action={owner && !closed && <Button variant="ghost" onClick={() => setAdding(true)}>+ Phân công</Button>}>
      {sorted.length === 0 ? <p className="text-sm text-muted">Chưa phân công ai.</p> : (
        <ul className="divide-y divide-line">
          {sorted.map((a) => (
            <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div>
                <p className="font-medium text-ink">{owner ? name(a.staff_id) : `Nhân viên #${a.staff_id}`} <span className="font-normal text-muted">· {a.role}</span></p>
                <p className="text-sm tabular-nums text-stone-600">{fmtRange(a.starts_at, a.ends_at)}</p>
                {a.note && <p className="text-xs text-muted">{a.note}</p>}
              </div>
              {owner && !closed && <button type="button" onClick={() => setRemoving(a.id)} className="min-h-11 rounded-md px-2.5 text-xs font-medium text-red-700 hover:bg-red-50">Bỏ phân công</button>}
            </li>
          ))}
        </ul>
      )}
      <Dialog open={adding} title="Phân công nhân viên" onClose={() => { setAdding(false); add.reset(); }}>
        <form onSubmit={(e) => { e.preventDefault(); if (!windowErr) add.mutate(); }} className="space-y-4">
          <Field label="Nhân viên">
            <select required value={f.staff_id} onChange={(e) => setF({ ...f, staff_id: e.target.value })} className={inputCls}>
              <option value="">Chọn người</option>
              {staff.filter((s) => s.is_active).map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
            </select>
          </Field>
          <Field label="Việc" hint="vd. Dựng hoa, Giao hàng, Tháo dỡ, Trưởng nhóm"><input required maxLength={60} value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} className={inputCls} /></Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Từ"><input type="datetime-local" required value={f.starts_at} onChange={(e) => setF({ ...f, starts_at: e.target.value })} className={inputCls} /></Field>
            <Field label="Đến" error={windowErr}><input type="datetime-local" required value={f.ends_at} min={f.starts_at || undefined} onChange={(e) => setF({ ...f, ends_at: e.target.value })} className={inputCls} /></Field>
          </div>
          <Field label="Ghi chú"><input maxLength={300} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} className={inputCls} /></Field>
          {conflicts ? (
            <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <p className="font-medium">Người này đã có lịch trùng giờ:</p>
              <ul className="mt-1 list-disc pl-5">{conflicts.map((c, i) => <li key={i}>Dự án {c.project}: {fmtRange(c.starts_at, c.ends_at)}</li>)}</ul>
              <p className="mt-1">Đổi khung giờ hoặc chọn người khác.</p>
            </div>
          ) : add.error && <ErrorBox message={friendlyError(add.error)} />}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => { setAdding(false); add.reset(); }}>Hủy</Button>
            <Button type="submit" loading={add.isPending}>Phân công</Button>
          </div>
        </form>
      </Dialog>
      <ConfirmDialog open={removing !== null} title="Bỏ phân công?" confirmLabel="Bỏ phân công" danger busy={remove.isPending}
        error={remove.error ? friendlyError(remove.error) : null} onConfirm={() => removing && remove.mutate(removing)} onClose={() => { setRemoving(null); remove.reset(); }}>
        <p>Khung giờ này của nhân viên sẽ được giải phóng. Việc bỏ phân công được ghi vào lịch sử dự án.</p>
      </ConfirmDialog>
    </Card>
  );
}

// ---------------------------------------------------------------- Thanh toán
function PaymentCard({ pr }: { pr: ProjectAdmin }) {
  const refresh = useProjectRefresh(pr.id);
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ kind: "deposit" as PaymentKind, amount: "", method: "bank_transfer" as PaymentMethod, reference: "", received_at: "", note: "" });
  const pay = useMutation({
    mutationFn: () => ev.pay(pr.id, { kind: f.kind, amount: Math.round(+f.amount), method: f.method, reference: f.reference.trim() || null, received_at: fromLocalInput(f.received_at), note: f.note.trim() || null }),
    onSuccess: (x) => { refresh(x); setOpen(false); setF({ ...f, amount: "", reference: "", note: "", received_at: "" }); },
  });
  const depositLeft = Math.max(0, pr.deposit_required - pr.amount_paid);
  const openWith = (kind: PaymentKind) => {
    setF({ ...f, kind, amount: String(kind === "deposit" ? depositLeft || "" : kind === "balance" ? pr.balance_due || "" : "") });
    pay.reset();
    setOpen(true);
  };
  const closed = pr.status === "cancelled";
  return (
    <Card title="Thanh toán" action={<Badge tone={PAYMENT_STATE[pr.payment_state].tone}>{PAYMENT_STATE[pr.payment_state].label}</Badge>}>
      <dl className="space-y-2 text-sm">
        <div className="flex justify-between gap-3"><dt className="text-muted">Tổng theo báo giá</dt><dd className="font-medium tabular-nums text-ink">{money(pr.total_amount)}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-muted">Cọc yêu cầu</dt><dd className="tabular-nums">{money(pr.deposit_required)}</dd></div>
        <div className="flex justify-between gap-3"><dt className="text-muted">Đã thu (sau hoàn)</dt><dd className="tabular-nums text-sage-700">{money(pr.amount_paid)}</dd></div>
        <div className="flex justify-between gap-3 border-t border-line pt-2 text-base"><dt className="font-medium">Còn phải thu</dt><dd className="font-medium tabular-nums">{money(pr.balance_due)}</dd></div>
      </dl>
      {!closed && (
        <div className="mt-4 flex flex-wrap gap-2">
          {depositLeft > 0 && <Button variant="secondary" onClick={() => openWith("deposit")}>Ghi nhận cọc</Button>}
          {pr.balance_due > 0 && <Button variant="secondary" onClick={() => openWith("balance")}>Ghi nhận tất toán</Button>}
          {pr.amount_paid > 0 && <Button variant="ghost" onClick={() => openWith("refund")}>Hoàn tiền</Button>}
        </div>
      )}
      <h3 className="mt-5 text-sm font-medium text-ink">Các khoản đã ghi</h3>
      {pr.payments.length === 0 ? <p className="mt-1 text-sm text-muted">Chưa có khoản nào.</p> : (
        <ul className="mt-1 divide-y divide-line text-sm">
          {[...pr.payments].sort((a, b) => b.received_at.localeCompare(a.received_at)).map((p) => (
            <li key={p.id} className="flex items-start justify-between gap-3 py-2">
              <span>
                <span className="font-medium text-ink">{PAYMENT_KIND[p.kind]}</span> · {PAYMENT_METHOD[p.method as PaymentMethod] ?? p.method}
                <span className="block text-xs text-muted">{fmtDateTime(p.received_at)}{p.reference ? ` · Mã ${p.reference}` : ""}</span>
                {p.note && <span className="block text-xs text-stone-600">{p.note}</span>}
              </span>
              <span className={`shrink-0 font-medium tabular-nums ${p.kind === "refund" ? "text-red-700" : "text-ink"}`}>{p.kind === "refund" ? "−" : ""}{money(p.amount)}</span>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-3 text-xs text-muted">Thanh toán sự kiện do chủ shop ghi nhận tay (chuyển khoản, tiền mặt…), không đi qua cổng online.</p>
      <Dialog open={open} title={`Ghi nhận ${PAYMENT_KIND[f.kind].toLowerCase()}`} onClose={() => setOpen(false)}>
        <form onSubmit={(e) => { e.preventDefault(); if (+f.amount > 0) pay.mutate(); }} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Loại">
              <select value={f.kind} onChange={(e) => setF({ ...f, kind: e.target.value as PaymentKind })} className={inputCls}>
                {(Object.keys(PAYMENT_KIND) as PaymentKind[]).map((k) => <option key={k} value={k}>{PAYMENT_KIND[k]}</option>)}
              </select>
            </Field>
            <Field label="Số tiền (đ)" hint={+f.amount > 0 ? money(+f.amount) : undefined}><input type="number" required min={1} step={1} value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} className={`${inputCls} tabular-nums`} /></Field>
            <Field label="Hình thức">
              <select value={f.method} onChange={(e) => setF({ ...f, method: e.target.value as PaymentMethod })} className={inputCls}>
                {(Object.keys(PAYMENT_METHOD) as PaymentMethod[]).map((k) => <option key={k} value={k}>{PAYMENT_METHOD[k]}</option>)}
              </select>
            </Field>
            <Field label="Mã giao dịch"><input maxLength={100} value={f.reference} onChange={(e) => setF({ ...f, reference: e.target.value })} className={inputCls} /></Field>
            <Field label="Nhận lúc" hint="Để trống: bây giờ"><input type="datetime-local" value={f.received_at} onChange={(e) => setF({ ...f, received_at: e.target.value })} className={inputCls} /></Field>
            <Field label="Ghi chú"><input maxLength={500} value={f.note} onChange={(e) => setF({ ...f, note: e.target.value })} className={inputCls} /></Field>
          </div>
          {pay.error && <ErrorBox message={friendlyError(pay.error)} />}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>Hủy</Button>
            <Button type="submit" loading={pay.isPending}>Ghi nhận</Button>
          </div>
        </form>
      </Dialog>
    </Card>
  );
}

function HistoryCard({ id }: { id: number }) {
  const qc = useQueryClient();
  const { name } = useStaffNames();
  const history = useQuery({ queryKey: ["ev-project-history", id], queryFn: () => ev.projectHistory(id) });
  const [note, setNote] = useState("");
  const add = useMutation({ mutationFn: () => ev.projectNote(id, note.trim()), onSuccess: () => { qc.invalidateQueries({ queryKey: ["ev-project-history", id] }); setNote(""); } });
  return (
    <Card title="Ghi chú nội bộ & lịch sử">
      <form onSubmit={(e) => { e.preventDefault(); if (note.trim()) add.mutate(); }} className="mb-5 space-y-2">
        <textarea aria-label="Ghi chú nội bộ" rows={2} maxLength={5000} value={note} onChange={(e) => setNote(e.target.value)} className="field min-h-20 py-2" placeholder="Ghi chú cho đội, khách không thấy" />
        {add.error && <ErrorBox message={friendlyError(add.error)} />}
        <Button type="submit" variant="secondary" disabled={!note.trim()} loading={add.isPending}>Lưu ghi chú</Button>
      </form>
      {history.isPending ? <Loading /> : history.error ? <ErrorBox message={friendlyError(history.error)} /> : (
        <Timeline items={history.data} staffName={name} statusLabel={(s) => PROJECT_STATUS[s as ProjectStatus]?.label ?? s} />
      )}
    </Card>
  );
}
