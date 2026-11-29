import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { flowerDot } from "../../components/BouquetArt";
import { TrashIcon } from "../../components/icons";
import { Button, ErrorBox, Loading, btnCls } from "../../components/ui";
import { friendlyError } from "../../lib/errors";
import { dateTime, money } from "../../lib/format";
import { admin, useSession, type AdminTemplate, type RecipeItem } from "../api";
import { ActiveBadge, Card, ConfirmDialog, DataTable, Field, FilterSelect, Note, Notice, PageTitle, Toolbar, fold, inputCls, type Column } from "../ui";

type Show = "active" | "inactive" | "all";
const stems = (t: AdminTemplate) => t.items.reduce((n, i) => n + i.quantity, 0);

export function TemplatesPage() {
  const owner = useSession()?.role === "owner";
  const navigate = useNavigate();
  const list = useQuery({ queryKey: ["admin-templates"], queryFn: admin.templates });
  const [search, setSearch] = useState("");
  const [show, setShow] = useState<Show>("all");

  if (list.isPending) return <Loading />;
  if (list.error) return <ErrorBox message={friendlyError(list.error)} onRetry={() => list.refetch()} />;

  const q = fold(search.trim());
  const rows = list.data.filter(
    (t) =>
      (show === "all" || t.is_active === (show === "active")) &&
      (!q || fold(t.name).includes(q) || t.items.some((i) => fold(i.flower_type.name).includes(q))),
  );
  const columns: Column<AdminTemplate>[] = [
    { key: "name", label: "Mẫu", primary: true, sort: (t) => t.name, render: (t) => t.name },
    {
      key: "recipe",
      label: "Công thức",
      render: (t) => (
        <span className="inline-flex items-center gap-2">
          <span className="flex -space-x-1">
            {t.items.slice(0, 5).map((i) => (
              <span key={i.flower_type.id} className="size-3 rounded-full ring-2 ring-white" style={{ background: flowerDot(i.flower_type.name, i.flower_type.color) }} aria-hidden />
            ))}
          </span>
          <span className="tabular-nums text-stone-600">{stems(t)} cành</span>
        </span>
      ),
    },
    {
      key: "price",
      label: "Giá bán",
      align: "right",
      sort: (t) => t.price,
      render: (t) => (
        <span className="inline-flex items-center gap-2">
          {t.current_discount_pct > 0 && <span className="rounded-md bg-brand-100 px-1.5 py-0.5 text-xs font-medium text-brand-800">−{t.current_discount_pct}%</span>}
          {money(t.price)}
        </span>
      ),
    },
    { key: "updated", label: "Cập nhật", sort: (t) => t.updated_at, render: (t) => <span className="text-stone-600">{dateTime(t.updated_at)}</span> },
    { key: "status", label: "Trạng thái", render: (t) => <ActiveBadge active={t.is_active} on="Đang bán" off="Ngừng bán" /> },
  ];

  return (
    <div className="space-y-6">
      <PageTitle sub="Mẫu khách đặt ở cửa hàng: giá, mô tả và công thức cành" action={owner && <Link to="/admin/mau-bo/moi" className={btnCls("primary")}>Tạo mẫu mới</Link>}>
        Mẫu bó hoa
      </PageTitle>
      <Card>
        <Toolbar search={search} onSearch={setSearch} placeholder="Tìm theo tên mẫu hoặc loại hoa…">
          <FilterSelect<Show> label="Trạng thái" value={show} onChange={setShow}
            options={[{ value: "all", label: "Tất cả" }, { value: "active", label: "Đang bán" }, { value: "inactive", label: "Ngừng bán" }]} />
        </Toolbar>
        <DataTable rows={rows} columns={columns} rowKey={(t) => t.id} onRowClick={(t) => navigate(`/admin/mau-bo/${t.id}`)}
          empty={list.data.length ? "Không có mẫu nào khớp bộ lọc." : "Chưa có mẫu bó nào."} />
      </Card>
    </div>
  );
}

interface Draft {
  name: string;
  slug: string;
  description: string;
  image_url: string;
  price: number;
  discount_locked: boolean;
  items: RecipeItem[];
}
const toDraft = (t: AdminTemplate): Draft => ({
  name: t.name,
  slug: t.slug,
  description: t.description,
  image_url: t.image_url ?? "",
  price: t.price,
  discount_locked: t.discount_locked,
  items: t.items.map((i) => ({ flower_type_id: i.flower_type.id, quantity: i.quantity })),
});
const sameRecipe = (a: RecipeItem[], b: RecipeItem[]) =>
  a.length === b.length && a.every((x) => b.some((y) => y.flower_type_id === x.flower_type_id && y.quantity === x.quantity));

