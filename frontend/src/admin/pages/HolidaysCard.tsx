import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { Button, ErrorBox, Loading } from "../../components/ui";
import { friendlyError } from "../../lib/errors";
import { admin, type Holiday, type HolidayInput } from "../api";
import { Card, ConfirmDialog, DataTable, Dialog, Field, Note, inputCls, type Column } from "../ui";

const fmtDay = (iso: string) => iso.split("-").reverse().join("/");
const when = (h: Holiday) =>
  h.month_day ? `${h.month_day.split("-").reverse().join("/")} hằng năm` : h.start_date && h.end_date ? `${fmtDay(h.start_date)} – ${fmtDay(h.end_date)}` : "—";

function HolidayForm({ initial, onClose }: { initial: Holiday | null; onClose: () => void }) {
  const qc = useQueryClient();
  const flowers = useQuery({ queryKey: ["flower-types"], queryFn: admin.flowerTypes });
  const [mode, setMode] = useState<"yearly" | "range">(initial?.start_date ? "range" : "yearly");
  const [f, setF] = useState<HolidayInput>(
    initial ? { name: initial.name, multiplier: initial.multiplier, month_day: initial.month_day, start_date: initial.start_date, end_date: initial.end_date, flower_type_id: initial.flower_type_id }
      : { name: "", multiplier: 1.5, month_day: "", start_date: null, end_date: null, flower_type_id: null },
  );
  const mdOk = /^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(f.month_day ?? "");
  const rangeErr = mode === "range" && (!f.start_date || !f.end_date || f.end_date < f.start_date) ? "Chọn đủ ngày bắt đầu và kết thúc (kết thúc ≥ bắt đầu)." : null;
  const save = useMutation({
    mutationFn: () => {
      const body: HolidayInput = {
        name: f.name.trim(),
        multiplier: f.multiplier,
        flower_type_id: f.flower_type_id,
        month_day: mode === "yearly" ? f.month_day : null,
        start_date: mode === "range" ? f.start_date : null,
        end_date: mode === "range" ? f.end_date : null,
      };
      return initial ? admin.updateHoliday(initial.id, body) : admin.createHoliday(body);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["holidays"] });
      onClose();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if ((mode === "yearly" && !mdOk) || rangeErr) return;
    save.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <Field label="Tên dịp">
        <input required maxLength={120} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} className={inputCls} placeholder="vd. Ngày Phụ nữ Việt Nam" />
      </Field>
      <fieldset className="space-y-2">
        <legend className="text-sm font-medium text-stone-700">Lặp lại</legend>
        <div className="flex flex-wrap gap-4 text-sm">
          <label className="flex min-h-11 items-center gap-2"><input type="radio" name="mode" checked={mode === "yearly"} onChange={() => setMode("yearly")} className="size-5 accent-brand-700" /> Cùng ngày mỗi năm</label>
          <label className="flex min-h-11 items-center gap-2"><input type="radio" name="mode" checked={mode === "range"} onChange={() => setMode("range")} className="size-5 accent-brand-700" /> Khoảng ngày cụ thể (vd. Tết âm lịch)</label>
        </div>
      </fieldset>
      {mode === "yearly" ? (
        <Field label="Tháng-ngày" hint="Dạng MM-DD, vd. 10-20" error={f.month_day && !mdOk ? "Chưa đúng dạng MM-DD." : null}>
          <input required value={f.month_day ?? ""} onChange={(e) => setF({ ...f, month_day: e.target.value })} className={`${inputCls} tabular-nums`} placeholder="MM-DD" />
        </Field>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Từ ngày"><input type="date" required value={f.start_date ?? ""} onChange={(e) => setF({ ...f, start_date: e.target.value || null })} className={inputCls} /></Field>
          <Field label="Đến ngày" error={rangeErr}><input type="date" required value={f.end_date ?? ""} onChange={(e) => setF({ ...f, end_date: e.target.value || null })} className={inputCls} /></Field>
        </div>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Hệ số nhu cầu" hint="2 = gấp đôi ngày thường">
          <input type="number" required min={0.1} max={50} step={0.1} value={f.multiplier} onChange={(e) => setF({ ...f, multiplier: +e.target.value })} className={`${inputCls} tabular-nums`} />
        </Field>
        <Field label="Áp cho loại hoa">
          <select value={f.flower_type_id ?? ""} onChange={(e) => setF({ ...f, flower_type_id: e.target.value ? +e.target.value : null })} className={inputCls}>
            <option value="">Mọi loại hoa</option>
            {flowers.data?.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </Field>
      </div>
      {save.error && <ErrorBox message={friendlyError(save.error)} />}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose}>Hủy</Button>
        <Button type="submit" loading={save.isPending}>{initial ? "Lưu thay đổi" : "Thêm dịp"}</Button>
      </div>
    </form>
  );
}

/** Hệ số ngày lễ: dự báo nhân nhu cầu lên vào các dịp này. */
export function HolidaysCard({ owner }: { owner: boolean }) {
  const qc = useQueryClient();
  const list = useQuery({ queryKey: ["holidays"], queryFn: admin.holidays });
  const flowers = useQuery({ queryKey: ["flower-types"], queryFn: admin.flowerTypes });
  const [editing, setEditing] = useState<Holiday | "new" | null>(null);
  const [deleting, setDeleting] = useState<Holiday | null>(null);
  const del = useMutation({
    mutationFn: (h: Holiday) => admin.deleteHoliday(h.id),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["holidays"] });
      setDeleting(null);
    },
  });
  const flowerName = (id: number | null) => (id == null ? "Mọi loại" : flowers.data?.find((f) => f.id === id)?.name ?? `#${id}`);
  const columns: Column<Holiday>[] = [
    { key: "name", label: "Dịp", primary: true, sort: (h) => h.name, render: (h) => h.name },
    { key: "when", label: "Thời gian", sort: (h) => h.month_day ?? h.start_date ?? "", render: (h) => <span className="tabular-nums text-stone-600">{when(h)}</span> },
    { key: "mult", label: "Hệ số", align: "right", sort: (h) => h.multiplier, render: (h) => <>×{h.multiplier}</> },
    { key: "flower", label: "Loại hoa", render: (h) => flowerName(h.flower_type_id) },
    ...(owner ? [{
      key: "act",
      label: "",
      align: "right" as const,
      render: (h: Holiday) => (
        <button type="button" onClick={(e) => { e.stopPropagation(); setDeleting(h); }}
          className="min-h-11 rounded-md px-2.5 text-xs font-medium text-red-700 transition hover:bg-red-50 md:min-h-9">Xóa</button>
      ),
    }] : []),
  ];

  return (
    <Card title="Hệ số ngày lễ" action={owner && <Button variant="secondary" onClick={() => setEditing("new")}>Thêm dịp</Button>}>
      {list.isPending && <Loading />}
      {list.error && <ErrorBox message={friendlyError(list.error)} onRetry={() => list.refetch()} />}
      {list.data && (list.data.length === 0 ? <p className="text-sm text-muted">Chưa có dịp nào — dự báo chỉ dựa vào thứ trong tuần.</p> : (
        <DataTable rows={list.data} columns={columns} rowKey={(h) => h.id} onRowClick={owner ? (h) => setEditing(h) : undefined} empty="" pageSize={50} />
      ))}
      <Note>Đổi hệ số xong, bấm "Tính lại dự báo" để biểu đồ và gợi ý nhập hàng cập nhật.</Note>
      <Dialog open={editing !== null} title={editing === "new" ? "Thêm dịp" : "Sửa dịp"} onClose={() => setEditing(null)}>
        {editing !== null && <HolidayForm key={editing === "new" ? "new" : editing.id} initial={editing === "new" ? null : editing} onClose={() => setEditing(null)} />}
      </Dialog>
      <ConfirmDialog
        open={deleting !== null}
        title="Xóa dịp này?"
        confirmLabel="Xóa"
        danger
        busy={del.isPending}
        error={del.error ? friendlyError(del.error) : null}
        onConfirm={() => deleting && del.mutate(deleting)}
        onClose={() => { setDeleting(null); del.reset(); }}
      >
        <p>Dự báo sẽ không còn nhân hệ số cho <b className="font-medium">{deleting?.name}</b> từ lần tính lại tới.</p>
      </ConfirmDialog>
    </Card>
  );
}
