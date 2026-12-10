import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { RECURRENCE_LABEL, packagePrice, type PackageType } from "../../../api/events";
import { TrashIcon } from "../../../components/icons";
import { Button, ErrorBox, Loading, btnCls } from "../../../components/ui";
import { friendlyError } from "../../../lib/errors";
import { money } from "../../../lib/format";
import { useTitle } from "../../../lib/title";
import { admin, useSession } from "../../api";
import { ev, type PackageAdmin, type PackageInput, type PackageItemInput } from "../../eventsApi";
import { Card, ConfirmDialog, DataTable, Field, FilterSelect, Notice, PageTitle, Toolbar, inputCls, type Column } from "../../ui";
import { Badge, Crumbs, numOrNull, useCategories, useDebounced, validUrls } from "./shared";
import { ImagesField } from "../../media";

type Show = "active" | "inactive" | "all";

export function EventPackagesPage() {
  const owner = useSession()?.role === "owner";
  const navigate = useNavigate();
  const cats = useCategories();
  const [search, setSearch] = useState("");
  const q = useDebounced(search.trim());
  const [cat, setCat] = useState("");
  const [type, setType] = useState<"" | PackageType>("");
  const [show, setShow] = useState<Show>("active");
  const list = useQuery({
    queryKey: ["ev-packages", { q, cat, type, show }],
    queryFn: () => ev.packages({ q, category_id: cat || undefined, package_type: type || undefined, is_active: show === "all" ? undefined : show === "active" }),
    placeholderData: (prev) => prev,
  });
  const columns: Column<PackageAdmin>[] = [
    {
      key: "name", label: "Gói", primary: true, sort: (p) => p.name,
      render: (p) => (
        <span className="flex items-center gap-3">
          {p.image_urls[0] ? <img src={p.image_urls[0]} alt="" className="size-10 shrink-0 rounded-md object-cover" loading="lazy" /> : <span className="size-10 shrink-0 rounded-md bg-paper" aria-hidden />}
          <span>{p.name}</span>
        </span>
      ),
    },
    { key: "cat", label: "Nhóm", sort: (p) => p.category.name, render: (p) => p.category.name },
    { key: "type", label: "Loại", render: (p) => (p.package_type === "recurring" ? `Định kỳ ${RECURRENCE_LABEL[p.recurrence ?? ""] ?? ""}` : "Một lần") },
    { key: "items", label: "Thành phần", align: "right", render: (p) => p.items.length },
    { key: "price", label: "Giá ước tính", sort: (p) => p.price_from ?? 0, render: (p) => <span className="text-stone-600">{packagePrice(p, money)}</span> },
    { key: "state", label: "Trạng thái", render: (p) => (p.is_active ? <Badge tone="bg-sage-100 text-sage-800">Đang hiện</Badge> : <Badge tone="bg-stone-100 text-stone-600">Đã ẩn</Badge>) },
  ];
  return (
    <div className="space-y-6">
      <div>
        <Crumbs items={[{ to: "/admin/su-kien", label: "Sự kiện" }, { label: "Gói dịch vụ" }]} />
        <PageTitle sub="Gói mẫu để khách tham khảo; giá trong gói là ước tính, giá chốt nằm ở báo giá"
          action={owner && <Link to="/admin/su-kien/goi/moi" className={btnCls("primary")}>Tạo gói</Link>}>
          Gói dịch vụ
        </PageTitle>
      </div>
      <Card>
        <Toolbar search={search} onSearch={setSearch} placeholder="Tìm theo tên gói…">
          <select aria-label="Nhóm" value={cat} onChange={(e) => setCat(e.target.value)} className={`${inputCls} w-auto`}>
            <option value="">Mọi nhóm</option>
            {cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <FilterSelect<"" | PackageType> label="Loại gói" value={type} onChange={setType}
            options={[{ value: "", label: "Mọi loại" }, { value: "one_time", label: "Một lần" }, { value: "recurring", label: "Định kỳ" }]} />
          <FilterSelect<Show> label="Trạng thái" value={show} onChange={setShow}
            options={[{ value: "active", label: "Đang hiện" }, { value: "inactive", label: "Đã ẩn" }, { value: "all", label: "Tất cả" }]} />
        </Toolbar>
        {list.isPending ? <Loading /> : list.error ? <ErrorBox message={friendlyError(list.error)} onRetry={() => list.refetch()} /> : (
          <DataTable rows={list.data.items} columns={columns} rowKey={(p) => p.id} onRowClick={(p) => navigate(`/admin/su-kien/goi/${p.id}`)}
            empty={q || cat || type || show !== "active" ? "Không có gói nào khớp bộ lọc." : "Chưa có gói nào."} />
        )}
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- Soạn gói
type ItemRow = PackageItemInput & { key: number };
let rowKey = 0;
const toRow = (i: PackageItemInput): ItemRow => ({ ...i, key: ++rowKey });

export function EventPackageEditorPage() {
  const { id } = useParams();
  const isNew = id === "moi";
  const pkg = useQuery({ queryKey: ["ev-package", Number(id)], queryFn: () => ev.package(Number(id)), enabled: !isNew });
  if (!isNew && pkg.isPending) return <Loading />;
  if (!isNew && pkg.error) return <ErrorBox message={friendlyError(pkg.error)} onRetry={() => pkg.refetch()} />;
  return <PackageEditor key={id} initial={isNew ? null : pkg.data!} />;
}

function PackageEditor({ initial }: { initial: PackageAdmin | null }) {
  useTitle(initial ? initial.name : "Tạo gói");
  const owner = useSession()?.role === "owner";
  const qc = useQueryClient();
  const navigate = useNavigate();
  const cats = useCategories();
  const services = useQuery({ queryKey: ["ev-services", { all: true }], queryFn: () => ev.services({ is_active: true }) });
  const templates = useQuery({ queryKey: ["templates"], queryFn: admin.templates });
  const [f, setF] = useState({
    category_id: initial?.category.id ?? 0,
    name: initial?.name ?? "",
    description: initial?.description ?? "",
    package_type: (initial?.package_type ?? "one_time") as PackageType,
    recurrence: (initial?.recurrence ?? "") as "" | "weekly" | "monthly",
    price_from: initial?.price_from != null ? String(initial.price_from) : "",
    price_to: initial?.price_to != null ? String(initial.price_to) : "",
    pricing_notes: initial?.pricing_notes ?? "",
    min_order_amount: initial?.min_order_amount != null ? String(initial.min_order_amount) : "",
    duration_hours: initial?.duration_hours != null ? String(initial.duration_hours) : "",
    decoration_areas: (initial?.decoration_areas ?? []).join("\n"),
    image_urls: initial?.image_urls ?? [],
    is_customizable: initial?.is_customizable ?? true,
    display_order: String(initial?.display_order ?? 0),
  });
  const set = <K extends keyof typeof f>(k: K, v: (typeof f)[K]) => setF((x) => ({ ...x, [k]: v }));
  const [items, setItems] = useState<ItemRow[]>((initial?.items ?? []).map((i) => toRow(i)));
  const [archiving, setArchiving] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const categoryId = f.category_id || cats.data?.find((c) => c.is_active)?.id || 0;

  const priceErr = f.price_from && f.price_to && +f.price_to < +f.price_from ? "Giá đến phải ≥ giá từ." : null;
  const recurErr = f.package_type === "recurring" && !f.recurrence ? "Chọn tần suất cho gói định kỳ." : null;
  const itemErr = items.find((i) => !i.description.trim()) ? "Mỗi thành phần cần có mô tả." : null;
  const invalid = !!(priceErr || recurErr || itemErr || !validUrls(f.image_urls));

  const save = useMutation({
    mutationFn: async () => {
      const body: PackageInput = {
        category_id: categoryId,
        name: f.name.trim(),
        description: f.description.trim(),
        package_type: f.package_type,
        recurrence: f.package_type === "recurring" ? f.recurrence || null : null,
        price_from: numOrNull(f.price_from),
        price_to: numOrNull(f.price_to),
        pricing_notes: f.pricing_notes.trim() || null,
        min_order_amount: numOrNull(f.min_order_amount),
        duration_hours: f.duration_hours.trim() ? +f.duration_hours : null,
        decoration_areas: f.decoration_areas.split("\n").map((s) => s.trim()).filter(Boolean),
        image_urls: f.image_urls,
        is_customizable: f.is_customizable,
        display_order: Math.max(0, +f.display_order || 0),
      };
      const clean = items.map(({ key: _k, ...i }) => ({ ...i, description: i.description.trim(), area: i.area?.trim() || null, unit_label: i.unit_label?.trim() || null }));
      if (!initial) return ev.createPackage({ ...body, items: clean });
      await ev.updatePackage(initial.id, body);
      return ev.replacePackageItems(initial.id, clean);
    },
    onSuccess: (p) => {
      qc.invalidateQueries({ queryKey: ["ev-packages"] });
      qc.setQueryData(["ev-package", p.id], p);
      if (!initial) navigate(`/admin/su-kien/goi/${p.id}`, { replace: true });
    },
  });
  const archive = useMutation({
    mutationFn: () => ev.updatePackage(initial!.id, { is_active: !initial!.is_active }),
    onSuccess: (p) => { qc.setQueryData(["ev-package", p.id], p); qc.invalidateQueries({ queryKey: ["ev-packages"] }); setArchiving(false); },
  });
  const del = useMutation({
    mutationFn: () => ev.deletePackage(initial!.id),
    onSuccess: () => { qc.invalidateQueries({ queryKey: ["ev-packages"] }); navigate("/admin/su-kien/goi", { replace: true }); },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!invalid) save.mutate();
  };
  const setItem = (k: number, patch: Partial<ItemRow>) => setItems((xs) => xs.map((x) => (x.key === k ? { ...x, ...patch } : x)));
  const addItem = () => setItems((xs) => [...xs, toRow({ service_id: null, template_id: null, description: "", area: null, quantity: 1, unit_label: null, is_optional: false })]);

  return (
    <form onSubmit={submit} className="space-y-6">
      <div>
        <Crumbs items={[{ to: "/admin/su-kien", label: "Sự kiện" }, { to: "/admin/su-kien/goi", label: "Gói dịch vụ" }, { label: initial ? initial.name : "Tạo gói" }]} />
        <PageTitle sub={initial ? (initial.is_active ? "Đang hiện cho khách" : "Đang ẩn với khách") : "Gói mới chỉ hiện cho khách khi đang bật"}>
          {initial ? initial.name : "Tạo gói dịch vụ"}
        </PageTitle>
      </div>
      {!owner && <Notice tone="warn">Bạn đang xem ở chế độ chỉ đọc. Chỉ chủ shop sửa được gói.</Notice>}
      <fieldset disabled={!owner} className="grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-6">
          <Card title="Thông tin gói">
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Tên gói"><input required maxLength={120} value={f.name} onChange={(e) => set("name", e.target.value)} className={inputCls} placeholder="vd. Gói cưới tiêu chuẩn" /></Field>
                <Field label="Nhóm">
                  <select required value={categoryId || ""} onChange={(e) => set("category_id", +e.target.value)} className={inputCls}>
                    {cats.data?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                  </select>
                </Field>
              </div>
              <Field label="Mô tả cho khách"><textarea maxLength={5000} rows={4} value={f.description} onChange={(e) => set("description", e.target.value)} className="field min-h-28 py-2" /></Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Loại gói">
                  <select value={f.package_type} onChange={(e) => set("package_type", e.target.value as PackageType)} className={inputCls}>
                    <option value="one_time">Một lần (tiệc, sự kiện)</option>
                    <option value="recurring">Định kỳ (nhà hàng, khách sạn)</option>
                  </select>
                </Field>
                {f.package_type === "recurring" && (
                  <Field label="Tần suất" error={recurErr}>
                    <select value={f.recurrence} onChange={(e) => set("recurrence", e.target.value as "weekly" | "monthly")} className={inputCls}>
                      <option value="">Chọn tần suất</option>
                      <option value="weekly">Hằng tuần</option>
                      <option value="monthly">Hằng tháng</option>
                    </select>
                  </Field>
                )}
              </div>
              <Field label="Khu vực trang trí" hint="Mỗi dòng một khu vực, vd. Cổng chào, Bàn gallery, Sân khấu">
                <textarea rows={3} value={f.decoration_areas} onChange={(e) => set("decoration_areas", e.target.value)} className="field min-h-24 py-2" />
              </Field>
              <ImagesField label="Ảnh gói" value={f.image_urls} onChange={(v) => set("image_urls", v)} hint="Ảnh đầu tiên là ảnh bìa trên trang khách." />
            </div>
          </Card>

          <Card title="Thành phần gói" action={owner && <Button type="button" variant="ghost" onClick={addItem} disabled={items.length >= 50}>+ Thêm thành phần</Button>}>
            {items.length === 0 ? <p className="text-sm text-muted">Chưa có thành phần. Thêm dịch vụ trong catalog, mẫu bó có sẵn hoặc mô tả tự do.</p> : (
              <ol className="space-y-3">
                {items.map((it, idx) => (
                  <li key={it.key} className="rounded-xl border border-line p-3">
                    <div className="mb-3 flex items-center justify-between">
                      <span className="text-xs font-medium text-muted">Thành phần {idx + 1}</span>
                      {owner && (
                        <button type="button" onClick={() => setItems((xs) => xs.filter((x) => x.key !== it.key))} aria-label={`Xóa thành phần ${idx + 1}`}
                          className="flex size-11 items-center justify-center rounded-md text-stone-500 transition hover:bg-red-50 hover:text-red-700">
                          <TrashIcon className="size-[18px]" />
                        </button>
                      )}
                    </div>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <Field label="Lấy từ">
                        <select
                          value={it.service_id ? `s${it.service_id}` : it.template_id ? `t${it.template_id}` : ""}
                          onChange={(e) => {
                            const v = e.target.value;
                            const s = v.startsWith("s") ? services.data?.items.find((x) => x.id === +v.slice(1)) : undefined;
                            const t = v.startsWith("t") ? templates.data?.find((x) => x.id === +v.slice(1)) : undefined;
                            setItem(it.key, {
                              service_id: s?.id ?? null,
                              template_id: t?.id ?? null,
                              description: it.description || s?.name || t?.name || "",
                              unit_label: it.unit_label || s?.unit_label || (t ? "bó" : null),
                            });
                          }}
                          className={inputCls}
                        >
                          <option value="">Mô tả tự do</option>
                          <optgroup label="Dịch vụ">
                            {services.data?.items.map((s) => <option key={s.id} value={`s${s.id}`}>{s.name}</option>)}
                          </optgroup>
                          <optgroup label="Mẫu bó có sẵn">
                            {templates.data?.filter((t) => t.is_active).map((t) => <option key={t.id} value={`t${t.id}`}>{t.name}</option>)}
                          </optgroup>
                        </select>
                      </Field>
                      <Field label="Mô tả"><input required maxLength={300} value={it.description} onChange={(e) => setItem(it.key, { description: e.target.value })} className={inputCls} /></Field>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-[1fr_6rem_7rem]">
                      <Field label="Khu vực" className="col-span-2 sm:col-span-1"><input maxLength={120} value={it.area ?? ""} onChange={(e) => setItem(it.key, { area: e.target.value })} className={inputCls} /></Field>
                      <Field label="Số lượng"><input type="number" required min={1} max={10000} value={it.quantity} onChange={(e) => setItem(it.key, { quantity: Math.max(1, +e.target.value || 1) })} className={`${inputCls} tabular-nums`} /></Field>
                      <Field label="Đơn vị"><input maxLength={40} value={it.unit_label ?? ""} onChange={(e) => setItem(it.key, { unit_label: e.target.value })} className={inputCls} /></Field>
                    </div>
                    <label className="mt-2 flex min-h-11 items-center gap-3 text-sm">
                      <input type="checkbox" checked={it.is_optional} onChange={(e) => setItem(it.key, { is_optional: e.target.checked })} className="size-5 accent-brand-700" />
                      Tùy chọn thêm (không nằm trong giá ước tính)
                    </label>
                  </li>
                ))}
              </ol>
            )}
            {itemErr && <p className="mt-2 text-xs text-red-700">{itemErr}</p>}
          </Card>
        </div>

        <div className="space-y-6 lg:sticky lg:top-6">
          <Card title="Giá ước tính">
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <Field label="Từ (đ)" hint={f.price_from ? money(+f.price_from) : undefined}><input type="number" min={0} step={1} value={f.price_from} onChange={(e) => set("price_from", e.target.value)} className={`${inputCls} tabular-nums`} /></Field>
                <Field label="Đến (đ)" hint={f.price_to ? money(+f.price_to) : undefined} error={priceErr}><input type="number" min={0} step={1} value={f.price_to} onChange={(e) => set("price_to", e.target.value)} className={`${inputCls} tabular-nums`} /></Field>
              </div>
              <Field label="Ghi chú giá" hint="vd. Chưa gồm VAT, phụ thu ngoài nội thành"><textarea maxLength={2000} rows={2} value={f.pricing_notes} onChange={(e) => set("pricing_notes", e.target.value)} className="field min-h-20 py-2" /></Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Đơn tối thiểu (đ)"><input type="number" min={0} step={1} value={f.min_order_amount} onChange={(e) => set("min_order_amount", e.target.value)} className={`${inputCls} tabular-nums`} /></Field>
                <Field label="Thời lượng (giờ)"><input type="number" min={0.5} max={744} step={0.5} value={f.duration_hours} onChange={(e) => set("duration_hours", e.target.value)} className={`${inputCls} tabular-nums`} /></Field>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Thứ tự hiển thị"><input type="number" min={0} max={10000} value={f.display_order} onChange={(e) => set("display_order", e.target.value)} className={`${inputCls} tabular-nums`} /></Field>
              </div>
              <label className="flex min-h-11 items-center gap-3 text-sm">
                <input type="checkbox" checked={f.is_customizable} onChange={(e) => set("is_customizable", e.target.checked)} className="size-5 accent-brand-700" />
                Khách được điều chỉnh thành phần
              </label>
            </div>
          </Card>
          {owner && (
            <div className="space-y-3">
              {save.error && <ErrorBox message={friendlyError(save.error)} />}
              {save.isSuccess && initial && <Notice>Đã lưu gói.</Notice>}
              <Button type="submit" className="w-full" loading={save.isPending} disabled={invalid}>{initial ? "Lưu gói" : "Tạo gói"}</Button>
              {initial && (
                <div className="flex gap-2">
                  <Button type="button" variant="secondary" className="flex-1" onClick={() => setArchiving(true)}>{initial.is_active ? "Ẩn gói" : "Hiện lại"}</Button>
                  <Button type="button" variant="danger" className="flex-1" onClick={() => setDeleting(true)}>Xóa</Button>
                </div>
              )}
            </div>
          )}
        </div>
      </fieldset>
      {initial && (
        <>
          <ConfirmDialog open={archiving} title={initial.is_active ? "Ẩn gói?" : "Hiện lại gói?"} confirmLabel={initial.is_active ? "Ẩn gói" : "Hiện lại"} busy={archive.isPending}
            error={archive.error ? friendlyError(archive.error) : null} onConfirm={() => archive.mutate()} onClose={() => { setArchiving(false); archive.reset(); }}>
            <p>{initial.is_active ? "Khách sẽ không thấy gói này nữa. Yêu cầu và báo giá cũ vẫn giữ nguyên." : "Khách sẽ thấy lại gói này."}</p>
          </ConfirmDialog>
          <ConfirmDialog open={deleting} title="Xóa hẳn gói?" confirmLabel="Xóa" danger busy={del.isPending}
            error={del.error ? friendlyError(del.error) : null} onConfirm={() => del.mutate()} onClose={() => { setDeleting(false); del.reset(); }}>
            <p>Chỉ xóa được gói chưa có khách chọn trong yêu cầu. Đã có rồi thì chọn "Ẩn gói".</p>
          </ConfirmDialog>
        </>
      )}
    </form>
  );
}