/** Lỗi kiểm tra ngay trên form (backend vẫn kiểm tra lại). */
function validate(d: Draft): Partial<Record<"name" | "slug" | "price" | "items", string>> {
  const e: Partial<Record<"name" | "slug" | "price" | "items", string>> = {};
  if (!d.name.trim()) e.name = "Nhập tên mẫu.";
  if (d.slug && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(d.slug)) e.slug = "Chỉ chữ thường không dấu, số và dấu gạch ngang (vd. hong-do-20-canh).";
  if (!(d.price > 0)) e.price = "Giá bán phải lớn hơn 0.";
  const filled = d.items.filter((i) => i.flower_type_id);
  if (filled.length === 0) e.items = "Công thức cần ít nhất một loại hoa.";
  else if (new Set(filled.map((i) => i.flower_type_id)).size !== filled.length) e.items = "Mỗi loại hoa chỉ xuất hiện một lần.";
  else if (filled.some((i) => !(i.quantity >= 1 && i.quantity <= 500))) e.items = "Số cành mỗi dòng từ 1 đến 500.";
  return e;
}

function Editor({ template }: { template: AdminTemplate | null }) {
  const owner = useSession()?.role === "owner";
  const qc = useQueryClient();
  const navigate = useNavigate();
  const flowers = useQuery({ queryKey: ["flower-types"], queryFn: admin.flowerTypes });
  const [d, setD] = useState<Draft>(
    template ? toDraft(template) : { name: "", slug: "", description: "", image_url: "", price: 300000, discount_locked: false, items: [{ flower_type_id: 0, quantity: 10 }] },
  );
  const [touched, setTouched] = useState(false);
  const [saved, setSaved] = useState(false);
  const [toggling, setToggling] = useState(false);
  const errors = validate(d);
  const invalid = Object.keys(errors).length > 0;
  const readOnly = !owner;

  const save = useMutation({
    mutationFn: async () => {
      const items = d.items.filter((i) => i.flower_type_id);
      const info = {
        name: d.name.trim(),
        description: d.description.trim(),
        image_url: d.image_url.trim() || null,
        price: d.price,
        discount_locked: d.discount_locked,
      };
      if (!template) return admin.createTemplate({ ...info, slug: d.slug.trim() || null, items });
      let out = await admin.updateTemplate(template.id, { ...info, ...(d.slug && d.slug !== template.slug ? { slug: d.slug } : {}) });
      if (!sameRecipe(items, toDraft(template).items)) out = await admin.replaceRecipe(template.id, items);
      return out;
    },
    onSuccess: (t) => {
      qc.invalidateQueries({ queryKey: ["admin-templates"] });
      qc.setQueryData(["admin-template", t.id], t);
      qc.invalidateQueries({ queryKey: ["tpl-cost", t.id] });
      qc.invalidateQueries({ queryKey: ["tpl-history", t.id] });
      setSaved(true);
      if (!template) navigate(`/admin/mau-bo/${t.id}`, { replace: true });
      else setD(toDraft(t));
    },
  });
  const toggle = useMutation({
    mutationFn: () => admin.updateTemplate(template!.id, { is_active: !template!.is_active }),
    onSuccess: (t) => {
      qc.setQueryData(["admin-template", t.id], t);
      qc.invalidateQueries({ queryKey: ["admin-templates"] });
      setToggling(false);
    },
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    setSaved(false);
    if (!invalid) save.mutate();
  };
  const setItem = (k: number, patch: Partial<RecipeItem>) => setD({ ...d, items: d.items.map((it, j) => (j === k ? { ...it, ...patch } : it)) });
  const activeFlowers = (flowers.data ?? []).filter((f) => f.is_active);
  const usedIds = new Set(d.items.map((i) => i.flower_type_id));
  const err = (k: keyof typeof errors) => (touched ? errors[k] : undefined);

  return (
    <form onSubmit={submit} className="space-y-6" noValidate>
      <PageTitle
        sub={template ? <>Đường dẫn <span className="tabular-nums">/mau/{template.slug}</span></> : "Mẫu mới sẽ hiện ở cửa hàng ngay khi lưu"}
        action={template && <ActiveBadge active={template.is_active} on="Đang bán" off="Ngừng bán" />}
      >
        {template ? template.name : "Tạo mẫu bó hoa"}
      </PageTitle>
      {saved && !save.isPending && <Notice>Đã lưu mẫu.</Notice>}

      <div className="grid items-start gap-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="space-y-4">
          <Card title="Thông tin">
            <fieldset disabled={readOnly} className="space-y-4">
              <Field label="Tên mẫu" error={err("name")}>
                <input value={d.name} maxLength={120} onChange={(e) => setD({ ...d, name: e.target.value })} className={inputCls} aria-invalid={!!err("name")} />
              </Field>
              <Field label="Đường dẫn (slug)" hint={template ? "Đổi đường dẫn sẽ làm link cũ không mở được nữa" : "Bỏ trống để tự tạo từ tên"} error={err("slug")}>
                <input value={d.slug} maxLength={140} onChange={(e) => setD({ ...d, slug: e.target.value.toLowerCase() })} className={inputCls} placeholder="vd. hong-do-20-canh" aria-invalid={!!err("slug")} />
              </Field>
              <Field label="Mô tả cho khách">
                <textarea rows={4} maxLength={5000} value={d.description} onChange={(e) => setD({ ...d, description: e.target.value })} className={`${inputCls} py-2`} />
              </Field>
              <Field label="Link ảnh (tùy chọn)" hint="Bỏ trống: cửa hàng tự vẽ hình bó theo màu các loại hoa">
                <input type="url" value={d.image_url} onChange={(e) => setD({ ...d, image_url: e.target.value })} className={inputCls} placeholder="https://…" />
              </Field>
            </fieldset>
          </Card>

          <Card title="Công thức">
            <fieldset disabled={readOnly}>
              <legend className="sr-only">Các loại hoa trong một bó</legend>
              <ul className="space-y-2">
                {d.items.map((it, k) => (
                  <li key={k} className="flex items-center gap-2">
                    <select value={it.flower_type_id || ""} onChange={(e) => setItem(k, { flower_type_id: +e.target.value })} className={`${inputCls} min-w-0 flex-1`} aria-label={`Loại hoa dòng ${k + 1}`}>
                      <option value="">Chọn loại hoa…</option>
                      {(flowers.data ?? [])
                        .filter((f) => f.is_active || f.id === it.flower_type_id)
                        .map((f) => (
                          <option key={f.id} value={f.id} disabled={usedIds.has(f.id) && f.id !== it.flower_type_id}>{f.name}</option>
                        ))}
                    </select>
                    <input type="number" min={1} max={500} value={it.quantity} onChange={(e) => setItem(k, { quantity: +e.target.value })} className={`${inputCls} w-20 tabular-nums`} aria-label={`Số cành dòng ${k + 1}`} />
                    <span className="hidden text-sm text-muted sm:inline">cành</span>
                    {!readOnly && (
                      <button type="button" onClick={() => setD({ ...d, items: d.items.filter((_, j) => j !== k) })} disabled={d.items.length === 1}
                        className="flex size-11 shrink-0 items-center justify-center rounded-md text-stone-500 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-30" aria-label={`Xóa dòng ${k + 1}`}>
                        <TrashIcon className="size-[18px]" />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
              {err("items") && <p className="mt-2 text-xs text-red-700">{err("items")}</p>}
              {!readOnly && (
                <Button type="button" variant="ghost" className="mt-2" disabled={d.items.length >= Math.min(30, activeFlowers.length)}
                  onClick={() => setD({ ...d, items: [...d.items, { flower_type_id: 0, quantity: 1 }] })}>
                  + Thêm loại hoa
                </Button>
              )}
              <Note>Tổng {d.items.reduce((n, i) => n + (i.flower_type_id ? i.quantity : 0), 0)} cành mỗi bó. Đổi công thức không ảnh hưởng đơn đã đặt.</Note>
            </fieldset>
          </Card>
        </div>

        <div className="space-y-4">
          <Card title="Giá bán">
            <fieldset disabled={readOnly} className="space-y-4">
              <Field label="Giá bán (đ)" error={err("price")}>
                <input type="number" min={1000} step={1000} value={d.price} onChange={(e) => setD({ ...d, price: +e.target.value })} className={`${inputCls} tabular-nums`} aria-invalid={!!err("price")} />
              </Field>
              <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm">
                <input type="checkbox" checked={d.discount_locked} onChange={(e) => setD({ ...d, discount_locked: e.target.checked })} className="size-5 accent-brand-700" />
                Không áp giảm giá động cho mẫu này
              </label>
            </fieldset>
            {template && owner && <CostBox id={template.id} />}
          </Card>
          {template && owner && <PriceHistory id={template.id} />}
        </div>
      </div>

      {save.error && <ErrorBox message={friendlyError(save.error)} />}
      {owner && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <Link to="/admin/mau-bo" className="inline-flex min-h-11 items-center text-sm text-muted transition hover:text-ink">← Danh sách mẫu</Link>
          <div className="flex flex-wrap gap-2">
            {template && (
              <Button type="button" variant={template.is_active ? "danger" : "secondary"} onClick={() => setToggling(true)}>
                {template.is_active ? "Ngừng bán" : "Bán lại"}
              </Button>
            )}
            <Button type="submit" loading={save.isPending}>{template ? "Lưu thay đổi" : "Tạo mẫu"}</Button>
          </div>
        </div>
      )}
      {!owner && <Link to="/admin/mau-bo" className="inline-flex min-h-11 items-center text-sm text-muted transition hover:text-ink">← Danh sách mẫu</Link>}

      {template && (
        <ConfirmDialog
          open={toggling}
          title={template.is_active ? "Ngừng bán mẫu này?" : "Bán lại mẫu này?"}
          confirmLabel={template.is_active ? "Ngừng bán" : "Bán lại"}
          danger={template.is_active}
          busy={toggle.isPending}
          error={toggle.error ? friendlyError(toggle.error) : null}
          onConfirm={() => toggle.mutate()}
          onClose={() => { setToggling(false); toggle.reset(); }}
        >
          <p>
            {template.is_active
              ? "Mẫu sẽ ẩn khỏi cửa hàng và khách không đặt thêm được. Đơn đã đặt vẫn giữ nguyên."
              : "Mẫu sẽ hiện lại ở cửa hàng."}
          </p>
        </ConfirmDialog>
      )}
    </form>
  );
}

const WARNING_LABEL: Record<string, string> = {
  BELOW_COST: "Giá bán thấp hơn giá vốn",
  LOW_MARGIN_AT_MAX_DISCOUNT: "Nếu giảm tối đa, biên lợi nhuận dưới ngưỡng",
};

function CostBox({ id }: { id: number }) {
  const cost = useQuery({ queryKey: ["tpl-cost", id], queryFn: () => admin.templateCost(id) });
  if (!cost.data) return null;
  const c = cost.data;
  return (
    <div className="mt-4 space-y-2 border-t border-line pt-4 text-sm">
      <dl className="grid grid-cols-2 gap-y-1">
        <dt className="text-muted">Giá vốn hiện tại</dt><dd className="text-right tabular-nums">{money(c.cost)}</dd>
        <dt className="text-muted">Lãi trên vốn</dt><dd className="text-right tabular-nums">{c.margin_pct != null ? `${c.margin_pct}%` : "—"}</dd>
        <dt className="text-muted">Giá sàn</dt><dd className="text-right tabular-nums">{money(c.price_floor)}</dd>
        <dt className="text-muted">Thấp nhất sau giảm</dt><dd className="text-right tabular-nums">{money(c.lowest_price_after_discount)}</dd>
      </dl>
      {c.warnings.map((w) => <Notice key={w} tone="warn">{WARNING_LABEL[w] ?? w}</Notice>)}
      <p className="text-xs text-muted">Tính theo giá các lô đang có của công thức đã lưu.</p>
    </div>
  );
}

function PriceHistory({ id }: { id: number }) {
  const h = useQuery({ queryKey: ["tpl-history", id], queryFn: () => admin.priceHistory(id) });
  return (
    <Card title="Lịch sử giá">
      {!h.data?.length ? <p className="text-sm text-muted">Chưa đổi giá lần nào.</p> : (
        <ol className="space-y-1.5 text-sm">
          {h.data.slice().reverse().slice(0, 8).map((p, k) => (
            <li key={k} className="flex justify-between gap-3">
              <span className="tabular-nums">{money(p.old_price)} → <b className="font-medium">{money(p.new_price)}</b></span>
              <span className="shrink-0 text-muted">{dateTime(p.changed_at)}</span>
            </li>
          ))}
        </ol>
      )}
    </Card>
  );
}

export function TemplateEditorPage() {
  const { id } = useParams();
  const num = id ? Number(id) : NaN;
  const t = useQuery({ queryKey: ["admin-template", num], queryFn: () => admin.template(num), enabled: Number.isFinite(num) });
  if (!id) return <Editor template={null} />;
  if (!Number.isFinite(num)) return <ErrorBox message="Mẫu không hợp lệ." />;
  if (t.isPending) return <Loading />;
  if (t.error) return <ErrorBox message={friendlyError(t.error)} onRetry={() => t.refetch()} />;
  return <Editor key={t.data.id} template={t.data} />;
}
