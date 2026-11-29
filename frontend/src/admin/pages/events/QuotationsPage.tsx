import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { LINE_KIND_LABEL, type LineKind, type QuotationStatus } from "../../../api/events";
import { TrashIcon } from "../../../components/icons";
import { QuotationDocument } from "../../../components/QuotationDocument";
import { Button, ErrorBox, Loading } from "../../../components/ui";
import { friendlyError } from "../../../lib/errors";
import { money } from "../../../lib/format";
import { useTitle } from "../../../lib/title";
import { admin } from "../../api";
import { ev, QUOTATION_STATUS, type LineInput, type Quotation, type QuotationSummary, type Version, type VersionHeader } from "../../eventsApi";
import { Card, ConfirmDialog, DataTable, Dialog, Field, FilterSelect, Notice, PageTitle, Toolbar, inputCls, type Column } from "../../ui";
import { Badge, Crumbs, ServerPager, fmtDate, fmtDateTime, fromLocalInput, numOrNull, toLocalInput, useCategories, useDebounced } from "./shared";

const LIMIT = 20;
type Preset = "all" | "draft" | "waiting" | "accepted" | "closed";
const PRESET: Record<Preset, QuotationStatus[] | undefined> = {
  all: undefined,
  draft: ["draft"],
  waiting: ["sent", "viewed"],
  accepted: ["accepted"],
  closed: ["rejected", "expired", "revised"],
};

export function QuotationStatusBadge({ s }: { s: QuotationStatus }) {
  return <Badge tone={QUOTATION_STATUS[s].tone}>{QUOTATION_STATUS[s].label}</Badge>;
}

export function EventQuotationsPage() {
  const navigate = useNavigate();
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim());
  const [preset, setPreset] = useState<Preset>("all");
  const [sort, setSort] = useState<"-created_at" | "event_starts_at">("-created_at");
  const [offset, setOffset] = useState(0);
  const [creating, setCreating] = useState(false);
  const list = useQuery({
    queryKey: ["ev-quotations", { q, preset, sort }, offset],
    queryFn: () => ev.quotations({ q, status: PRESET[preset], sort, limit: LIMIT, offset }),
    placeholderData: (prev) => prev,
  });
  const columns: Column<QuotationSummary>[] = [
    { key: "num", label: "Số", primary: true, render: (x) => <span className="tabular-nums">{x.number}</span> },
    { key: "who", label: "Khách", render: (x) => x.customer_name },
    { key: "event", label: "Sự kiện", render: (x) => x.event_title ?? "—" },
    { key: "date", label: "Ngày sự kiện", render: (x) => <span className="tabular-nums">{x.event_starts_at ? fmtDateTime(x.event_starts_at) : "—"}</span> },
    { key: "total", label: "Tổng", align: "right", render: (x) => money(x.total) },
    { key: "ver", label: "Bản", align: "right", render: (x) => x.current_version },
    { key: "status", label: "Trạng thái", render: (x) => <QuotationStatusBadge s={x.status} /> },
    { key: "valid", label: "Hiệu lực đến", render: (x) => <span className="tabular-nums">{fmtDate(x.valid_until)}</span> },
    { key: "created", label: "Tạo lúc", render: (x) => <span className="text-xs text-stone-600">{fmtDateTime(x.created_at)}</span> },
  ];
  const reset = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setOffset(0); };
  return (
    <div className="space-y-6">
      <div>
        <Crumbs items={[{ to: "/admin/su-kien", label: "Sự kiện" }, { label: "Báo giá" }]} />
        <PageTitle sub="Mỗi lần sửa sau khi gửi là một phiên bản mới; bản cũ giữ nguyên nội dung" action={<Button onClick={() => setCreating(true)}>Báo giá độc lập</Button>}>
          Báo giá
        </PageTitle>
      </div>
      <Card>
        <Toolbar search={search} onSearch={reset(setSearch)} placeholder="Tìm số báo giá, tên khách…">
          <FilterSelect<Preset> label="Trạng thái" value={preset} onChange={reset(setPreset)}
            options={[{ value: "all", label: "Tất cả" }, { value: "draft", label: "Nháp" }, { value: "waiting", label: "Chờ khách phản hồi" }, { value: "accepted", label: "Đã chấp nhận" }, { value: "closed", label: "Từ chối / hết hạn" }]} />
          <FilterSelect<"-created_at" | "event_starts_at"> label="Sắp xếp" value={sort} onChange={reset(setSort)}
            options={[{ value: "-created_at", label: "Mới tạo trước" }, { value: "event_starts_at", label: "Sự kiện gần nhất" }]} />
        </Toolbar>
        {list.isPending ? <Loading /> : list.error ? <ErrorBox message={friendlyError(list.error)} onRetry={() => list.refetch()} /> : (
          <>
            <DataTable rows={list.data.items} columns={columns} rowKey={(x) => x.id} pageSize={LIMIT} onRowClick={(x) => navigate(`/admin/su-kien/bao-gia/${x.id}`)}
              empty={q || preset !== "all" ? "Không có báo giá nào khớp bộ lọc." : "Chưa có báo giá. Tạo từ một yêu cầu tư vấn, hoặc bấm \"Báo giá độc lập\"."} />
            <ServerPager total={list.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
          </>
        )}
      </Card>
      <Dialog open={creating} title="Báo giá độc lập" onClose={() => setCreating(false)}>
        {creating && <StandaloneForm onCancel={() => setCreating(false)} onDone={(qt) => navigate(`/admin/su-kien/bao-gia/${qt.id}`)} />}
      </Dialog>
    </div>
  );
}

