import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Fragment, useState, type FormEvent } from "react";
import { TrashIcon } from "../../components/icons";
import { Button, ErrorBox, Loading } from "../../components/ui";
import { friendlyError } from "../../lib/errors";
import { money } from "../../lib/format";
import { admin, type DeliverySettings, type DeliverySlot } from "../api";
import { ActiveBadge, Card, ConfirmDialog, Dialog, Field, Note, Notice, PageTitle, inputCls, thCls, trCls } from "../ui";

const hhmm = (t: string) => t.slice(0, 5);

function NewSlotForm({ onClose }: { onClose: () => void }) {
  const qc = useQueryClient();
  const [f, setF] = useState({ start_time: "08:00", end_time: "10:00", default_capacity: 6 });
  const save = useMutation({
    mutationFn: () => admin.createSlot(f),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["slots"] });
      qc.invalidateQueries({ queryKey: ["slot-days"] });
      onClose();
    },
  });
  const tooShort = f.end_time <= f.start_time;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!tooShort) save.mutate();
  };
  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid grid-cols-2 gap-4">
        <Field label="Bắt đầu"><input type="time" required value={f.start_time} onChange={(e) => setF({ ...f, start_time: e.target.value })} className={inputCls} /></Field>
        <Field label="Kết thúc" error={tooShort ? "Giờ kết thúc phải sau giờ bắt đầu." : null}><input type="time" required value={f.end_time} onChange={(e) => setF({ ...f, end_time: e.target.value })} className={inputCls} /></Field>
      </div>
      <Field label="Sức chứa mặc định (đơn)" hint="Số đơn tối đa mỗi ngày trong khung này; chỉnh riêng từng ngày ở Cài đặt">
        <input type="number" required min={0} max={500} value={f.default_capacity} onChange={(e) => setF({ ...f, default_capacity: +e.target.value })} className={`${inputCls} tabular-nums`} />
      </Field>
      {save.error && <ErrorBox message={friendlyError(save.error)} />}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="secondary" onClick={onClose}>Hủy</Button>
        <Button type="submit" loading={save.isPending}>Thêm khung giờ</Button>
      </div>
    </form>
  );
}

function SlotRow({ s, onToggle }: { s: DeliverySlot; onToggle: (s: DeliverySlot) => void }) {
  const qc = useQueryClient();
  const [cap, setCap] = useState(s.default_capacity);
  const save = useMutation({
    mutationFn: () => admin.updateSlot(s.id, { default_capacity: cap }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["slots"] });
      qc.invalidateQueries({ queryKey: ["slot-days"] });
    },
  });
  return (
    <tr className={trCls}>
      <td className="py-2 pr-3 font-medium tabular-nums">{hhmm(s.start_time)}–{hhmm(s.end_time)}</td>
      <td className="pr-3">
        <span className="flex items-center gap-2">
          <input type="number" min={0} max={500} value={cap} onChange={(e) => setCap(+e.target.value)} className={`${inputCls} w-20 tabular-nums`} aria-label={`Sức chứa khung ${hhmm(s.start_time)}`} />
          {cap !== s.default_capacity && <Button variant="ghost" className="min-h-11 px-3 text-sm" loading={save.isPending} onClick={() => save.mutate()}>Lưu</Button>}
        </span>
        {save.error && <span className="block text-xs text-red-700">{friendlyError(save.error)}</span>}
      </td>
      <td className="pr-3"><ActiveBadge active={s.is_active} on="Nhận đơn" off="Tắt" /></td>
      <td className="text-right">
        <button type="button" onClick={() => onToggle(s)} className="min-h-11 rounded-md px-2.5 text-xs font-medium text-stone-600 transition hover:bg-stone-100 hover:text-ink">
          {s.is_active ? "Tắt khung" : "Bật lại"}
        </button>
      </td>
    </tr>
  );
}

