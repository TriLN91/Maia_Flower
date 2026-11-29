import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { flowerDot } from "../../components/BouquetArt";
import { Button, ErrorBox, Loading } from "../../components/ui";
import { friendlyError } from "../../lib/errors";
import { money } from "../../lib/format";
import { admin, useSession, type FlowerType, type FlowerTypeInput } from "../api";
import { ActiveBadge, Card, ConfirmDialog, DataTable, Dialog, Field, FilterSelect, PageTitle, Toolbar, fold, inputCls, type Column } from "../ui";

type Show = "active" | "inactive" | "all";
const EMPTY: FlowerTypeInput = { name: "", color: "", reference_cost: 0, vase_life_days: 5, image_url: null };

function FlowerForm({ initial, onClose }: { initial: FlowerType | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState<FlowerTypeInput>(initial ? { name: initial.name, color: initial.color, reference_cost: initial.reference_cost, vase_life_days: initial.vase_life_days, image_url: initial.image_url } : EMPTY);
  const save = useMutation({
    mutationFn: () => {
      const body = { ...f, name: f.name.trim(), color: f.color.trim(), image_url: f.image_url?.trim() || null };
      return initial ? admin.updateFlowerType(initial.id, body) : admin.createFlowerType(body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["flower-types"] });
      qc.invalidateQueries({ queryKey: ["inventory"] });
      onClose();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4" id="flower-form">
      <Field label="Tên loại hoa">
        <input required maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} placeholder="vd. Hồng đỏ Đà Lạt" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Màu" hint="Dùng cho chấm màu và bộ lọc màu ở cửa hàng">
          <input required maxLength={40} value={f.color} onChange={(e) => setF({ ...f, color: e.target.value })} className={inputCls} placeholder="vd. đỏ" />
        </Field>
        <Field label="Số ngày tươi" hint="Từ lúc nhập đến khi hết hạn (1–60)">
          <input type="number" required min={1} max={60} value={f.vase_life_days} onChange={(e) => setF({ ...f, vase_life_days: +e.target.value })} className={`${inputCls} tabular-nums`} />
        </Field>
      </div>
      <Field label="Giá vốn tham khảo (đ/cành)" hint="Dùng khi chưa có lô nhập; giá vốn thật lấy từ các lô">
        <input type="number" required min={0} step={100} value={f.reference_cost} onChange={(e) => setF({ ...f, reference_cost: +e.target.value })} className={`${inputCls} tabular-nums`} />
      </Field>
      <Field label="Link ảnh (tùy chọn)" hint="Địa chỉ http(s) tới ảnh loại hoa">
        <input type="url" value={f.image_url ?? ""} onChange={(e) => setF({ ...f, image_url: e.target.value })} className={inputCls} placeholder="https://…" />
      </Field>
      {save.error && <ErrorBox message={friendlyError(save.error)} />}
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="secondary" onClick={onClose}>Hủy</Button>
        <Button type="submit" loading={save.isPending}>{initial ? "Lưu thay đổi" : "Thêm loại hoa"}</Button>
      </div>
    </form>
  );
}

export function FlowerTypesPage() {
  const owner = useSession()?.role === "owner";
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["flower-types"], queryFn: admin.flowerTypes });
  const [search, setSearch] = useState("");
  const [show, setShow] = useState<Show>("active");
  const [editing, setEditing] = useState<FlowerType | "new" | null>(null);
  const [toggling, setToggling] = useState<FlowerType | null>(null);
  const toggle = useMutation({
    mutationFn: (t: FlowerType) => admin.updateFlowerType(t.id, { is_active: !t.is_active }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["flower-types"] });
      setToggling(null);
    },
  });

  if (list.isPending) return <Loading />;
  if (list.error) return <ErrorBox message={friendlyError(list.error)} onRetry={() => list.refetch()} />;

  const q = fold(search.trim());
  const rows = list.data.filter(
    (f) => (show === "all" || f.is_active === (show === "active")) && (!q || fold(f.name).includes(q) || fold(f.color).includes(q)),
  );
  const columns: Column<FlowerType>[] = [
    {
      key: "name",
      label: "Loại hoa",
      primary: true,
      sort: (f) => f.name,
      render: (f) => (
        <span className="inline-flex items-center gap-2">
          <span className="size-3 shrink-0 rounded-full ring-1 ring-black/10" style={{ background: flowerDot(f.name, f.color) }} aria-hidden />
          {f.name}
        </span>
      ),
    },
    { key: "color", label: "Màu", sort: (f) => f.color, render: (f) => f.color },
    { key: "life", label: "Ngày tươi", align: "right", sort: (f) => f.vase_life_days, render: (f) => `${f.vase_life_days} ngày` },
    { key: "cost", label: "Giá vốn TK", align: "right", sort: (f) => f.reference_cost, render: (f) => money(f.reference_cost) },
    { key: "status", label: "Trạng thái", render: (f) => <ActiveBadge active={f.is_active} /> },
  ];
  if (owner)
    columns.push({
      key: "act",
      label: "",
      align: "right",
      render: (f) => (
        <button type="button" onClick={(e) => { e.stopPropagation(); setToggling(f); }}
          className="min-h-11 rounded-md px-2.5 text-xs md:min-h-9 font-medium text-stone-600 transition hover:bg-stone-100 hover:text-ink">
          {f.is_active ? "Ngừng dùng" : "Dùng lại"}
        </button>
      ),
    });

  return (
    <div className="space-y-6">
      <PageTitle sub="Danh mục hoa bán theo cành: màu, số ngày tươi, giá vốn tham khảo" action={owner && <Button onClick={() => setEditing("new")}>Thêm loại hoa</Button>}>
        Loại hoa
      </PageTitle>
      <Card>
        <Toolbar search={search} onSearch={setSearch} placeholder="Tìm theo tên hoặc màu…">
          <FilterSelect<Show> label="Trạng thái" value={show} onChange={setShow}
            options={[{ value: "active", label: "Đang dùng" }, { value: "inactive", label: "Ngừng dùng" }, { value: "all", label: "Tất cả" }]} />
        </Toolbar>
        <DataTable rows={rows} columns={columns} rowKey={(f) => f.id} onRowClick={owner ? (f) => setEditing(f) : undefined}
          empty={list.data.length ? "Không có loại hoa nào khớp bộ lọc." : "Chưa có loại hoa nào. Thêm loại đầu tiên để bắt đầu nhập lô."} />
      </Card>

      <Dialog open={editing !== null} title={editing === "new" ? "Thêm loại hoa" : "Sửa loại hoa"} onClose={() => setEditing(null)}>
        {editing !== null && <FlowerForm key={editing === "new" ? "new" : editing.id} initial={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      </Dialog>
      <ConfirmDialog
        open={toggling !== null}
        title={toggling?.is_active ? "Ngừng dùng loại hoa?" : "Dùng lại loại hoa?"}
        confirmLabel={toggling?.is_active ? "Ngừng dùng" : "Dùng lại"}
        danger={toggling?.is_active}
        busy={toggle.isPending}
        error={toggle.error ? friendlyError(toggle.error) : null}
        onConfirm={() => toggling && toggle.mutate(toggling)}
        onClose={() => { setToggling(null); toggle.reset(); }}
      >
        {toggling?.is_active ? (
          <p><b className="font-medium">{toggling.name}</b> sẽ không còn chọn được khi nhập lô hay làm công thức mẫu mới. Lô và đơn cũ giữ nguyên.</p>
        ) : (
          <p><b className="font-medium">{toggling?.name}</b> sẽ chọn được trở lại khi nhập lô và làm công thức.</p>
        )}
      </ConfirmDialog>
    </div>
  );
}