function StandaloneForm({ onCancel, onDone }: { onCancel: () => void; onDone: (q: Quotation) => void }) {
  const qc = useQueryClient();
  const packages = useQuery({ queryKey: ["ev-packages", { active: true }], queryFn: () => ev.packages({ is_active: true }) });
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [title, setTitle] = useState("");
  const [pkg, setPkg] = useState("");
  const create = useMutation({
    mutationFn: () => ev.createQuotation({ customer_name: name.trim(), customer_phone: phone.trim(), event_title: title.trim() || null, package_id: pkg ? +pkg : null }),
    onSuccess: (q) => { qc.invalidateQueries({ queryKey: ["ev-quotations"] }); onDone(q); },
  });
  return (
    <form onSubmit={(e) => { e.preventDefault(); create.mutate(); }} className="space-y-4">
      <p className="text-sm text-muted">Dùng khi khách không gửi yêu cầu qua website. Nếu đã có yêu cầu, hãy tạo báo giá từ trang yêu cầu để giữ liên kết.</p>
      <Field label="Tên khách"><input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
      <Field label="Số điện thoại"><input required type="tel" pattern="\+?[0-9 .\-]{8,20}" value={phone} onChange={(e) => setPhone(e.target.value)} className={`${inputCls} tabular-nums`} /></Field>
      <Field label="Tên sự kiện"><input maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} /></Field>
      <Field label="Khởi tạo dòng từ gói (tùy chọn)">
        <select value={pkg} onChange={(e) => setPkg(e.target.value)} className={inputCls}>
          <option value="">Không dùng gói</option>
          {packages.data?.items.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </Field>
      {create.error && <ErrorBox message={friendlyError(create.error)} />}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Hủy</Button>
        <Button type="submit" loading={create.isPending}>Tạo báo giá nháp</Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------- Chi tiết / soạn
export function EventQuotationDetailPage() {
  const id = Number(useParams().id);
  const qt = useQuery({ queryKey: ["ev-quotation", id], queryFn: () => ev.quotation(id) });
  const [picked, setPicked] = useState<number | null>(null);
  useTitle(qt.data ? `Báo giá ${qt.data.number}` : "Báo giá");
  if (qt.isPending) return <Loading />;
  if (qt.error) return <ErrorBox message={friendlyError(qt.error)} onRetry={() => qt.refetch()} />;
  const q = qt.data;
  const versions = [...q.versions].sort((a, b) => b.version - a.version);
  const current = versions.find((v) => v.version === q.current_version) ?? versions[0];
  const shown = versions.find((v) => v.version === picked) ?? current;
  const isCurrent = shown.version === current.version;

  return (
    <div className="space-y-6">
      <div>
        <Crumbs items={[{ to: "/admin/su-kien", label: "Sự kiện" }, { to: "/admin/su-kien/bao-gia", label: "Báo giá" }, { label: q.number }]} />
        <PageTitle sub={<span className="flex flex-wrap items-center gap-2"><QuotationStatusBadge s={current.status} /><span>{current.customer_name} · tạo {fmtDateTime(q.created_at)}</span></span>}>
          {q.number}
        </PageTitle>
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
          {q.inquiry_id && <Link to={`/admin/su-kien/yeu-cau/${q.inquiry_id}`} className="inline-flex min-h-11 items-center text-brand-700 underline-offset-4 hover:underline">Xem yêu cầu gốc →</Link>}
          {q.project_id && <Link to={`/admin/su-kien/du-an/${q.project_id}`} className="inline-flex min-h-11 items-center font-medium text-brand-700 underline-offset-4 hover:underline">Mở dự án →</Link>}
        </div>
      </div>

      {versions.length > 1 && (
        <div role="tablist" aria-label="Phiên bản" className="flex flex-wrap gap-2">
          {versions.map((v) => (
            <button key={v.version} type="button" role="tab" aria-selected={v.version === shown.version} onClick={() => setPicked(v.version)}
              className={`min-h-11 rounded-full border px-4 text-sm transition ${v.version === shown.version ? "border-brand-700 bg-brand-50 font-medium text-brand-800" : "border-line text-stone-600 hover:border-stone-400"}`}>
              Bản {v.version} · {QUOTATION_STATUS[v.status].label}
            </button>
          ))}
        </div>
      )}

      {isCurrent && shown.status === "draft" ? (
        <DraftEditor key={`${shown.id}-${shown.created_at}`} q={q} v={shown} />
      ) : (
        <LockedVersion q={q} v={shown} isCurrent={isCurrent} />
      )}
    </div>
  );
}

/** Bản đã gửi / đã quyết định: chỉ xem, cộng các thao tác theo vòng đời. */
function LockedVersion({ q, v, isCurrent }: { q: Quotation; v: Version; isCurrent: boolean }) {
  const qc = useQueryClient();
  const [decide, setDecide] = useState<"accept" | "reject" | null>(null);
  const [note, setNote] = useState("");
  const [converting, setConverting] = useState(false);
  const [copied, setCopied] = useState(false);
  const set = (x: Quotation) => {
    qc.setQueryData(["ev-quotation", q.id], x);
    qc.invalidateQueries({ queryKey: ["ev-quotations"] });
    qc.invalidateQueries({ queryKey: ["ev-inquiry-history"] });
  };
  const revise = useMutation({ mutationFn: () => ev.reviseQuotation(q.id), onSuccess: set });
  const decision = useMutation({
    mutationFn: () => (decide === "accept" ? ev.acceptQuotation(q.id, note.trim()) : ev.rejectQuotation(q.id, note.trim())),
    onSuccess: (x) => { set(x); setDecide(null); setNote(""); },
  });
  const link = v.public_token ? `${window.location.origin}/bao-gia/${v.public_token}` : null;
  const waiting = isCurrent && (v.status === "sent" || v.status === "viewed");
  const canRevise = isCurrent && ["sent", "viewed", "rejected", "expired"].includes(v.status);

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
      <div className="space-y-3">
        {!isCurrent && <Notice tone="warn">Đây là bản {v.version} cũ, giữ nguyên nội dung như lúc gửi. Bản hiện hành là bản {q.current_version}.</Notice>}
        <QuotationDocument number={q.number} v={v} lines={v.lines} />
      </div>
      <div className="space-y-6 lg:sticky lg:top-6">
        <Card title="Vòng đời">
          <dl className="space-y-2 text-sm">
            <div className="flex justify-between gap-3"><dt className="text-muted">Gửi lúc</dt><dd>{fmtDateTime(v.sent_at)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Khách mở</dt><dd>{fmtDateTime(v.viewed_at)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Quyết định</dt><dd>{fmtDateTime(v.decided_at)}</dd></div>
            <div className="flex justify-between gap-3"><dt className="text-muted">Hiệu lực đến</dt><dd>{fmtDate(v.valid_until)}</dd></div>
          </dl>
          {v.decision_note && <p className="mt-3 rounded-lg bg-paper px-3 py-2 text-sm text-stone-700">“{v.decision_note}”</p>}
          {v.internal_notes && <p className="mt-3 text-sm text-stone-600"><span className="font-medium text-ink">Ghi chú nội bộ: </span>{v.internal_notes}</p>}
        </Card>
        {link && isCurrent && waiting && (
          <Card title="Link cho khách">
            <p className="break-all rounded-lg bg-paper px-3 py-2 text-xs text-stone-700">{link}</p>
            <Button variant="secondary" className="mt-3 w-full" onClick={() => navigator.clipboard.writeText(link).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1600); })}>{copied ? "Đã chép" : "Chép link"}</Button>
            <p className="mt-2 text-xs text-muted">Gửi link qua Zalo / email. Khách xem và chấp nhận hoặc từ chối ngay trên link. Đừng tự mở link: lần mở đầu tiên được tính là khách đã xem.</p>
          </Card>
        )}
        <Card title="Thao tác">
          <div className="space-y-2">
            {waiting && (
              <>
                <Button className="w-full" onClick={() => setDecide("accept")}>Ghi nhận khách chấp nhận</Button>
                <Button variant="secondary" className="w-full" onClick={() => setDecide("reject")}>Ghi nhận khách từ chối</Button>
              </>
            )}
            {canRevise && <Button variant="secondary" className="w-full" loading={revise.isPending} onClick={() => revise.mutate()}>Tạo bản sửa đổi</Button>}
            {isCurrent && v.status === "accepted" && !q.project_id && <Button className="w-full" onClick={() => setConverting(true)}>Chuyển thành dự án</Button>}
            {q.project_id && <Link to={`/admin/su-kien/du-an/${q.project_id}`} className="inline-flex min-h-12 w-full items-center justify-center rounded-md bg-brand-700 px-5 font-medium text-white hover:bg-brand-800">Mở dự án</Link>}
            {!waiting && !canRevise && !(v.status === "accepted") && <p className="text-sm text-muted">Không có thao tác cho bản này.</p>}
            {revise.error && <ErrorBox message={friendlyError(revise.error)} />}
          </div>
          {canRevise && <p className="mt-3 text-xs text-muted">Bản sửa đổi chép nội dung bản này thành nháp mới. Bản cũ chuyển "đã thay" và link cũ không chấp nhận được nữa.</p>}
        </Card>
      </div>
      <ConfirmDialog open={decide !== null} title={decide === "accept" ? "Khách chấp nhận báo giá?" : "Khách từ chối báo giá?"} confirmLabel={decide === "accept" ? "Ghi nhận chấp nhận" : "Ghi nhận từ chối"}
        danger={decide === "reject"} busy={decision.isPending} error={decision.error ? friendlyError(decision.error) : null}
        onConfirm={() => decision.mutate()} onClose={() => { setDecide(null); decision.reset(); }}>
        <p>Dùng khi khách trả lời qua điện thoại / Zalo thay vì bấm trên link. {decide === "accept" ? "Báo giá được chấp nhận thì không sửa đổi được nữa." : ""}</p>
        <label className="block space-y-1.5">
          <span className="font-medium text-stone-700">Ghi chú (tùy chọn)</span>
          <input maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
        </label>
      </ConfirmDialog>
      <Dialog open={converting} title="Chuyển thành dự án" onClose={() => setConverting(false)}>
        {converting && <ConvertForm q={q} v={v} onCancel={() => setConverting(false)} />}
      </Dialog>
    </div>
  );
}