function SlotsCard() {
  const qc = useQueryClient();
  const slots = useQuery({ queryKey: ["slots"], queryFn: admin.slots });
  const [adding, setAdding] = useState(false);
  const [toggling, setToggling] = useState<DeliverySlot | null>(null);
  const toggle = useMutation({
    mutationFn: (s: DeliverySlot) => admin.updateSlot(s.id, { is_active: !s.is_active }),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["slots"] });
      qc.invalidateQueries({ queryKey: ["slot-days"] });
      setToggling(null);
    },
  });
  return (
    <Card title="Khung giờ giao" action={<Button variant="secondary" onClick={() => setAdding(true)}>Thêm khung</Button>}>
      {slots.isPending && <Loading />}
      {slots.error && <ErrorBox message={friendlyError(slots.error)} onRetry={() => slots.refetch()} />}
      {slots.data && (slots.data.length === 0 ? <p className="text-sm text-muted">Chưa có khung giờ nào — khách chưa đặt được đơn.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[460px] text-sm">
            <thead><tr><th className={thCls}>Khung</th><th className={thCls}>Sức chứa mặc định</th><th className={thCls}>Trạng thái</th><th className={thCls} /></tr></thead>
            <tbody>{slots.data.map((s) => <SlotRow key={s.id + ":" + s.default_capacity} s={s} onToggle={setToggling} />)}</tbody>
          </table>
        </div>
      ))}
      <Note>Khung tắt sẽ không hiện cho khách; đơn đã đặt trong khung vẫn giữ nguyên. Giờ của khung không đổi được — tắt khung cũ và tạo khung mới.</Note>
      <Dialog open={adding} title="Thêm khung giờ" onClose={() => setAdding(false)}>
        {adding && <NewSlotForm onClose={() => setAdding(false)} />}
      </Dialog>
      <ConfirmDialog
        open={toggling !== null}
        title={toggling?.is_active ? "Tắt khung giờ?" : "Bật lại khung giờ?"}
        confirmLabel={toggling?.is_active ? "Tắt khung" : "Bật lại"}
        danger={toggling?.is_active}
        busy={toggle.isPending}
        error={toggle.error ? friendlyError(toggle.error) : null}
        onConfirm={() => toggling && toggle.mutate(toggling)}
        onClose={() => { setToggling(null); toggle.reset(); }}
      >
        <p>Khung <b className="font-medium tabular-nums">{toggling && `${hhmm(toggling.start_time)}–${hhmm(toggling.end_time)}`}</b> {toggling?.is_active ? "sẽ ngừng nhận đơn mới từ mọi ngày." : "sẽ nhận đơn trở lại."}</p>
      </ConfirmDialog>
    </Card>
  );
}

