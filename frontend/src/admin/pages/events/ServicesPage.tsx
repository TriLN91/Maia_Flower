import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { PRICING_LABEL, servicePrice, type EventCategory, type PricingModel } from "../../../api/events";
import { Button, ErrorBox, Loading } from "../../../components/ui";
import { friendlyError } from "../../../lib/errors";
import { money } from "../../../lib/format";
import { useSession } from "../../api";
import { ev, type ServiceAdmin, type ServiceInput } from "../../eventsApi";
import { ActiveBadge, Card, ConfirmDialog, DataTable, Dialog, Field, FilterSelect, PageTitle, Toolbar, inputCls, type Column } from "../../ui";
import { Badge, Crumbs, numOrNull, useCategories, useDebounced, validUrls } from "./shared";
import { ImagesField } from "../../media";

type Show = "active" | "inactive" | "all";

function ServiceForm({ initial, categories, onClose }: { initial: ServiceAdmin | null; categories: EventCategory[]; onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({
    category_id: initial?.category.id ?? categories.find((c) => c.is_active)?.id ?? 0,
    name: initial?.name ?? "",
    slug: initial?.slug ?? "",
    description: initial?.description ?? "",
    scope: initial?.scope ?? "",
    image_urls: initial?.image_urls ?? [],
    event_type_slugs: initial?.event_type_slugs ?? [],
    pricing_model: (initial?.pricing_model ?? "quote") as PricingModel,
    starting_price: initial?.starting_price != null ? String(initial.starting_price) : "",
    unit_label: initial?.unit_label ?? "",
    prep_days: initial?.prep_days != null ? String(initial.prep_days) : "",
    is_available: initial?.is_available ?? true,
    display_order: String(initial?.display_order ?? 0),
    notes: initial?.notes ?? "",
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const slugOk = f.slug === "" || /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(f.slug);
  const save = useMutation({
    mutationFn: () => {
      const body: ServiceInput = {
        category_id: f.category_id,
        name: f.name.trim(),
        ...(f.slug ? { slug: f.slug } : {}),
        description: f.description.trim(),
        scope: f.scope.trim() || null,
        image_urls: f.image_urls,
        event_type_slugs: f.event_type_slugs,
        pricing_model: f.pricing_model,
        starting_price: f.pricing_model === "quote" ? null : numOrNull(f.starting_price),
        unit_label: f.unit_label.trim() || null,
        prep_days: numOrNull(f.prep_days),
        is_available: f.is_available,
        display_order: Math.max(0, +f.display_order || 0),
        notes: f.notes.trim() || null,
      };
      return initial ? ev.updateService(initial.id, body) : ev.createService(body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ev-services"] });
      onClose();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (slugOk && validUrls(f.image_urls)) save.mutate();
  };
  const toggleType = (slug: string) =>
    set("event_type_slugs", f.event_type_slugs.includes(slug) ? f.event_type_slugs.filter((s) => s !== slug) : [...f.event_type_slugs, slug]);

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Tên dịch vụ">
          <input required maxLength={120} value={f.name} onChange={(e) => set("name", e.target.value)} className={inputCls} placeholder="vd. Cổng hoa lụa tiệc cưới" />
        </Field>
        <Field label="Nhóm">
          <select required value={f.category_id || ""} onChange={(e) => set("category_id", +e.target.value)} className={inputCls}>
            <option value="" disabled>Chọn nhóm</option>
            {categories.map((c) => <option key={c.id} value={c.id} disabled={!c.is_active && c.id !== initial?.category.id}>{c.name}{c.is_active ? "" : " (đang tắt)"}</option>)}
          </select>
        </Field>
      </div>
      <Field label="Mô tả cho khách">
        <textarea maxLength={5000} rows={3} value={f.description} onChange={(e) => set("description", e.target.value)} className="field min-h-24 py-2" />
      </Field>
      <Field label="Phạm vi công việc" hint="Shop làm những gì: số lượng, chất liệu, dựng, tháo dỡ…">
        <textarea maxLength={5000} rows={3} value={f.scope} onChange={(e) => set("scope", e.target.value)} className="field min-h-24 py-2" />
      </Field>
      <fieldset>
        <legend className="mb-2 text-sm font-medium text-stone-700">Phù hợp loại sự kiện</legend>
        <div className="flex flex-wrap gap-2">
          {categories.map((c) => {
            const on = f.event_type_slugs.includes(c.slug);
            return (
              <button key={c.slug} type="button" aria-pressed={on} onClick={() => toggleType(c.slug)}
                className={`min-h-11 rounded-full border px-3.5 text-sm transition ${on ? "border-brand-700 bg-brand-50 text-brand-800" : "border-line text-stone-600 hover:border-stone-400"}`}>
                {c.name}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Cách tính giá">
          <select value={f.pricing_model} onChange={(e) => set("pricing_model", e.target.value as PricingModel)} className={inputCls}>
            {(Object.keys(PRICING_LABEL) as PricingModel[]).map((k) => <option key={k} value={k}>{PRICING_LABEL[k]}</option>)}
          </select>
        </Field>
        <Field label="Giá từ (đ)" hint={f.pricing_model === "quote" ? "Không áp dụng" : f.starting_price ? money(+f.starting_price) : "Giá tham khảo, không phải giá chốt"}>
          <input type="number" min={0} step={1} disabled={f.pricing_model === "quote"} value={f.starting_price} onChange={(e) => set("starting_price", e.target.value)} className={`${inputCls} tabular-nums`} />
        </Field>
        <Field label="Đơn vị" hint="vd. bàn, cổng, bó">
          <input maxLength={40} value={f.unit_label} onChange={(e) => set("unit_label", e.target.value)} className={inputCls} />
        </Field>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <Field label="Đặt trước tối thiểu (ngày)">
          <input type="number" min={0} max={365} value={f.prep_days} onChange={(e) => set("prep_days", e.target.value)} className={`${inputCls} tabular-nums`} />
        </Field>
        <Field label="Thứ tự hiển thị" hint="Số nhỏ hiện trước">
          <input type="number" min={0} max={10000} value={f.display_order} onChange={(e) => set("display_order", e.target.value)} className={`${inputCls} tabular-nums`} />
        </Field>
        <Field label="Đường dẫn (slug)" hint="Để trống để tạo tự động" error={slugOk ? null : "Chỉ chữ thường không dấu, số và dấu gạch."}>
          <input maxLength={140} value={f.slug} onChange={(e) => set("slug", e.target.value)} className={inputCls} />
        </Field>
      </div>
      <ImagesField label="Ảnh dịch vụ" value={f.image_urls} onChange={(v) => set("image_urls", v)} hint="Ảnh đầu tiên là ảnh bìa trên trang khách." />
      <label className="flex min-h-11 items-center gap-3 text-sm">
        <input type="checkbox" checked={f.is_available} onChange={(e) => set("is_available", e.target.checked)} className="size-5 accent-brand-700" />
        Đang nhận đặt (bỏ chọn khi tạm hết lịch, dịch vụ vẫn hiện trên trang)
      </label>
      <Field label="Ghi chú nội bộ" hint="Khách không thấy">
        <textarea maxLength={5000} rows={2} value={f.notes} onChange={(e) => set("notes", e.target.value)} className="field min-h-20 py-2" />
      </Field>
      {save.error && <ErrorBox message={friendlyError(save.error)} />}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose}>Hủy</Button>
        <Button type="submit" loading={save.isPending}>{initial ? "Lưu thay đổi" : "Thêm dịch vụ"}</Button>
      </div>
    </form>
  );
}

function CategoriesCard({ owner }: { owner: boolean }) {
  const qc = useQueryClient();
  const cats = useCategories();
  const [editing, setEditing] = useState<EventCategory | "new" | null>(null);
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [order, setOrder] = useState("0");
  const open = (c: EventCategory | "new") => {
    setEditing(c);
    setName(c === "new" ? "" : c.name);
    setDesc(c === "new" ? "" : c.description);
    setOrder(String(c === "new" ? (cats.data?.length ?? 0) : c.display_order));
    save.reset();
  };
  const save = useMutation({
    mutationFn: () => {
      const body = { name: name.trim(), description: desc.trim(), display_order: Math.max(0, +order || 0) };
      return editing === "new" ? ev.createCategory(body) : ev.updateCategory((editing as EventCategory).id, body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["ev-categories"] });
      setEditing(null);
    },
  });
  const toggle = useMutation({
    mutationFn: (c: EventCategory) => ev.updateCategory(c.id, { is_active: !c.is_active }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ["ev-categories"] }),
  });

  return (
    <Card title="Nhóm dịch vụ" action={owner && <Button variant="secondary" onClick={() => open("new")}>Thêm nhóm</Button>}>
      {cats.isPending ? <Loading /> : cats.error ? <ErrorBox message={friendlyError(cats.error)} onRetry={() => cats.refetch()} /> : (
        <ul className="divide-y divide-line">
          {cats.data.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
              <div className="min-w-0">
                <p className="font-medium text-ink">{c.name} <span className="text-xs font-normal text-muted">/{c.slug}</span></p>
                {c.description && <p className="text-sm text-muted">{c.description}</p>}
              </div>
              <div className="flex items-center gap-1">
                <ActiveBadge active={c.is_active} on="Đang hiện" off="Đang tắt" />
                {owner && (
                  <>
                    <button type="button" onClick={() => open(c)} className="min-h-11 rounded-md px-2.5 text-xs font-medium text-stone-700 hover:bg-stone-100">Sửa</button>
                    <button type="button" disabled={toggle.isPending} onClick={() => toggle.mutate(c)} className="min-h-11 rounded-md px-2.5 text-xs font-medium text-stone-600 hover:bg-stone-100">{c.is_active ? "Tắt" : "Bật"}</button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {toggle.error && <div className="mt-3"><ErrorBox message={friendlyError(toggle.error)} /></div>}
      <Dialog open={editing !== null} title={editing === "new" ? "Thêm nhóm dịch vụ" : "Sửa nhóm"} onClose={() => setEditing(null)}>
        <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-4">
          <Field label="Tên nhóm"><input required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} className={inputCls} /></Field>
          <Field label="Mô tả ngắn"><input maxLength={2000} value={desc} onChange={(e) => setDesc(e.target.value)} className={inputCls} /></Field>
          <Field label="Thứ tự hiển thị"><input type="number" min={0} max={10000} value={order} onChange={(e) => setOrder(e.target.value)} className={`${inputCls} tabular-nums`} /></Field>
          {save.error && <ErrorBox message={friendlyError(save.error)} />}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setEditing(null)}>Hủy</Button>
            <Button type="submit" loading={save.isPending}>Lưu</Button>
          </div>
        </form>
      </Dialog>
    </Card>
  );
}

export function EventServicesPage() {
  const owner = useSession()?.role === "owner";
  const qc = useQueryClient();
  const cats = useCategories();
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim());
  const [cat, setCat] = useState("");
  const [show, setShow] = useState<Show>("active");
  const list = useQuery({
    queryKey: ["ev-services", { q, cat, show }],
    queryFn: () => ev.services({ q, category_id: cat || undefined, is_active: show === "all" ? undefined : show === "active" }),
    placeholderData: (prev) => prev,
  });
  const [editing, setEditing] = useState<ServiceAdmin | "new" | null>(null);
  const [archiving, setArchiving] = useState<ServiceAdmin | null>(null);
  const [deleting, setDeleting] = useState<ServiceAdmin | null>(null);
  const done = () => qc.invalidateQueries({ queryKey: ["ev-services"] });
  const archive = useMutation({
    mutationFn: (s: ServiceAdmin) => ev.updateService(s.id, { is_active: !s.is_active }),
    onSuccess: () => { done(); setArchiving(null); },
  });
  const del = useMutation({
    mutationFn: (s: ServiceAdmin) => ev.deleteService(s.id),
    onSuccess: () => { done(); setDeleting(null); },
  });

  const columns: Column<ServiceAdmin>[] = [
    {
      key: "name", label: "Dịch vụ", primary: true, sort: (s) => s.name,
      render: (s) => (
        <span className="flex items-center gap-3">
          {s.image_urls[0] ? <img src={s.image_urls[0]} alt="" className="size-10 shrink-0 rounded-md object-cover" loading="lazy" /> : <span className="size-10 shrink-0 rounded-md bg-paper" aria-hidden />}
          <span>{s.name}</span>
        </span>
      ),
    },
    { key: "cat", label: "Nhóm", sort: (s) => s.category.name, render: (s) => s.category.name },
    { key: "price", label: "Giá tham khảo", sort: (s) => s.starting_price ?? 0, render: (s) => <span className="text-stone-600">{servicePrice(s, money)}</span> },
    { key: "prep", label: "Đặt trước", align: "right", sort: (s) => s.prep_days ?? 0, render: (s) => (s.prep_days != null ? `${s.prep_days} ngày` : "—") },
    { key: "order", label: "Thứ tự", align: "right", sort: (s) => s.display_order, render: (s) => s.display_order },
    {
      key: "state", label: "Trạng thái",
      render: (s) => !s.is_active ? <Badge tone="bg-stone-100 text-stone-600">Đã ẩn</Badge> : s.is_available ? <Badge tone="bg-sage-100 text-sage-800">Đang nhận</Badge> : <Badge tone="bg-amber-50 text-amber-800">Tạm ngưng nhận</Badge>,
    },
    ...(owner ? [{
      key: "act", label: "", align: "right" as const,
      render: (s: ServiceAdmin) => (
        <span className="inline-flex">
          <button type="button" onClick={(e) => { e.stopPropagation(); setArchiving(s); }} className="min-h-11 rounded-md px-2.5 text-xs font-medium text-stone-600 hover:bg-stone-100 md:min-h-9">{s.is_active ? "Ẩn" : "Hiện lại"}</button>
          <button type="button" onClick={(e) => { e.stopPropagation(); setDeleting(s); }} className="min-h-11 rounded-md px-2.5 text-xs font-medium text-red-700 hover:bg-red-50 md:min-h-9">Xóa</button>
        </span>
      ),
    }] : []),
  ];

  return (
    <div className="space-y-6">
      <div>
        <Crumbs items={[{ to: "/admin/su-kien", label: "Sự kiện" }, { label: "Dịch vụ" }]} />
        <PageTitle sub="Những dịch vụ khách thấy ở trang Dịch vụ sự kiện" action={owner && <Button onClick={() => setEditing("new")} disabled={!cats.data?.length}>Thêm dịch vụ</Button>}>
          Catalog dịch vụ
        </PageTitle>
      </div>
      <Card>
        <Toolbar search={search} onSearch={setSearch} placeholder="Tìm theo tên dịch vụ…">
          <label className="flex items-center gap-2 text-sm">
            <span className="sr-only">Nhóm</span>
            <select value={cat} onChange={(e) => setCat(e.target.value)} className={`${inputCls} w-auto`}>
              <option value="">Mọi nhóm</option>
              {cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </label>
          <FilterSelect<Show> label="Trạng thái" value={show} onChange={setShow}
            options={[{ value: "active", label: "Đang hiện" }, { value: "inactive", label: "Đã ẩn" }, { value: "all", label: "Tất cả" }]} />
        </Toolbar>
        {list.isPending ? <Loading /> : list.error ? <ErrorBox message={friendlyError(list.error)} onRetry={() => list.refetch()} /> : (
          <>
            <DataTable rows={list.data.items} columns={columns} rowKey={(s) => s.id} onRowClick={owner ? (s) => setEditing(s) : undefined}
              empty={q || cat || show !== "active" ? "Không có dịch vụ nào khớp bộ lọc." : owner ? "Chưa có dịch vụ nào. Bấm \"Thêm dịch vụ\" để tạo dịch vụ đầu tiên." : "Chưa có dịch vụ nào."} />
            {list.data.total > list.data.items.length && <p className="mt-3 text-sm text-muted">Đang hiện {list.data.items.length}/{list.data.total} dịch vụ. Thu hẹp bộ lọc để xem phần còn lại.</p>}
          </>
        )}
      </Card>
      <CategoriesCard owner={owner} />

      <Dialog wide open={editing !== null} title={editing === "new" ? "Thêm dịch vụ" : "Sửa dịch vụ"} onClose={() => setEditing(null)}>
        {editing !== null && cats.data && <ServiceForm key={editing === "new" ? "new" : editing.id} initial={editing === "new" ? null : editing} categories={cats.data} onClose={() => setEditing(null)} />}
      </Dialog>
      <ConfirmDialog open={archiving !== null} title={archiving?.is_active ? "Ẩn dịch vụ?" : "Hiện lại dịch vụ?"} confirmLabel={archiving?.is_active ? "Ẩn dịch vụ" : "Hiện lại"}
        busy={archive.isPending} error={archive.error ? friendlyError(archive.error) : null}
        onConfirm={() => archiving && archive.mutate(archiving)} onClose={() => { setArchiving(null); archive.reset(); }}>
        <p>{archiving?.is_active ? <>Khách sẽ không thấy <b className="font-medium">{archiving?.name}</b> nữa. Báo giá cũ có dịch vụ này vẫn giữ nguyên.</> : <>Khách sẽ thấy lại <b className="font-medium">{archiving?.name}</b>.</>}</p>
      </ConfirmDialog>
      <ConfirmDialog open={deleting !== null} title="Xóa hẳn dịch vụ?" confirmLabel="Xóa" danger busy={del.isPending}
        error={del.error ? friendlyError(del.error) : null} onConfirm={() => deleting && del.mutate(deleting)} onClose={() => { setDeleting(null); del.reset(); }}>
        <p>Chỉ xóa được dịch vụ chưa nằm trong gói hay báo giá nào. Đã dùng rồi thì hệ thống sẽ từ chối, khi đó bạn chọn "Ẩn".</p>
      </ConfirmDialog>
    </div>
  );
}