function ConvertForm({ q, v, onCancel }: { q: Quotation; v: Version; onCancel: () => void }) {
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [title, setTitle] = useState(v.event_title ?? "");
  const [person, setPerson] = useState(v.customer_name);
  const [phone, setPhone] = useState(v.customer_phone);
  const [teardown, setTeardown] = useState(v.lines.some((l) => l.kind === "teardown"));
  const convert = useMutation({
    mutationFn: () => ev.convertQuotation(q.id, { title: title.trim() || null, contact_person: person.trim() || null, contact_phone: phone.trim() || null, teardown_required: teardown }),
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ["ev-quotation", q.id] });
      qc.invalidateQueries({ queryKey: ["ev-projects"] });
      navigate(`/admin/su-kien/du-an/${p.id}`);
    },
  });
  return (
    <form onSubmit={(e: FormEvent) => { e.preventDefault(); convert.mutate(); }} className="space-y-4">
      <p className="text-sm text-muted">Chỉ chuyển khi đã xác nhận shop còn nhận được lịch này. Dự án tạo xong chưa giữ hoa; giữ hoa ở trang dự án khi đủ cọc và trong 7 ngày trước sự kiện.</p>
      <Field label="Tên dự án"><input maxLength={200} value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} placeholder="Để trống dùng tên sự kiện" /></Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Người liên hệ tại sự kiện"><input maxLength={120} value={person} onChange={(e) => setPerson(e.target.value)} className={inputCls} /></Field>
        <Field label="SĐT liên hệ"><input type="tel" pattern="\+?[0-9 .\-]{8,20}" value={phone} onChange={(e) => setPhone(e.target.value)} className={`${inputCls} tabular-nums`} /></Field>
      </div>
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" checked={teardown} onChange={(e) => setTeardown(e.target.checked)} className="size-5 accent-brand-700" />
        Có tháo dỡ sau sự kiện
      </label>
      {convert.error && <ErrorBox message={friendlyError(convert.error)} />}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Hủy</Button>
        <Button type="submit" loading={convert.isPending}>Tạo dự án</Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------- Soạn bản nháp
