import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { CONTACT_LABEL, type ContactPreference, type InquiryFields, type InquiryStatus } from "../../../api/events";
import { Button, ErrorBox, Loading } from "../../../components/ui";
import { friendlyError } from "../../../lib/errors";
import { money } from "../../../lib/format";
import { useTitle } from "../../../lib/title";
import { ev, INQUIRY_NEXT, INQUIRY_STATUS, QUOTATION_STATUS, SOURCE_LABEL, type InquiryAdmin, type InquiryAdminCreate, type InquirySummary } from "../../eventsApi";
import { Card, DataTable, Dialog, Field, FilterSelect, Notice, PageTitle, Toolbar, inputCls, type Column } from "../../ui";
import { Badge, Crumbs, Detail, Details, ServerPager, Timeline, fmtDate, fmtDateTime, numOrNull, useCategories, useDebounced, useStaffNames } from "./shared";

const LIMIT = 20;
const OPEN: InquiryStatus[] = ["new", "contacted", "consultation", "quotation_sent", "negotiation"];
type Preset = "open" | "new" | "closed" | "all";
const PRESET: Record<Preset, InquiryStatus[] | undefined> = {
  open: OPEN,
  new: ["new"],
  closed: ["confirmed", "completed", "rejected", "cancelled", "archived"],
  all: undefined,
};

export function InquiryStatusBadge({ s }: { s: InquiryStatus }) {
  return <Badge tone={INQUIRY_STATUS[s].tone}>{INQUIRY_STATUS[s].label}</Badge>;
}

export function EventInquiriesPage() {
  const navigate = useNavigate();
  const cats = useCategories();
  const { name } = useStaffNames();
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim());
  const [preset, setPreset] = useState<Preset>("open");
  const [cat, setCat] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [sort, setSort] = useState<"-created_at" | "event_date">("-created_at");
  const [offset, setOffset] = useState(0);
  const [creating, setCreating] = useState(false);
  const filters = { q, preset, cat, from, to, sort };
  const list = useQuery({
    queryKey: ["ev-inquiries", filters, offset],
    queryFn: () => ev.inquiries({ q, status: PRESET[preset], category_id: cat || undefined, event_from: from || undefined, event_to: to || undefined, sort, limit: LIMIT, offset }),
    placeholderData: (prev) => prev,
  });
  const reset = <T,>(fn: (v: T) => void) => (v: T) => { fn(v); setOffset(0); };

  const columns: Column<InquirySummary>[] = [
    {
      key: "who", label: "Khách", primary: true,
      render: (i) => <span>{i.customer_name}{i.business_name && <span className="block text-xs font-normal text-muted">{i.business_name}</span>}</span>,
    },
    { key: "code", label: "Mã", render: (i) => <span className="text-xs tabular-nums text-stone-600">{i.code}</span> },
    { key: "phone", label: "SĐT", render: (i) => <span className="tabular-nums">{i.customer_phone}</span> },
    { key: "type", label: "Loại sự kiện", render: (i) => i.category?.name ?? i.event_type_label ?? "—" },
    { key: "date", label: "Ngày sự kiện", render: (i) => <span className="tabular-nums">{fmtDate(i.event_date)}</span> },
    { key: "budget", label: "Ngân sách đến", align: "right", render: (i) => (i.budget_max != null ? money(i.budget_max) : "—") },
    { key: "status", label: "Trạng thái", render: (i) => <InquiryStatusBadge s={i.status} /> },
    { key: "who2", label: "Phụ trách", render: (i) => name(i.assigned_to_id) ?? <span className="text-stone-500">—</span> },
    { key: "created", label: "Gửi lúc", render: (i) => <span className="text-xs text-stone-600">{fmtDateTime(i.created_at)}</span> },
  ];

  return (
    <div className="space-y-6">
      <div>
        <Crumbs items={[{ to: "/admin/su-kien", label: "Sự kiện" }, { label: "Yêu cầu tư vấn" }]} />
        <PageTitle sub="Khách gửi từ website, hoặc chủ shop nhập hộ khi khách gọi / nhắn Zalo" action={<Button onClick={() => setCreating(true)}>Nhập yêu cầu</Button>}>
          Yêu cầu tư vấn
        </PageTitle>
      </div>
      <Card>
        <Toolbar search={search} onSearch={reset(setSearch)} placeholder="Tìm mã, tên, SĐT, email, địa điểm…">
          <FilterSelect<Preset> label="Trạng thái" value={preset} onChange={reset(setPreset)}
            options={[{ value: "open", label: "Đang xử lý" }, { value: "new", label: "Mới" }, { value: "closed", label: "Đã đóng" }, { value: "all", label: "Tất cả" }]} />
          <select aria-label="Loại sự kiện" value={cat} onChange={(e) => reset(setCat)(e.target.value)} className={`${inputCls} w-auto`}>
            <option value="">Mọi loại sự kiện</option>
            {cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <label className="flex items-center gap-2 text-sm text-muted">Sự kiện từ <input type="date" value={from} onChange={(e) => reset(setFrom)(e.target.value)} className={`${inputCls} w-auto`} /></label>
          <label className="flex items-center gap-2 text-sm text-muted">đến <input type="date" value={to} min={from || undefined} onChange={(e) => reset(setTo)(e.target.value)} className={`${inputCls} w-auto`} /></label>
          <FilterSelect<"-created_at" | "event_date"> label="Sắp xếp" value={sort} onChange={reset(setSort)}
            options={[{ value: "-created_at", label: "Mới gửi trước" }, { value: "event_date", label: "Sự kiện gần nhất" }]} />
        </Toolbar>
        {list.isPending ? <Loading /> : list.error ? <ErrorBox message={friendlyError(list.error)} onRetry={() => list.refetch()} /> : (
          <>
            <DataTable rows={list.data.items} columns={columns} rowKey={(i) => i.id} pageSize={LIMIT} onRowClick={(i) => navigate(`/admin/su-kien/yeu-cau/${i.id}`)}
              empty={preset === "open" && !q && !cat && !from && !to ? "Không có yêu cầu nào đang chờ xử lý." : "Không có yêu cầu nào khớp bộ lọc."} />
            <ServerPager total={list.data.total} limit={LIMIT} offset={offset} onChange={setOffset} />
          </>
        )}
      </Card>
      <Dialog wide open={creating} title="Nhập yêu cầu của khách" onClose={() => setCreating(false)}>
        {creating && <InquiryForm initial={null} onDone={(i) => { setCreating(false); navigate(`/admin/su-kien/yeu-cau/${i.id}`); }} onCancel={() => setCreating(false)} />}
      </Dialog>
    </div>
  );
}

