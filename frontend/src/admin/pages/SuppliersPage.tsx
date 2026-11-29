import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Button, ErrorBox, Loading } from "../../components/ui";
import { friendlyError } from "../../lib/errors";
import { admin, useSession, type Supplier, type SupplierInput } from "../api";
import { ActiveBadge, Card, ConfirmDialog, DataTable, Dialog, Field, FilterSelect, PageTitle, Toolbar, fold, inputCls, type Column } from "../ui";

type Show = "active" | "inactive" | "all";

function SupplierForm({ initial, onClose }: { initial: Supplier | null; onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState<SupplierInput>({ name: initial?.name ?? "", phone: initial?.phone ?? "", note: initial?.note ?? "" });
  const save = useMutation({
    mutationFn: () => {
      const body = { name: f.name.trim(), phone: f.phone?.trim() || null, note: f.note?.trim() || null };
      return initial ? admin.updateSupplier(initial.id, body) : admin.createSupplier(body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["suppliers"] });
      onClose();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Tên nhà cung cấp">
        <input required maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} placeholder="vd. Vườn hoa Đà Lạt" />
      </Field>
      <Field label="Số điện thoại (tùy chọn)" hint="8–20 chữ số, có thể có dấu cách hoặc dấu chấm">
        <input type="tel" inputMode="tel" pattern="\+?[0-9 .\-]{8,20}" value={f.phone ?? ""} onChange={(e) => setF({ ...f, phone: e.target.value })} className={inputCls} />
      </Field>
      <Field label="Ghi chú (tùy chọn)" hint="Giờ giao, loại hoa thế mạnh, điều kiện thanh toán…">
        <textarea rows={3} maxLength={2000} value={f.note ?? ""} onChange={(e) => setF({ ...f, note: e.target.value })} className={`${inputCls} py-2`} />
      </Field>
      {save.error && <ErrorBox message={friendlyError(save.error)} />}
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="secondary" onClick={onClose}>Hủy</Button>
        <Button type="submit" loading={save.isPending}>{initial ? "Lưu thay đổi" : "Thêm nhà cung cấp"}</Button>
      </div>
    </form>
  );
}

export function SuppliersPage() {
  const owner = useSession()?.role === "owner";
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["suppliers"], queryFn: admin.suppliers });
  const [search, setSearch] = useState("");
  const [show, setShow] = useState<Show>("active");
  const [editing, setEditing] = useState<Supplier | "new" | null>(null);
  const [toggling, setToggling] = useState<Supplier | null>(null);
  const toggle = useMutation({
    mutationFn: (s: Supplier) => admin.updateSupplier(s.id, { is_active: !s.is_active }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["suppliers"] });
      setToggling(null);
    },
  });

  if (list.isPending) return <Loading />;
  if (list.error) return <ErrorBox message={friendlyError(list.error)} onRetry={() => list.refetch()} />;

  const q = fold(search.trim());
  const rows = list.data.filter(
    (s) => (show === "all" || s.is_active === (show === "active")) && (!q || fold(s.name).includes(q) || (s.phone ?? "").includes(q)),
  );
  const columns: Column<Supplier>[] = [
    { key: "name", label: "Nhà cung cấp", primary: true, sort: (s) => s.name, render: (s) => s.name },
    { key: "phone", label: "Điện thoại", render: (s) => s.phone ? <a href={`tel:${s.phone}`} onClick={(e) => e.stopPropagation()} className="-my-3 inline-flex min-h-11 items-center tabular-nums text-brand-700 md:my-0 md:min-h-0">{s.phone}</a> : <span className="text-stone-500">—</span> },
    { key: "note", label: "Ghi chú", render: (s) => <span className="line-clamp-1 max-w-xs text-stone-600">{s.note || "—"}</span> },
    { key: "status", label: "Trạng thái", render: (s) => <ActiveBadge active={s.is_active} on="Đang hợp tác" off="Ngừng" /> },
  ];
  if (owner)
    columns.push({
      key: "act",
      label: "",
      align: "right",
      render: (s) => (
        <button type="button" onClick={(e) => { e.stopPropagation(); setToggling(s); }}
          className="min-h-11 rounded-md px-2.5 text-xs md:min-h-9 font-medium text-stone-600 transition hover:bg-stone-100 hover:text-ink">
          {s.is_active ? "Ngừng hợp tác" : "Hợp tác lại"}
        </button>
      ),
    });

  return (
    <div className="space-y-6">
      <PageTitle sub="Nơi Maia nhập hoa; chọn khi nhập lô mới" action={owner && <Button onClick={() => setEditing("new")}>Thêm nhà cung cấp</Button>}>
        Nhà cung cấp
      </PageTitle>
      <Card>
        <Toolbar search={search} onSearch={setSearch} placeholder="Tìm theo tên hoặc số điện thoại…">
          <FilterSelect<Show> label="Trạng thái" value={show} onChange={setShow}
            options={[{ value: "active", label: "Đang hợp tác" }, { value: "inactive", label: "Ngừng" }, { value: "all", label: "Tất cả" }]} />
        </Toolbar>
        <DataTable rows={rows} columns={columns} rowKey={(s) => s.id} onRowClick={owner ? (s) => setEditing(s) : undefined}
          empty={list.data.length ? "Không có nhà cung cấp nào khớp bộ lọc." : "Chưa có nhà cung cấp nào."} />
      </Card>

      <Dialog open={editing !== null} title={editing === "new" ? "Thêm nhà cung cấp" : "Sửa nhà cung cấp"} onClose={() => setEditing(null)}>
        {editing !== null && <SupplierForm key={editing === "new" ? "new" : editing.id} initial={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      </Dialog>
      <ConfirmDialog
        open={toggling !== null}
        title={toggling?.is_active ? "Ngừng hợp tác?" : "Hợp tác lại?"}
        confirmLabel={toggling?.is_active ? "Ngừng hợp tác" : "Hợp tác lại"}
        danger={toggling?.is_active}
        busy={toggle.isPending}
        error={toggle.error ? friendlyError(toggle.error) : null}
        onConfirm={() => toggling && toggle.mutate(toggling)}
        onClose={() => { setToggling(null); toggle.reset(); }}
      >
        <p>
          {toggling?.is_active
            ? <><b className="font-medium">{toggling.name}</b> sẽ không còn chọn được khi nhập lô mới. Các lô đã nhập vẫn giữ nguyên.</>
            : <><b className="font-medium">{toggling?.name}</b> sẽ chọn được trở lại khi nhập lô.</>}
        </p>
      </ConfirmDialog>
    </div>
  );
}