type Row = LineInput & { key: number };
let rk = 0;
const lineToRow = (l: LineInput): Row => ({ ...l, key: ++rk });
const KINDS = Object.keys(LINE_KIND_LABEL) as LineKind[];

const headerOf = (v: Version) => ({
    customer_name: v.customer_name,
    customer_phone: v.customer_phone,
    customer_email: v.customer_email ?? "",
    business_name: v.business_name ?? "",
    event_title: v.event_title ?? "",
    category_id: v.category_id ? String(v.category_id) : "",
    event_starts_at: toLocalInput(v.event_starts_at),
    event_ends_at: toLocalInput(v.event_ends_at),
    venue_name: v.venue_name ?? "",
    venue_address: v.venue_address ?? "",
    discount_amount: String(v.discount_amount),
    tax_pct: String(v.tax_pct),
    deposit_pct: String(v.deposit_pct),
    payment_terms: v.payment_terms ?? "",
    valid_until: v.valid_until ?? "",
    conditions: v.conditions ?? "",
    customer_notes: v.customer_notes ?? "",
    internal_notes: v.internal_notes ?? "",
  });
const rowsOf = (v: Version) => v.lines.map((l) =>
    lineToRow({ kind: l.kind, description: l.description, area: l.area, service_id: l.service_id, template_id: l.template_id, quantity: l.quantity, unit_label: l.unit_label, unit_price: l.unit_price, note: l.note, flowers: l.flowers.map((f) => ({ ...f })) }),
  );