// ---------------------------------------------------------------- Form nhập / sửa (chủ shop)
function InquiryForm({ initial, onDone, onCancel }: { initial: InquiryAdmin | null; onDone: (i: InquiryAdmin) => void; onCancel: () => void }) {
  const qc = useQueryClient();
  const cats = useCategories();
  const [f, setF] = useState({
    customer_name: initial?.customer_name ?? "",
    customer_phone: initial?.customer_phone ?? "",
    customer_email: initial?.customer_email ?? "",
    business_name: initial?.business_name ?? "",
    contact_preference: (initial?.contact_preference ?? "phone") as ContactPreference,
    source: "phone" as InquiryAdminCreate["source"],
    category_id: initial?.category?.id ? String(initial.category.id) : "",
    event_type_label: initial?.event_type_label ?? "",
    event_date: initial?.event_date ?? "",
    event_time: initial?.event_time?.slice(0, 5) ?? "",
    venue_name: initial?.venue_name ?? "",
    venue_address: initial?.venue_address ?? "",
    guest_count: initial?.guest_count?.toString() ?? "",
    table_count: initial?.table_count?.toString() ?? "",
    zone_count: initial?.zone_count?.toString() ?? "",
    budget_min: initial?.budget_min?.toString() ?? "",
    budget_max: initial?.budget_max?.toString() ?? "",
    preferred_flowers: initial?.preferred_flowers ?? "",
    preferred_colors: initial?.preferred_colors ?? "",
    requirements: initial?.requirements ?? "",
    notes: initial?.notes ?? "",
  });
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));
  const budgetErr = f.budget_min && f.budget_max && +f.budget_max < +f.budget_min ? "Mức tối đa phải ≥ mức tối thiểu." : null;
  const save = useMutation({
    mutationFn: () => {
      const s = (v: string) => v.trim() || null;
      const body: InquiryFields & { customer_name: string; customer_phone: string } = {
        customer_name: f.customer_name.trim(),
        customer_phone: f.customer_phone.trim(),
        customer_email: s(f.customer_email),
        business_name: s(f.business_name),
        contact_preference: f.contact_preference,
        category_id: f.category_id ? +f.category_id : null,
        event_type_label: s(f.event_type_label),
        event_date: f.event_date || null,
        event_time: f.event_time || null,
        venue_name: s(f.venue_name),
        venue_address: s(f.venue_address),
        guest_count: numOrNull(f.guest_count),
        table_count: numOrNull(f.table_count),
        zone_count: numOrNull(f.zone_count),
        budget_min: numOrNull(f.budget_min),
        budget_max: numOrNull(f.budget_max),
        preferred_flowers: s(f.preferred_flowers),
        preferred_colors: s(f.preferred_colors),
        requirements: s(f.requirements),
        notes: s(f.notes),
      };
      return initial ? ev.updateInquiry(initial.id, body) : ev.createInquiry({ ...body, source: f.source });
    },
    onSuccess: (i) => {
      qc.invalidateQueries({ queryKey: ["ev-inquiries"] });
      qc.setQueryData(["ev-inquiry", i.id], i);
      qc.invalidateQueries({ queryKey: ["ev-inquiry-history", i.id] });
      onDone(i);
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!budgetErr) save.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-5">
      <fieldset className="space-y-4">
        <legend className="mb-1 text-sm font-medium text-ink">Khách hàng</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Tên khách"><input required maxLength={120} value={f.customer_name} onChange={(e) => set("customer_name", e.target.value)} className={inputCls} /></Field>
          <Field label="Số điện thoại"><input required type="tel" pattern="\+?[0-9 .\-]{8,20}" value={f.customer_phone} onChange={(e) => set("customer_phone", e.target.value)} className={`${inputCls} tabular-nums`} /></Field>
          <Field label="Email"><input type="email" maxLength={255} value={f.customer_email} onChange={(e) => set("customer_email", e.target.value)} className={inputCls} /></Field>
          <Field label="Doanh nghiệp / nhà hàng"><input maxLength={200} value={f.business_name} onChange={(e) => set("business_name", e.target.value)} className={inputCls} /></Field>
          <Field label="Liên hệ qua">
            <select value={f.contact_preference} onChange={(e) => set("contact_preference", e.target.value)} className={inputCls}>
              {(Object.keys(CONTACT_LABEL) as ContactPreference[]).map((k) => <option key={k} value={k}>{CONTACT_LABEL[k]}</option>)}
            </select>
          </Field>
          {!initial && (
            <Field label="Nhận qua kênh">
              <select value={f.source} onChange={(e) => set("source", e.target.value)} className={inputCls}>
                <option value="phone">Điện thoại</option><option value="zalo">Zalo</option><option value="email">Email</option><option value="walk_in">Tại shop</option><option value="admin">Khác</option>
              </select>
            </Field>
          )}
        </div>
      </fieldset>
      <fieldset className="space-y-4">
        <legend className="mb-1 text-sm font-medium text-ink">Sự kiện</legend>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Loại sự kiện">
            <select value={f.category_id} onChange={(e) => set("category_id", e.target.value)} className={inputCls}>
              <option value="">Chưa rõ</option>
              {cats.data?.filter((c) => c.is_active || String(c.id) === f.category_id).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </Field>
          <Field label="Tên gọi sự kiện" hint="vd. Tiệc cưới Minh & An"><input maxLength={120} value={f.event_type_label} onChange={(e) => set("event_type_label", e.target.value)} className={inputCls} /></Field>
          <Field label="Ngày"><input type="date" value={f.event_date} onChange={(e) => set("event_date", e.target.value)} className={inputCls} /></Field>
          <Field label="Giờ"><input type="time" value={f.event_time} onChange={(e) => set("event_time", e.target.value)} className={inputCls} /></Field>
          <Field label="Địa điểm"><input maxLength={200} value={f.venue_name} onChange={(e) => set("venue_name", e.target.value)} className={inputCls} /></Field>
          <Field label="Địa chỉ"><input maxLength={500} value={f.venue_address} onChange={(e) => set("venue_address", e.target.value)} className={inputCls} /></Field>
        </div>
        <div className="grid grid-cols-3 gap-4">
          <Field label="Số khách"><input type="number" min={0} value={f.guest_count} onChange={(e) => set("guest_count", e.target.value)} className={`${inputCls} tabular-nums`} /></Field>
          <Field label="Số bàn"><input type="number" min={0} value={f.table_count} onChange={(e) => set("table_count", e.target.value)} className={`${inputCls} tabular-nums`} /></Field>
          <Field label="Khu trang trí"><input type="number" min={0} value={f.zone_count} onChange={(e) => set("zone_count", e.target.value)} className={`${inputCls} tabular-nums`} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Ngân sách từ (đ)"><input type="number" min={0} step={1} value={f.budget_min} onChange={(e) => set("budget_min", e.target.value)} className={`${inputCls} tabular-nums`} /></Field>
          <Field label="Ngân sách đến (đ)" error={budgetErr}><input type="number" min={0} step={1} value={f.budget_max} onChange={(e) => set("budget_max", e.target.value)} className={`${inputCls} tabular-nums`} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Hoa yêu thích"><input maxLength={500} value={f.preferred_flowers} onChange={(e) => set("preferred_flowers", e.target.value)} className={inputCls} /></Field>
          <Field label="Màu chủ đạo"><input maxLength={300} value={f.preferred_colors} onChange={(e) => set("preferred_colors", e.target.value)} className={inputCls} /></Field>
        </div>
        <Field label="Yêu cầu"><textarea maxLength={5000} rows={3} value={f.requirements} onChange={(e) => set("requirements", e.target.value)} className="field min-h-24 py-2" /></Field>
        <Field label="Ghi chú của khách"><textarea maxLength={5000} rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} className="field min-h-20 py-2" /></Field>
      </fieldset>
      {save.error && <ErrorBox message={friendlyError(save.error)} />}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onCancel}>Hủy</Button>
        <Button type="submit" loading={save.isPending}>{initial ? "Lưu thay đổi" : "Tạo yêu cầu"}</Button>
      </div>
    </form>
  );
}

