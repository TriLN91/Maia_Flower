import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Button, ErrorBox, Loading } from "../../components/ui";
import { friendlyError } from "../../lib/errors";
import { dateTime, money } from "../../lib/format";
import { admin, useSession, type Batch } from "../api";
import { Card, Dialog, Field, FreshnessBar, Note, Notice, PageTitle, inputCls } from "../ui";

const BATCH_STATUS: Record<Batch["status"], string> = {
  active: "Đang bán",
  needs_review: "Cần xem xét",
  depleted: "Hết hàng",
  discarded: "Đã bỏ",
};

function ImportForm({ onDone }: { onDone: () => void }) {
  const flowers = useQuery({ queryKey: ["flower-types"], queryFn: admin.flowerTypes });
  const suppliers = useQuery({ queryKey: ["suppliers"], queryFn: admin.suppliers });
  const [form, setForm] = useState({ flower_type_id: 0, supplier_id: 0, quantity: 50, cost_per_stem: 8000 });
  const save = useMutation({ mutationFn: () => admin.importBatch(form), onSuccess: onDone });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    save.mutate();
  };
  return (
    <form onSubmit={submit} className="grid gap-3 md:grid-cols-5">
      <select required value={form.flower_type_id || ""} onChange={(e) => setForm({ ...form, flower_type_id: +e.target.value })} className={inputCls} aria-label="Loại hoa">
        <option value="">Loại hoa…</option>
        {flowers.data?.filter((f) => f.is_active).map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
      </select>
      <select required value={form.supplier_id || ""} onChange={(e) => setForm({ ...form, supplier_id: +e.target.value })} className={inputCls} aria-label="Nhà cung cấp">
        <option value="">Nhà cung cấp…</option>
        {suppliers.data?.filter((s) => s.is_active).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <label className="flex items-center gap-2"><span className="shrink-0 text-sm text-muted">Số cành</span>
        <input type="number" min={1} required value={form.quantity} onChange={(e) => setForm({ ...form, quantity: +e.target.value })} className={inputCls} /></label>
      <label className="flex items-center gap-2"><span className="shrink-0 text-sm text-muted">Giá/cành</span>
        <input type="number" min={0} step={100} required value={form.cost_per_stem} onChange={(e) => setForm({ ...form, cost_per_stem: +e.target.value })} className={inputCls} /></label>
      <Button type="submit" loading={save.isPending}>Nhập lô</Button>
      {save.error && <div className="md:col-span-5"><ErrorBox message={friendlyError(save.error)} /></div>}
    </form>
  );
}

type BatchAction = "waste" | "adjust" | "edit" | "discard" | "ledger";
const MOVE_LABEL: Record<string, string> = {
  import: "Nhập lô",
  reserve: "Giữ cho đơn",
  release: "Nhả giữ chỗ",
  waste: "Ghi hỏng",
  adjust: "Kiểm kê",
  discard: "Bỏ lô",
};
/** Datetime ISO -> giá trị cho <input type="datetime-local"> theo giờ máy. */
const toLocalInput = (iso: string) => {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const ACTION_TITLE: Record<BatchAction, string> = {
  waste: "Ghi hoa hỏng",
  adjust: "Kiểm kê lô",
  edit: "Sửa thông tin lô",
  discard: "Bỏ lô",
  ledger: "Sổ kho của lô",
};
const ACTION_SUBMIT: Record<Exclude<BatchAction, "ledger">, string> = {
  waste: "Ghi hỏng",
  adjust: "Lưu kiểm kê",
  edit: "Lưu thay đổi",
  discard: "Bỏ lô",
};

function BatchDialog({ b, action, onClose }: { b: Batch; action: BatchAction; onClose: () => void }) {
  const qc = useQueryClient();
  const [qty, setQty] = useState(action === "adjust" ? b.quantity_available : 1);
  const [reason, setReason] = useState("");
  const [expiry, setExpiry] = useState(toLocalInput(b.expected_expiry_at));
  const [cost, setCost] = useState(b.cost_per_stem);
  const [note, setNote] = useState(b.note ?? "");
  const [fresh, setFresh] = useState(b.freshness_override == null ? "" : String(Math.round(b.freshness_override * 100)));
  const ledger = useQuery({ queryKey: ["movements", b.id], queryFn: () => admin.movements(b.id), enabled: action === "ledger" });
  const run = useMutation({
    mutationFn: () => {
      const why = reason.trim();
      if (action === "waste") return admin.waste(b.id, qty, why);
      if (action === "adjust") return admin.adjust(b.id, qty, why);
      if (action === "discard") return admin.discard(b.id, why);
      return admin.updateBatch(b.id, {
        expected_expiry_at: new Date(expiry).toISOString(),
        cost_per_stem: cost,
        note: note.trim() || null,
        freshness_override: fresh === "" ? null : Math.min(100, Math.max(0, +fresh)) / 100,
      });
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["batches"] });
      qc.invalidateQueries({ queryKey: ["inventory"] });
      qc.invalidateQueries({ queryKey: ["movements", b.id] });
      onClose();
    },
  });
  const submit = (e: FormEvent) => {
    e.preventDefault();
    run.mutate();
  };
  const needsReason = action === "waste" || action === "adjust" || action === "discard";

  return (
    <Dialog open title={`${ACTION_TITLE[action]} #${b.id}`} onClose={onClose}>
      <p className="mb-4 text-sm text-muted">
        {b.flower_type.name} · {b.supplier.name} · còn <b className="font-medium tabular-nums text-ink">{b.quantity_available}</b>/{b.quantity_received} cành
      </p>
      {action === "ledger" ? (
        ledger.isPending ? <Loading /> : ledger.error ? <ErrorBox message={friendlyError(ledger.error)} /> : (
          <ol className="divide-y divide-line text-sm">
            {ledger.data.map((m) => (
              <li key={m.id} className="flex items-baseline justify-between gap-3 py-2">
                <span>
                  {MOVE_LABEL[m.type] ?? m.type}
                  {m.order_id && <span className="text-muted"> · đơn #{m.order_id}</span>}
                  {m.reason && <span className="block text-xs text-muted">{m.reason}</span>}
                </span>
                <span className="shrink-0 text-right">
                  <b className={`font-medium tabular-nums ${m.quantity < 0 ? "text-red-700" : "text-sage-700"}`}>{m.quantity > 0 ? "+" : ""}{m.quantity}</b>
                  <span className="block text-xs text-muted">{dateTime(m.created_at)}</span>
                </span>
              </li>
            ))}
          </ol>
        )
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {action === "waste" && (
            <Field label="Số cành hỏng" hint={`Tối đa ${b.quantity_available}`}>
              <input type="number" required min={1} max={b.quantity_available} value={qty} onChange={(e) => setQty(+e.target.value)} className={`${inputCls} tabular-nums`} />
            </Field>
          )}
          {action === "adjust" && (
            <Field label="Số cành đếm được thực tế" hint={`Sổ đang ghi ${b.quantity_available} cành; chênh lệch sẽ được ghi vào sổ kho`}>
              <input type="number" required min={0} value={qty} onChange={(e) => setQty(+e.target.value)} className={`${inputCls} tabular-nums`} />
            </Field>
          )}
          {action === "discard" && (
            <Notice tone="bad">Toàn bộ {b.quantity_available} cành còn lại sẽ bị trừ khỏi kho và lô đóng lại. Không hoàn tác được.</Notice>
          )}
          {needsReason && (
            <Field label="Lý do">
              <input required maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls}
                placeholder={action === "waste" ? "vd. dập cánh khi vận chuyển" : action === "adjust" ? "vd. kiểm kê cuối ngày" : "vd. héo hết, không bán được"} />
            </Field>
          )}
          {action === "edit" && (
            <>
              <Field label="Hạn dùng dự kiến">
                <input type="datetime-local" required value={expiry} onChange={(e) => setExpiry(e.target.value)} className={inputCls} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Giá nhập (đ/cành)">
                  <input type="number" required min={0} step={100} value={cost} onChange={(e) => setCost(+e.target.value)} className={`${inputCls} tabular-nums`} />
                </Field>
                <Field label="Độ tươi chỉnh tay (%)" hint="Bỏ trống để tính tự động theo ngày">
                  <input type="number" min={0} max={100} value={fresh} onChange={(e) => setFresh(e.target.value)} className={`${inputCls} tabular-nums`} />
                </Field>
              </div>
              <Field label="Ghi chú">
                <input maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className={inputCls} />
              </Field>
            </>
          )}
          {run.error && <ErrorBox message={friendlyError(run.error)} />}
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={onClose}>Hủy</Button>
            <Button type="submit" variant={action === "discard" ? "danger" : "primary"} loading={run.isPending}>
              {ACTION_SUBMIT[action]}
            </Button>
          </div>
        </form>
      )}
    </Dialog>
  );
}