function DraftEditor({ q, v }: { q: Quotation; v: Version }) {
  const qc = useQueryClient();
  const cats = useCategories();
  const flowers = useQuery({ queryKey: ["flower-types"], queryFn: admin.flowerTypes });
  const templates = useQuery({ queryKey: ["templates"], queryFn: admin.templates });
  const services = useQuery({ queryKey: ["ev-services", { active: true }], queryFn: () => ev.services({ is_active: true }) });
  const initialHeader = headerOf(v);
  const [h, setH] = useState(initialHeader);
  const [rows, setRows] = useState<Row[]>(() => rowsOf(v));
  const [dirtyLines, setDirtyLines] = useState(false);
  const [preview, setPreview] = useState(false);
  const [sending, setSending] = useState(false);
  const [validUntil, setValidUntil] = useState("");
  const setF = (k: keyof typeof h, val: string) => setH((x) => ({ ...x, [k]: val }));
  const dirtyHeader = JSON.stringify(h) !== JSON.stringify(initialHeader);
  const dirty = dirtyHeader || dirtyLines;
  const setRow = (k: number, patch: Partial<Row>) => { setRows((xs) => xs.map((x) => (x.key === k ? { ...x, ...patch } : x))); setDirtyLines(true); };
  const rowsErr = rows.find((r) => !r.description.trim() || r.quantity < 1 || r.unit_price < 0) ? "Mỗi dòng cần mô tả, số lượng ≥ 1 và đơn giá ≥ 0." : null;
  const windowErr = h.event_starts_at && h.event_ends_at && h.event_ends_at <= h.event_starts_at ? "Giờ kết thúc phải sau giờ bắt đầu." : null;
  const draftSubtotal = rows.reduce((s, r) => s + r.quantity * r.unit_price, 0);

  const save = useMutation({
    mutationFn: async () => {
      let out: Quotation | undefined;
      const patchHeader = async () => {
        if (!dirtyHeader) return;
        const s = (x: string) => x.trim() || null;
        const body: VersionHeader = {
          customer_name: h.customer_name.trim(),
          customer_phone: h.customer_phone.trim(),
          customer_email: s(h.customer_email),
          business_name: s(h.business_name),
          event_title: s(h.event_title),
          category_id: h.category_id ? +h.category_id : null,
          event_starts_at: fromLocalInput(h.event_starts_at),
          event_ends_at: fromLocalInput(h.event_ends_at),
          venue_name: s(h.venue_name),
          venue_address: s(h.venue_address),
          discount_amount: numOrNull(h.discount_amount) ?? 0,
          tax_pct: Math.min(20, Math.max(0, +h.tax_pct || 0)),
          deposit_pct: Math.min(100, Math.max(0, +h.deposit_pct || 0)),
          payment_terms: s(h.payment_terms),
          valid_until: h.valid_until || null,
          conditions: s(h.conditions),
          customer_notes: s(h.customer_notes),
          internal_notes: s(h.internal_notes),
        };
        out = await ev.patchQuotation(q.id, body);
      };
      const putLines = async () => {
        if (!dirtyLines) return;
        out = await ev.replaceLines(q.id, rows.map(({ key: _k, ...r }) => ({ ...r, description: r.description.trim(), area: r.area?.trim() || null, unit_label: r.unit_label?.trim() || null, note: r.note?.trim() || null, flowers: r.kind === "arrangement" && r.flowers?.length ? r.flowers : r.template_id ? null : [] })));
      };
      // Server từ chối giảm giá > tạm tính: giảm giá tăng thì lưu dòng trước, giảm thì lưu đầu phiếu trước
      if ((numOrNull(h.discount_amount) ?? 0) > v.discount_amount) {
        await putLines();
        await patchHeader();
      } else {
        await patchHeader();
        await putLines();
      }
      return out!;
    },
    onSuccess: (x) => {
      // Đồng bộ form với bản server vừa trả về (số tiền, dòng đã chuẩn hóa)
      const nv = x.versions.find((y) => y.version === x.current_version);
      if (nv) {
        setH(headerOf(nv));
        setRows(rowsOf(nv));
      }
      setDirtyLines(false);
      qc.setQueryData(["ev-quotation", q.id], x);
      qc.invalidateQueries({ queryKey: ["ev-quotations"] });
    },
  });
  const send = useMutation({
    mutationFn: () => ev.sendQuotation(q.id, validUntil || null),
    onSuccess: (x) => {
      qc.setQueryData(["ev-quotation", q.id], x);
      qc.invalidateQueries({ queryKey: ["ev-quotations"] });
      qc.invalidateQueries({ queryKey: ["ev-inquiry-history"] });
      setSending(false);
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!rowsErr && !windowErr && dirty) save.mutate();
  };
  const addRow = (kind: LineKind) => {
    setRows((xs) => [...xs, lineToRow({ kind, description: "", area: null, service_id: null, template_id: null, quantity: 1, unit_label: null, unit_price: 0, note: null, flowers: kind === "arrangement" ? [] : null })]);
    setDirtyLines(true);
  };

  return (
    <form onSubmit={submit} className="grid items-start gap-6 lg:grid-cols-[1.6fr_1fr]">
      <div className="space-y-6">
        <Card title="Khách & sự kiện">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Tên khách"><input required maxLength={120} value={h.customer_name} onChange={(e) => setF("customer_name", e.target.value)} className={inputCls} /></Field>
            <Field label="Số điện thoại"><input required type="tel" pattern="\+?[0-9 .\-]{8,20}" value={h.customer_phone} onChange={(e) => setF("customer_phone", e.target.value)} className={`${inputCls} tabular-nums`} /></Field>
            <Field label="Email"><input type="email" value={h.customer_email} onChange={(e) => setF("customer_email", e.target.value)} className={inputCls} /></Field>
            <Field label="Doanh nghiệp"><input maxLength={200} value={h.business_name} onChange={(e) => setF("business_name", e.target.value)} className={inputCls} /></Field>
            <Field label="Tên sự kiện"><input maxLength={200} value={h.event_title} onChange={(e) => setF("event_title", e.target.value)} className={inputCls} /></Field>
            <Field label="Loại sự kiện">
              <select value={h.category_id} onChange={(e) => setF("category_id", e.target.value)} className={inputCls}>
                <option value="">Chưa chọn</option>
                {cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </Field>
            <Field label="Bắt đầu"><input type="datetime-local" value={h.event_starts_at} onChange={(e) => setF("event_starts_at", e.target.value)} className={inputCls} /></Field>
            <Field label="Kết thúc" error={windowErr}><input type="datetime-local" value={h.event_ends_at} min={h.event_starts_at || undefined} onChange={(e) => setF("event_ends_at", e.target.value)} className={inputCls} /></Field>
            <Field label="Địa điểm"><input maxLength={200} value={h.venue_name} onChange={(e) => setF("venue_name", e.target.value)} className={inputCls} /></Field>
            <Field label="Địa chỉ"><input maxLength={500} value={h.venue_address} onChange={(e) => setF("venue_address", e.target.value)} className={inputCls} /></Field>
          </div>
        </Card>

        <Card title="Hạng mục" action={<span className="text-sm text-muted">{rows.length} dòng</span>}>
          {rows.length === 0 && <p className="mb-3 text-sm text-muted">Chưa có dòng nào. Thêm hoa, dịch vụ, công, vận chuyển… bên dưới.</p>}
          <ol className="space-y-3">
            {rows.map((r, idx) => (
              <li key={r.key} className="rounded-xl border border-line p-3">
                <div className="grid gap-3 sm:grid-cols-[10rem_1fr_auto]">
                  <Field label="Loại">
                    <select value={r.kind} onChange={(e) => setRow(r.key, { kind: e.target.value as LineKind, flowers: e.target.value === "arrangement" ? (r.flowers ?? []) : null, template_id: e.target.value === "arrangement" ? r.template_id : null })} className={inputCls}>
                      {KINDS.map((k) => <option key={k} value={k}>{LINE_KIND_LABEL[k]}</option>)}
                    </select>
                  </Field>
                  <Field label="Mô tả"><input required maxLength={300} value={r.description} onChange={(e) => setRow(r.key, { description: e.target.value })} className={inputCls} /></Field>
                  <button type="button" onClick={() => { setRows((xs) => xs.filter((x) => x.key !== r.key)); setDirtyLines(true); }} aria-label={`Xóa dòng ${idx + 1}`}
                    className="flex size-11 items-center justify-center self-end rounded-md text-stone-500 transition hover:bg-red-50 hover:text-red-700">
                    <TrashIcon className="size-[18px]" />
                  </button>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-[1fr_6rem_6rem_9rem]">
                  <Field label="Khu vực" className="col-span-2 sm:col-span-1"><input maxLength={120} value={r.area ?? ""} onChange={(e) => setRow(r.key, { area: e.target.value })} className={inputCls} /></Field>
                  <Field label="Số lượng"><input type="number" required min={1} max={100000} value={r.quantity} onChange={(e) => setRow(r.key, { quantity: Math.max(1, Math.round(+e.target.value || 1)) })} className={`${inputCls} tabular-nums`} /></Field>
                  <Field label="Đơn vị"><input maxLength={40} value={r.unit_label ?? ""} onChange={(e) => setRow(r.key, { unit_label: e.target.value })} className={inputCls} /></Field>
                  <Field label="Đơn giá (đ)" className="col-span-2 sm:col-span-1"><input type="number" required min={0} step={1} value={r.unit_price} onChange={(e) => setRow(r.key, { unit_price: Math.max(0, Math.round(+e.target.value || 0)) })} className={`${inputCls} tabular-nums`} /></Field>
                </div>
                {r.kind === "service" && (
                  <Field label="Dịch vụ trong catalog (tùy chọn)" className="mt-3">
                    <select value={r.service_id ?? ""} onChange={(e) => { const s = services.data?.items.find((x) => x.id === +e.target.value); setRow(r.key, { service_id: s?.id ?? null, description: r.description || s?.name || "", unit_label: r.unit_label || s?.unit_label || null, unit_price: r.unit_price || s?.starting_price || 0 }); }} className={inputCls}>
                      <option value="">Không gắn</option>
                      {services.data?.items.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </Field>
                )}
                {r.kind === "arrangement" && (
                  <FlowerRecipe row={r} flowers={flowers.data ?? []} templates={templates.data ?? []} onChange={(patch) => setRow(r.key, patch)} />
                )}
                <Field label="Ghi chú dòng (khách thấy)" className="mt-3"><input maxLength={500} value={r.note ?? ""} onChange={(e) => setRow(r.key, { note: e.target.value })} className={inputCls} /></Field>
                <p className="mt-2 text-right text-sm text-muted">Thành tiền: <span className="font-medium tabular-nums text-ink">{money(r.quantity * r.unit_price)}</span></p>
              </li>
            ))}
          </ol>
          <div className="mt-3 flex flex-wrap gap-2">
            {(["arrangement", "service", "labor", "transport", "setup", "teardown", "fee"] as LineKind[]).map((k) => (
              <Button key={k} type="button" variant="ghost" className="min-h-11 px-3 text-sm" onClick={() => addRow(k)} disabled={rows.length >= 200}>+ {LINE_KIND_LABEL[k]}</Button>
            ))}
          </div>
          {rowsErr && <p className="mt-2 text-xs text-red-700">{rowsErr}</p>}
        </Card>

        <Card title="Điều khoản">
          <div className="space-y-4">
            <Field label="Điều kiện thanh toán"><textarea maxLength={2000} rows={2} value={h.payment_terms} onChange={(e) => setF("payment_terms", e.target.value)} className="field min-h-20 py-2" placeholder="vd. Cọc 30% khi xác nhận, phần còn lại trước ngày sự kiện 3 ngày" /></Field>
            <Field label="Điều khoản khác"><textarea maxLength={5000} rows={3} value={h.conditions} onChange={(e) => setF("conditions", e.target.value)} className="field min-h-24 py-2" /></Field>
            <Field label="Ghi chú cho khách"><textarea maxLength={5000} rows={2} value={h.customer_notes} onChange={(e) => setF("customer_notes", e.target.value)} className="field min-h-20 py-2" /></Field>
            <Field label="Ghi chú nội bộ" hint="Không hiện trên link của khách"><textarea maxLength={5000} rows={2} value={h.internal_notes} onChange={(e) => setF("internal_notes", e.target.value)} className="field min-h-20 py-2" /></Field>
          </div>
        </Card>
      </div>

      <div className="space-y-6 lg:sticky lg:top-6">
        <Card title="Tiền">
          <div className="space-y-4">
            <Field label="Giảm giá (đ)" hint={+h.discount_amount ? money(+h.discount_amount) : undefined}><input type="number" min={0} step={1} value={h.discount_amount} onChange={(e) => setF("discount_amount", e.target.value)} className={`${inputCls} tabular-nums`} /></Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="VAT (%)"><input type="number" min={0} max={20} value={h.tax_pct} onChange={(e) => setF("tax_pct", e.target.value)} className={`${inputCls} tabular-nums`} /></Field>
              <Field label="Cọc (%)"><input type="number" min={0} max={100} value={h.deposit_pct} onChange={(e) => setF("deposit_pct", e.target.value)} className={`${inputCls} tabular-nums`} /></Field>
            </div>
            <Field label="Hiệu lực đến" hint="Để trống: tự đặt khi gửi (mặc định 14 ngày)"><input type="date" value={h.valid_until} onChange={(e) => setF("valid_until", e.target.value)} className={inputCls} /></Field>
            <dl className="space-y-1.5 border-t border-line pt-4 text-sm">
              <div className="flex justify-between"><dt className="text-muted">Tạm tính</dt><dd className="tabular-nums">{money(v.subtotal)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">Giảm giá</dt><dd className="tabular-nums">−{money(v.discount_amount)}</dd></div>
              <div className="flex justify-between"><dt className="text-muted">VAT {v.tax_pct}%</dt><dd className="tabular-nums">{money(v.tax_amount)}</dd></div>
              <div className="flex justify-between border-t border-line pt-2 text-base font-medium"><dt>Tổng cộng</dt><dd className="tabular-nums">{money(v.total)}</dd></div>
              <div className="flex justify-between text-brand-700"><dt>Cọc {v.deposit_pct}%</dt><dd className="tabular-nums">{money(v.deposit_amount)}</dd></div>
            </dl>
            <p className="text-xs text-muted">
              Số tiền do server tính lại sau mỗi lần lưu.{dirty && draftSubtotal !== v.subtotal ? ` Tạm tính các dòng đang sửa: ${money(draftSubtotal)} (chưa lưu).` : ""}
            </p>
          </div>
        </Card>
        <div className="space-y-2">
          {save.error && <ErrorBox message={friendlyError(save.error)} />}
          {dirty && <Notice tone="warn">Có thay đổi chưa lưu.</Notice>}
          <Button type="submit" className="w-full" disabled={!dirty || !!rowsErr || !!windowErr} loading={save.isPending}>Lưu nháp</Button>
          <div className="flex gap-2">
            <Button type="button" variant="secondary" className="flex-1" onClick={() => setPreview(true)}>Xem trước</Button>
            <Button type="button" variant="secondary" className="flex-1" disabled={dirty || v.lines.length === 0} onClick={() => { setValidUntil(v.valid_until ?? ""); setSending(true); }}>Gửi khách</Button>
          </div>
          {v.lines.length === 0 && !dirty && <p className="text-xs text-muted">Cần ít nhất một dòng đã lưu trước khi gửi.</p>}
        </div>
      </div>

      <Dialog wide open={preview} title={`Xem trước · bản ${v.version}`} onClose={() => setPreview(false)}>
        {dirty && <div className="mb-3"><Notice tone="warn">Bản xem trước theo nội dung đã lưu. Lưu nháp để thấy thay đổi mới.</Notice></div>}
        <QuotationDocument number={q.number} v={v} lines={v.lines} />
      </Dialog>
      <ConfirmDialog open={sending} title="Gửi báo giá cho khách?" confirmLabel="Khóa & tạo link" busy={send.isPending}
        error={send.error ? friendlyError(send.error) : null} onConfirm={() => send.mutate()} onClose={() => { setSending(false); send.reset(); }}>
        <p>Bản {v.version} sẽ bị khóa và có link riêng cho khách. Muốn đổi sau đó thì tạo bản sửa đổi.</p>
        <label className="block space-y-1.5">
          <span className="font-medium text-stone-700">Hiệu lực đến</span>
          <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className={inputCls} />
          <span className="block text-xs text-muted">Để trống để dùng mặc định của hệ thống.</span>
        </label>
        <p className="font-medium text-ink">Tổng: {money(v.total)} · cọc {money(v.deposit_amount)}</p>
      </ConfirmDialog>
    </form>
  );
}

/** Công thức cành cho một đơn vị của dòng hoa — cơ sở tính hoa cần giữ cho dự án. */
function FlowerRecipe({ row, flowers, templates, onChange }: {
  row: Row;
  flowers: { id: number; name: string; is_active: boolean }[];
  templates: { id: number; name: string; is_active: boolean }[];
  onChange: (p: Partial<Row>) => void;
}) {
  const list = row.flowers ?? [];
  const used = new Set(list.map((f) => f.flower_type_id));
  return (
    <div className="mt-3 rounded-lg bg-paper/60 p-3">
      <p className="text-sm font-medium text-ink">Công thức cành / 1 {row.unit_label || "đơn vị"}</p>
      <p className="mb-2 text-xs text-muted">Khách không thấy. Dùng để tính số hoa cần giữ khi thành dự án.</p>
      <Field label="Chép từ mẫu bó">
        <select value={row.template_id ?? ""} onChange={(e) => onChange({ template_id: e.target.value ? +e.target.value : null, flowers: e.target.value ? null : list })} className={inputCls}>
          <option value="">Tự nhập công thức</option>
          {templates.filter((t) => t.is_active || t.id === row.template_id).map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
      </Field>
      {row.template_id && row.flowers === null ? (
        <p className="mt-2 text-xs text-stone-600">Công thức của mẫu sẽ được chép vào dòng khi lưu.</p>
      ) : (
        <ul className="mt-2 space-y-2">
          {list.map((f, i) => (
            <li key={i} className="grid grid-cols-[1fr_6rem_2.75rem] items-center gap-2">
              <select aria-label="Loại hoa" value={f.flower_type_id} onChange={(e) => onChange({ flowers: list.map((x, j) => (j === i ? { ...x, flower_type_id: +e.target.value } : x)) })} className={`${inputCls} min-w-0`}>
                {flowers.filter((x) => x.is_active || x.id === f.flower_type_id).map((x) => <option key={x.id} value={x.id} disabled={used.has(x.id) && x.id !== f.flower_type_id}>{x.name}</option>)}
              </select>
              <input aria-label="Số cành" type="number" min={1} max={10000} value={f.stems_per_unit} onChange={(e) => onChange({ flowers: list.map((x, j) => (j === i ? { ...x, stems_per_unit: Math.max(1, +e.target.value || 1) } : x)) })} className={`${inputCls} min-w-0 tabular-nums`} />
              <button type="button" aria-label="Bỏ loại hoa" onClick={() => onChange({ flowers: list.filter((_, j) => j !== i) })} className="flex size-11 items-center justify-center rounded-md text-stone-500 hover:bg-red-50 hover:text-red-700">
                <TrashIcon className="size-4" />
              </button>
            </li>
          ))}
          <li>
            <Button type="button" variant="ghost" className="min-h-11 px-3 text-sm" disabled={!flowers.some((x) => x.is_active && !used.has(x.id))}
              onClick={() => { const first = flowers.find((x) => x.is_active && !used.has(x.id)); if (first) onChange({ flowers: [...list, { flower_type_id: first.id, stems_per_unit: 1 }] }); }}>
              + Thêm loại hoa
            </Button>
          </li>
        </ul>
      )}
    </div>
  );
}