// ---------------------------------------------------------------- Chi tiết
export function EventInquiryDetailPage() {
  const id = Number(useParams().id);
  const qc = useQueryClient();
  const navigate = useNavigate();
  const { staff, name } = useStaffNames();
  const inq = useQuery({ queryKey: ["ev-inquiry", id], queryFn: () => ev.inquiry(id) });
  const history = useQuery({ queryKey: ["ev-inquiry-history", id], queryFn: () => ev.inquiryHistory(id) });
  const quotes = useQuery({ queryKey: ["ev-quotations", { inquiry: id }], queryFn: () => ev.quotations({ inquiry_id: id, limit: 50 }) });
  const services = useQuery({ queryKey: ["ev-services", { all: true }], queryFn: () => ev.services({}) });
  const packages = useQuery({ queryKey: ["ev-packages", { all: true }], queryFn: () => ev.packages({}) });
  useTitle(inq.data ? `${inq.data.code} · ${inq.data.customer_name}` : "Yêu cầu");
  const [editing, setEditing] = useState(false);
  const [toStatus, setToStatus] = useState<InquiryStatus | "">("");
  const [statusNote, setStatusNote] = useState("");
  const [note, setNote] = useState("");
  const refresh = (i?: InquiryAdmin) => {
    if (i) qc.setQueryData(["ev-inquiry", id], i);
    qc.invalidateQueries({ queryKey: ["ev-inquiry-history", id] });
    qc.invalidateQueries({ queryKey: ["ev-inquiries"] });
  };
  const status = useMutation({
    mutationFn: () => ev.inquiryStatus(id, toStatus as InquiryStatus, statusNote.trim()),
    onSuccess: (i) => { refresh(i); setToStatus(""); setStatusNote(""); },
  });
  const assign = useMutation({ mutationFn: (sid: number | null) => ev.assignInquiry(id, sid), onSuccess: (i) => refresh(i) });
  const addNote = useMutation({ mutationFn: () => ev.inquiryNote(id, note.trim()), onSuccess: () => { refresh(); setNote(""); } });
  const quote = useMutation({
    mutationFn: () => ev.createQuotation({ inquiry_id: id, package_id: inq.data?.package_id ?? null }),
    onSuccess: (q) => { refresh(); qc.invalidateQueries({ queryKey: ["ev-quotations"] }); navigate(`/admin/su-kien/bao-gia/${q.id}`); },
  });

  if (inq.isPending) return <Loading />;
  if (inq.error) return <ErrorBox message={friendlyError(inq.error)} onRetry={() => inq.refetch()} />;
  const i = inq.data;
  const next = INQUIRY_NEXT[i.status];
  const closed = ["confirmed", "completed", "rejected", "cancelled", "archived"].includes(i.status);
  const pkg = packages.data?.items.find((p) => p.id === i.package_id);
  const svc = i.requested_service_ids.map((sid) => services.data?.items.find((s) => s.id === sid)?.name ?? `Dịch vụ #${sid}`);

  return (
    <div className="space-y-6">
      <div>
        <Crumbs items={[{ to: "/admin/su-kien", label: "Sự kiện" }, { to: "/admin/su-kien/yeu-cau", label: "Yêu cầu tư vấn" }, { label: i.code }]} />
        <PageTitle
          sub={<span className="flex flex-wrap items-center gap-2"><InquiryStatusBadge s={i.status} /><span>{i.code} · gửi {fmtDateTime(i.created_at)} · {SOURCE_LABEL[i.source] ?? i.source}</span></span>}
          action={!closed && <Button onClick={() => quote.mutate()} loading={quote.isPending}>Tạo báo giá</Button>}
        >
          {i.customer_name}
        </PageTitle>
        {quote.error && <div className="mt-3"><ErrorBox message={friendlyError(quote.error)} /></div>}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
        <div className="space-y-6">
          <Card title="Khách hàng" action={!closed && <Button variant="ghost" onClick={() => setEditing(true)}>Sửa thông tin</Button>}>
            <Details>
              <Detail label="Số điện thoại"><a href={`tel:${i.customer_phone}`} className="-my-3 inline-flex min-h-11 items-center tabular-nums text-brand-700 underline-offset-4 hover:underline sm:my-0 sm:min-h-0">{i.customer_phone}</a></Detail>
              <Detail label="Email">{i.customer_email && <a href={`mailto:${i.customer_email}`} className="text-brand-700 underline-offset-4 hover:underline">{i.customer_email}</a>}</Detail>
              <Detail label="Doanh nghiệp">{i.business_name}</Detail>
              <Detail label="Muốn liên hệ qua">{CONTACT_LABEL[i.contact_preference]}</Detail>
            </Details>
          </Card>
          <Card title="Sự kiện">
            <Details>
              <Detail label="Loại sự kiện">{[i.category?.name, i.event_type_label !== i.category?.name ? i.event_type_label : null].filter(Boolean).join(" · ")}</Detail>
              <Detail label="Ngày giờ">{i.event_date ? `${fmtDate(i.event_date)}${i.event_time ? ` lúc ${i.event_time.slice(0, 5)}` : ""}` : null}</Detail>
              <Detail label="Địa điểm">{i.venue_name}</Detail>
              <Detail label="Địa chỉ">{i.venue_address}</Detail>
              <Detail label="Quy mô">{[i.guest_count != null && `${i.guest_count} khách`, i.table_count != null && `${i.table_count} bàn`, i.zone_count != null && `${i.zone_count} khu trang trí`].filter(Boolean).join(" · ")}</Detail>
              <Detail label="Ngân sách">{i.budget_min != null || i.budget_max != null ? [i.budget_min != null && money(i.budget_min), i.budget_max != null && money(i.budget_max)].filter(Boolean).join(" – ") : null}</Detail>
              <Detail label="Hoa yêu thích">{i.preferred_flowers}</Detail>
              <Detail label="Màu chủ đạo">{i.preferred_colors}</Detail>
              <Detail label="Gói khách chọn">{pkg ? <Link to={`/admin/su-kien/goi/${pkg.id}`} className="text-brand-700 underline-offset-4 hover:underline">{pkg.name}</Link> : i.package_id ? `Gói #${i.package_id}` : null}</Detail>
              <Detail label="Dịch vụ quan tâm">{svc.length ? svc.join(", ") : null}</Detail>
              <Detail label="Yêu cầu" wide>{i.requirements}</Detail>
              <Detail label="Ghi chú của khách" wide>{i.notes}</Detail>
              {i.reference_image_urls.length > 0 && (
                <Detail label="Ảnh tham khảo" wide>
                  <span className="mt-1 flex flex-wrap gap-2">
                    {i.reference_image_urls.map((u) => (
                      <a key={u} href={u} target="_blank" rel="noreferrer noopener" className="block">
                        <img src={u} alt="Ảnh tham khảo khách gửi" className="size-24 rounded-lg border border-line object-cover transition hover:opacity-90" loading="lazy" />
                      </a>
                    ))}
                  </span>
                </Detail>
              )}
            </Details>
          </Card>
          <Card title="Báo giá liên quan">
            {quotes.isPending ? <Loading /> : quotes.error ? <ErrorBox message={friendlyError(quotes.error)} /> : quotes.data.items.length === 0 ? (
              <p className="text-sm text-muted">Chưa có báo giá. {closed ? "" : 'Bấm "Tạo báo giá" để lập báo giá từ thông tin yêu cầu này.'}</p>
            ) : (
              <ul className="divide-y divide-line">
                {quotes.data.items.map((q) => (
                  <li key={q.id}>
                    <Link to={`/admin/su-kien/bao-gia/${q.id}`} className="flex min-h-14 flex-wrap items-center justify-between gap-2 py-2 transition hover:bg-paper/50">
                      <span><span className="font-medium text-ink">{q.number}</span> <span className="text-sm text-muted">· bản {q.current_version}</span></span>
                      <span className="flex items-center gap-3"><span className="tabular-nums">{money(q.total)}</span><Badge tone={QUOTATION_STATUS[q.status].tone}>{QUOTATION_STATUS[q.status].label}</Badge></span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>

        <div className="space-y-6">
          <Card title="Xử lý">
            <div className="space-y-4">
              {next.length === 0 ? (
                <Notice tone="warn">{i.status === "confirmed" ? "Yêu cầu đã chốt và đi theo dự án. Trạng thái tự đổi khi dự án hoàn thành hoặc bị hủy." : "Yêu cầu đã đóng."}</Notice>
              ) : (
                <form onSubmit={(e) => { e.preventDefault(); if (toStatus) status.mutate(); }} className="space-y-3">
                  <Field label="Chuyển sang">
                    <select value={toStatus} onChange={(e) => setToStatus(e.target.value as InquiryStatus)} className={inputCls}>
                      <option value="">Chọn trạng thái</option>
                      {next.map((s) => <option key={s} value={s}>{INQUIRY_STATUS[s].label}</option>)}
                    </select>
                  </Field>
                  <Field label="Ghi chú (tùy chọn)"><input maxLength={500} value={statusNote} onChange={(e) => setStatusNote(e.target.value)} className={inputCls} /></Field>
                  {status.error && <ErrorBox message={friendlyError(status.error)} />}
                  <Button type="submit" variant="secondary" className="w-full" disabled={!toStatus} loading={status.isPending}>Cập nhật trạng thái</Button>
                </form>
              )}
              <Field label="Người phụ trách">
                <select value={i.assigned_to_id ?? ""} disabled={assign.isPending} onChange={(e) => assign.mutate(e.target.value ? +e.target.value : null)} className={inputCls}>
                  <option value="">Chưa phân công</option>
                  {staff.filter((s) => s.is_active || s.id === i.assigned_to_id).map((s) => <option key={s.id} value={s.id}>{s.full_name}</option>)}
                </select>
              </Field>
              {assign.error && <ErrorBox message={friendlyError(assign.error)} />}
            </div>
          </Card>
          <Card title="Ghi chú nội bộ & lịch sử">
            <form onSubmit={(e) => { e.preventDefault(); if (note.trim()) addNote.mutate(); }} className="mb-5 space-y-2">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-stone-700">Thêm ghi chú</span>
                <textarea rows={2} maxLength={5000} value={note} onChange={(e) => setNote(e.target.value)} className="field min-h-20 py-2" placeholder="Chỉ nhân viên thấy, khách không thấy" />
              </label>
              {addNote.error && <ErrorBox message={friendlyError(addNote.error)} />}
              <Button type="submit" variant="secondary" disabled={!note.trim()} loading={addNote.isPending}>Lưu ghi chú</Button>
            </form>
            {history.isPending ? <Loading /> : history.error ? <ErrorBox message={friendlyError(history.error)} /> : (
              <Timeline items={history.data} staffName={name} statusLabel={(s) => INQUIRY_STATUS[s as InquiryStatus]?.label ?? s} />
            )}
          </Card>
        </div>
      </div>
      <Dialog wide open={editing} title="Sửa thông tin yêu cầu" onClose={() => setEditing(false)}>
        {editing && <InquiryForm initial={i} onDone={() => setEditing(false)} onCancel={() => setEditing(false)} />}
      </Dialog>
    </div>
  );
}