/** Các nút thao tác của một lô, dùng chung cho hàng bảng (desktop) và thẻ (điện thoại). */
function BatchActions({ b, owner }: { b: Batch; owner: boolean }) {
  const [action, setAction] = useState<BatchAction | null>(null);
  const open = b.status === "active" || b.status === "needs_review";
  const act = "min-h-11 rounded-md px-2.5 text-xs font-medium transition";
  return (
    <>
      {open && b.quantity_available > 0 && (
        <button type="button" className={`${act} text-amber-800 hover:bg-amber-50`} onClick={() => setAction("waste")}>Ghi hỏng</button>
      )}
      {open && owner && <button type="button" className={`${act} text-stone-700 hover:bg-stone-100`} onClick={() => setAction("adjust")}>Kiểm kê</button>}
      {open && <button type="button" className={`${act} text-stone-700 hover:bg-stone-100`} onClick={() => setAction("edit")}>Sửa</button>}
      <button type="button" className={`${act} text-stone-700 hover:bg-stone-100`} onClick={() => setAction("ledger")}>Sổ kho</button>
      {open && owner && b.quantity_available > 0 && (
        <button type="button" className={`${act} text-red-700 hover:bg-red-50`} onClick={() => setAction("discard")}>Bỏ lô</button>
      )}
      {action && <BatchDialog b={b} action={action} onClose={() => setAction(null)} />}
    </>
  );
}