function FeeForm({ initial }: { initial: DeliverySettings }) {
  const qc = useQueryClient();
  const [f, setF] = useState(initial);
  const [holidayText, setHolidayText] = useState(initial.holidays.join(", "));
  const save = useMutation({
    mutationFn: (body: DeliverySettings) => admin.saveDeliverySettings(body),
    onSuccess: (d) => {
      qc.setQueryData(["delivery-settings"], d);
      qc.invalidateQueries({ queryKey: ["shop-info"] });
    },
  });
  const holidays = holidayText.split(/[,\s]+/).map((x) => x.trim()).filter(Boolean);
  const badHoliday = holidays.find((h) => !/^(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(h));
  const edges = [f.base_km, ...f.tiers.map((t) => t.to_km)];
  const tierError = edges.some((b, i) => i > 0 && b <= edges[i - 1])
    ? "Mỗi bậc phải xa hơn bậc trước (và xa hơn km cơ bản)."
    : f.tiers.at(-1)!.to_km < f.max_km ? "Bậc cuối phải tới tối thiểu bằng bán kính giao tối đa." : null;
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!badHoliday && !tierError) save.mutate({ ...f, holidays });
  };
  const num = (v: string) => (v === "" ? 0 : +v);
  const setTier = (k: number, patch: Partial<DeliverySettings["tiers"][number]>) => setF({ ...f, tiers: f.tiers.map((t, j) => (j === k ? { ...t, ...patch } : t)) });

  return (
    <form onSubmit={submit}>
      <Card title="Phí giao hàng">
        <div className="space-y-5">
          <Field label="Địa chỉ shop" hint="Điểm xuất phát để tính quãng đường giao">
            <input required maxLength={300} value={f.shop_address} onChange={(e) => setF({ ...f, shop_address: e.target.value })} className={inputCls} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Km cơ bản"><input type="number" min={0} max={50} step={0.5} value={f.base_km} onChange={(e) => setF({ ...f, base_km: num(e.target.value) })} className={`${inputCls} tabular-nums`} /></Field>
            <Field label="Phí cơ bản (đ)" hint={money(f.base_fee)}><input type="number" min={0} step={1000} value={f.base_fee} onChange={(e) => setF({ ...f, base_fee: num(e.target.value) })} className={`${inputCls} tabular-nums`} /></Field>
            <Field label="Xa nhất (km)"><input type="number" min={1} max={100} step={0.5} value={f.max_km} onChange={(e) => setF({ ...f, max_km: num(e.target.value) })} className={`${inputCls} tabular-nums`} /></Field>
          </div>

          <fieldset>
            <legend className="mb-2 text-sm font-medium text-stone-700">Bậc giá theo km (sau km cơ bản)</legend>
            <div className="grid grid-cols-[1fr_1fr_2.75rem] items-center gap-x-2 gap-y-2 text-sm">
              <span className="text-xs text-muted">Đến km</span>
              <span className="text-xs text-muted">Giá mỗi km (đ)</span>
              <span />
              {f.tiers.map((t, k) => (
                <Fragment key={k}>
                  <input type="number" min={0.5} max={100} step={0.5} value={t.to_km} onChange={(e) => setTier(k, { to_km: num(e.target.value) })} className={`${inputCls} min-w-0 tabular-nums`} aria-label={`Bậc ${k + 1}: đến km`} />
                  <input type="number" min={0} step={500} value={t.per_km} onChange={(e) => setTier(k, { per_km: num(e.target.value) })} className={`${inputCls} min-w-0 tabular-nums`} aria-label={`Bậc ${k + 1}: đồng mỗi km`} />
                  <button type="button" disabled={f.tiers.length === 1} onClick={() => setF({ ...f, tiers: f.tiers.filter((_, j) => j !== k) })}
                    className="flex size-11 items-center justify-center rounded-md text-stone-500 transition hover:bg-red-50 hover:text-red-700 disabled:opacity-30" aria-label={`Xóa bậc ${k + 1}`}>
                    <TrashIcon className="size-[18px]" />
                  </button>
                </Fragment>
              ))}
            </div>
            {tierError && <p className="mt-1 text-xs text-red-700">{tierError}</p>}
            <Button type="button" variant="ghost" className="mt-1" disabled={f.tiers.length >= 10}
              onClick={() => setF({ ...f, tiers: [...f.tiers, { to_km: (f.tiers.at(-1)?.to_km ?? f.base_km) + 5, per_km: f.tiers.at(-1)?.per_km ?? 5000 }] })}>
              + Thêm bậc
            </Button>
          </fieldset>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Miễn phí ship từ (đ)" hint="Bỏ trống để tắt miễn phí ship">
              <input type="number" min={0} step={50000} value={f.free_ship_min_subtotal ?? ""} onChange={(e) => setF({ ...f, free_ship_min_subtotal: e.target.value === "" ? null : +e.target.value })} className={`${inputCls} tabular-nums`} />
            </Field>
            <Field label="Bán kính miễn phí (km)">
              <input type="number" min={0} max={100} step={0.5} value={f.free_ship_max_km} onChange={(e) => setF({ ...f, free_ship_max_km: num(e.target.value) })} className={`${inputCls} tabular-nums`} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-[1fr_2fr]">
            <Field label="Phụ thu lễ (%)">
              <input type="number" min={0} max={200} value={f.holiday_surcharge_pct} onChange={(e) => setF({ ...f, holiday_surcharge_pct: num(e.target.value) })} className={`${inputCls} tabular-nums`} />
            </Field>
            <Field label="Ngày lễ áp phụ thu" hint="Dạng tháng-ngày, cách nhau bằng dấu phẩy (vd. 02-14, 03-08)" error={badHoliday ? `"${badHoliday}" chưa đúng dạng MM-DD.` : null}>
              <input value={holidayText} onChange={(e) => setHolidayText(e.target.value)} className={`${inputCls} tabular-nums`} />
            </Field>
          </div>
          {save.isSuccess && <Notice>Đã lưu. Báo giá ship mới áp dụng ngay cho khách.</Notice>}
          {save.error && <ErrorBox message={friendlyError(save.error)} />}
          <Button type="submit" loading={save.isPending}>Lưu phí giao hàng</Button>
        </div>
      </Card>
    </form>
  );
}

export function DeliveryPage() {
  const settings = useQuery({ queryKey: ["delivery-settings"], queryFn: admin.deliverySettings });
  return (
    <div className="space-y-6">
      <PageTitle sub="Khung giờ nhận đơn và cách tính phí ship">Giao hàng</PageTitle>
      <div className="grid items-start gap-4 lg:grid-cols-[1fr_1.2fr]">
        <SlotsCard />
        {settings.isPending ? <Loading /> : settings.error ? <ErrorBox message={friendlyError(settings.error)} onRetry={() => settings.refetch()} /> : <FeeForm initial={settings.data} />}
      </div>
    </div>
  );
}