const expiry = (b: Batch) => `${dateTime(b.expected_expiry_at)}${b.days_left < 0 ? " (quá hạn)" : ""}`;

function BatchRow({ b, owner }: { b: Batch; owner: boolean }) {
  return (
    <tr className="border-t border-line align-middle">
      <td className="py-2 pr-2 text-xs tabular-nums">#{b.id}</td>
      <td className="pr-2">{b.supplier.name}</td>
      <td className="pr-2 tabular-nums">{b.quantity_available}/{b.quantity_received}</td>
      <td className="pr-2"><FreshnessBar value={b.freshness} /></td>
      <td className="pr-2 text-xs text-stone-600">{expiry(b)}</td>
      <td className="pr-2 text-xs">{BATCH_STATUS[b.status]}</td>
      <td className="whitespace-nowrap text-right"><BatchActions b={b} owner={owner} /></td>
    </tr>
  );
}

function BatchCard({ b, owner }: { b: Batch; owner: boolean }) {
  return (
    <li className="py-3">
      <div className="flex items-baseline justify-between gap-3">
        <span className="font-medium text-ink">{b.supplier.name} <span className="text-xs font-normal tabular-nums text-muted">#{b.id}</span></span>
        <span className="text-xs">{BATCH_STATUS[b.status]}</span>
      </div>
      <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-sm">
        <dt className="text-muted">Còn/nhập</dt><dd className="text-right tabular-nums">{b.quantity_available}/{b.quantity_received} cành</dd>
        <dt className="text-muted">Độ tươi</dt><dd className="flex justify-end"><FreshnessBar value={b.freshness} /></dd>
        <dt className="text-muted">Hạn dùng</dt><dd className={`text-right ${b.days_left < 0 ? "text-red-700" : ""}`}>{expiry(b)}</dd>
      </dl>
      <div className="-mx-2.5 mt-1 flex flex-wrap justify-end"><BatchActions b={b} owner={owner} /></div>
    </li>
  );
}

/** Lô còn hoa (đang bán / cần xem xét) theo thứ tự FEFO; không còn lô nào thì hiện 5 lô gần nhất. */
const shownBatches = (all: Batch[]) => {
  const open = all.filter((b) => b.status === "active" || b.status === "needs_review");
  return open.length ? open : all.slice(-5);
};

export function InventoryPage() {
  const owner = useSession()?.role === "owner";
  const qc = useQueryClient();
  const [selected, setSelected] = useState<number | null>(null);
  const [showImport, setShowImport] = useState(false);
  const inventory = useQuery({ queryKey: ["inventory"], queryFn: admin.inventory });
  // Điện thoại: danh sách lô nằm dưới bảng dài, nên cuộn xuống khi chọn một loại hoa.
  useEffect(() => {
    if (selected != null && matchMedia("(max-width: 767px)").matches) {
      requestAnimationFrame(() => document.getElementById("lo-hoa")?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }, [selected]);
  const batches = useQuery({
    queryKey: ["batches", selected],
    queryFn: () => admin.batches({ flower_type_id: selected! }),
    enabled: selected != null,
  });

  if (inventory.isPending) return <Loading />;
  if (inventory.error) return <ErrorBox message={friendlyError(inventory.error)} />;
  const sel = inventory.data.find((s) => s.flower_type.id === selected);

  return (
    <div className="space-y-4">
      <PageTitle sub="Tồn bán được, hạn dùng và độ tươi theo từng lô" action={<Button variant={showImport ? "secondary" : "primary"} onClick={() => setShowImport((v) => !v)}>{showImport ? "Đóng" : "Nhập lô mới"}</Button>}>Tồn kho & lô</PageTitle>
      {showImport && (
        <Card title="Nhập lô mới">
          <ImportForm onDone={() => {
            setShowImport(false);
            qc.invalidateQueries({ queryKey: ["inventory"] });
            qc.invalidateQueries({ queryKey: ["batches"] });
          }} />
        </Card>
      )}
      <Card title="Tồn theo loại hoa">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-xs text-muted [&_th]:pr-3 [&_th]:font-normal">
              <tr><th className="pb-2">Loại hoa</th><th>Bán được</th><th>Sắp hết hạn</th><th>Độ tươi TB</th><th>Lô</th></tr>
            </thead>
            <tbody className="[&_td]:pr-3">
              {inventory.data.map((s) => (
                <tr key={s.flower_type.id} onClick={() => setSelected(s.flower_type.id)}
                  className={`cursor-pointer border-t border-line transition hover:bg-paper/60 ${selected === s.flower_type.id ? "bg-brand-50" : ""}`}>
                  <td className="py-0 font-medium">
                    {/* Nút thật để chọn bằng bàn phím; cả hàng vẫn bấm được bằng chuột */}
                    <button type="button" aria-pressed={selected === s.flower_type.id}
                      onClick={(e) => { e.stopPropagation(); setSelected(s.flower_type.id); }}
                      className="-mx-1 min-h-11 rounded px-1 text-left font-medium">
                      {s.flower_type.name}
                    </button>
                  </td>
                  <td className="tabular-nums">{s.sellable}</td>
                  <td className={`tabular-nums ${s.expiring_soon ? "font-medium text-amber-700" : "text-stone-500"}`}>{s.expiring_soon || "—"}</td>
                  <td><FreshnessBar value={s.avg_freshness} /></td>
                  <td className="tabular-nums text-muted">{s.batch_count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <Note>Chạm một dòng để xem các lô, sắp theo hạn dùng (thứ tự FEFO).</Note>
      </Card>
      {selected != null && (
        <Card id="lo-hoa" title={`Lô ${sel?.flower_type.name ?? ""}`}>
          {batches.isPending && <Loading />}
          {batches.data && (
            <>
              <div className="hidden overflow-x-auto md:block">
                <table className="w-full min-w-[820px] text-sm">
                  <thead className="text-left text-xs text-muted [&_th]:pr-3 [&_th]:font-normal">
                    <tr><th className="pb-2">Lô</th><th>NCC</th><th>Còn/nhập</th><th>Độ tươi</th><th>Hạn dùng</th><th>Trạng thái</th><th /></tr>
                  </thead>
                  <tbody>
                    {shownBatches(batches.data).map((b) => <BatchRow key={b.id} b={b} owner={owner} />)}
                  </tbody>
                </table>
              </div>
              <ul className="divide-y divide-line md:hidden">
                {shownBatches(batches.data).map((b) => <BatchCard key={b.id} b={b} owner={owner} />)}
              </ul>
            </>
          )}
          {batches.data && <Note>Giá nhập gần nhất: {money(batches.data.at(-1)?.cost_per_stem ?? 0)}/cành</Note>}
        </Card>
      )}
    </div>
  );
}
