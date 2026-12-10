/**
 * Ảnh trong quản trị: tải lên (nén ở trình duyệt), chọn từ thư viện, dán link, sắp thứ tự.
 * Dùng chung cho mẫu bó, loại hoa, dịch vụ và gói sự kiện. Giá trị lưu vẫn là URL ảnh.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useId, useRef, useState, type DragEvent, type ReactNode } from "react";
import { CheckIcon, PlusIcon, TrashIcon } from "../components/icons";
import { Button, ErrorBox, Loading } from "../components/ui";
import { friendlyError } from "../lib/errors";
import { ACCEPT, compressImage } from "../lib/image";
import { admin, useSession, type MediaAsset } from "./api";
import { Dialog } from "./ui";

const URL_RE = /^https?:\/\/\S+$/;

/** Nén + tải nhiều file lần lượt; trả về ảnh đã lưu theo đúng thứ tự chọn. */
export function useUploader() {
  const qc = useQueryClient();
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const upload = async (files: File[], alt = ""): Promise<MediaAsset[]> => {
    setError(null);
    const out: MediaAsset[] = [];
    setProgress({ done: 0, total: files.length });
    try {
      for (const [i, f] of files.entries()) {
        try {
          const c = await compressImage(f);
          out.push(await admin.uploadMedia(c.blob, c.name, { alt, width: c.width, height: c.height }));
        } catch (e) {
          setError(
            e instanceof Error && e.message === "UNSUPPORTED_IMAGE"
              ? `"${f.name}" không phải ảnh JPEG, PNG hay WebP.`
              : `Không tải được "${f.name}": ${friendlyError(e)}`,
          );
        }
        setProgress({ done: i + 1, total: files.length });
      }
    } finally {
      setProgress(null);
      qc.invalidateQueries({ queryKey: ["media"] });
    }
    return out;
  };
  return { upload, progress, error, busy: progress !== null };
}

/** Vùng thả ảnh / nút chọn file. */
export function DropZone({ onFiles, busy, children, multiple = true }: { onFiles: (f: File[]) => void; busy?: boolean; children?: ReactNode; multiple?: boolean }) {
  const ref = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const id = useId();
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    const files = [...e.dataTransfer.files].filter((f) => f.type.startsWith("image/"));
    if (files.length) onFiles(multiple ? files : files.slice(0, 1));
  };
  return (
    <div
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 py-6 text-center text-sm transition ${over ? "border-brand-500 bg-brand-50" : "border-stone-300 bg-white"}`}
    >
      <input ref={ref} id={id} type="file" accept={ACCEPT} multiple={multiple} className="sr-only"
        onChange={(e) => { const f = [...(e.target.files ?? [])]; e.target.value = ""; if (f.length) onFiles(f); }} />
      <Button type="button" variant="secondary" loading={busy} onClick={() => ref.current?.click()}>
        <PlusIcon className="size-4" /> {multiple ? "Chọn ảnh từ máy" : "Chọn ảnh"}
      </Button>
      <span className="text-muted">{children ?? "hoặc kéo thả ảnh vào đây · JPEG, PNG, WebP · ảnh được nén còn tối đa 1600px"}</span>
    </div>
  );
}

/** Hộp chọn ảnh từ thư viện (một hoặc nhiều), có tải ảnh mới ngay trong hộp. */
export function MediaPickerDialog({ open, multiple, onClose, onPick }: { open: boolean; multiple?: boolean; onClose: () => void; onPick: (urls: string[]) => void }) {
  const owner = useSession()?.role === "owner";
  const list = useQuery({ queryKey: ["media"], queryFn: () => admin.media(), enabled: open });
  const { upload, progress, error, busy } = useUploader();
  const [sel, setSel] = useState<string[]>([]);
  const toggle = (u: string) => setSel((xs) => (xs.includes(u) ? xs.filter((x) => x !== u) : multiple ? [...xs, u] : [u]));
  const close = () => { setSel([]); onClose(); };
  return (
    <Dialog wide open={open} title="Thư viện ảnh" onClose={close}
      footer={<>
        <Button type="button" variant="secondary" onClick={close}>Hủy</Button>
        <Button type="button" disabled={sel.length === 0} onClick={() => { onPick(sel); close(); }}>
          {sel.length > 1 ? `Dùng ${sel.length} ảnh` : "Dùng ảnh này"}
        </Button>
      </>}>
      <div className="space-y-4">
        {owner && (
          <DropZone busy={busy} onFiles={async (f) => { const up = await upload(f); setSel((xs) => (multiple ? [...xs, ...up.map((a) => a.url)] : up[0] ? [up[0].url] : xs)); }}>
            {progress ? `Đang tải ${progress.done}/${progress.total}…` : undefined}
          </DropZone>
        )}
        {error && <ErrorBox message={error} />}
        {list.isPending ? <Loading /> : list.error ? <ErrorBox message={friendlyError(list.error)} onRetry={() => list.refetch()} /> : list.data.items.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">Thư viện chưa có ảnh.</p>
        ) : (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {list.data.items.map((m) => {
              const on = sel.includes(m.url);
              return (
                <li key={m.id}>
                  <button type="button" onClick={() => toggle(m.url)} aria-pressed={on} aria-label={m.alt || m.original_name || `Ảnh ${m.id}`}
                    className={`relative block aspect-square w-full overflow-hidden rounded-lg border-2 transition ${on ? "border-brand-700" : "border-transparent hover:border-stone-300"}`}>
                    <img src={m.url} alt="" loading="lazy" className="size-full object-cover" />
                    {on && <span className="absolute right-1.5 top-1.5 flex size-6 items-center justify-center rounded-full bg-brand-700 text-white"><CheckIcon className="size-4" /></span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </Dialog>
  );
}

function Thumb({ url, label, onRemove, onLeft, onRight, cover }: { url: string; label: string; onRemove?: () => void; onLeft?: () => void; onRight?: () => void; cover?: boolean }) {
  const btn = "flex size-9 items-center justify-center rounded-md bg-white/95 text-stone-700 shadow-sm transition hover:bg-white hover:text-ink disabled:opacity-30";
  return (
    <figure className="group relative aspect-square overflow-hidden rounded-xl border border-line bg-paper">
      <img src={url} alt={label} loading="lazy" className="size-full object-cover" />
      {cover && <span className="absolute left-2 top-2 rounded-md bg-ink/80 px-1.5 py-0.5 text-[11px] font-medium text-cream">Ảnh bìa</span>}
      <div className="absolute inset-x-1.5 bottom-1.5 flex justify-between gap-1">
        <span className="flex gap-1">
          {onLeft && <button type="button" className={btn} onClick={onLeft} aria-label={`Đưa ${label} lên trước`}>‹</button>}
          {onRight && <button type="button" className={btn} onClick={onRight} aria-label={`Đưa ${label} ra sau`}>›</button>}
        </span>
        {onRemove && <button type="button" className={`${btn} hover:text-red-700`} onClick={onRemove} aria-label={`Bỏ ${label}`}><TrashIcon className="size-4" /></button>}
      </div>
    </figure>
  );
}

function LinkAdder({ onAdd }: { onAdd: (url: string) => void }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState("");
  const ok = URL_RE.test(v.trim());
  if (!open) return <button type="button" onClick={() => setOpen(true)} className="inline-flex min-h-11 items-center px-1 text-sm text-muted underline-offset-4 hover:text-ink hover:underline">Dán link ảnh</button>;
  return (
    <span className="flex w-full flex-wrap items-center gap-2">
      <input autoFocus type="url" value={v} onChange={(e) => setV(e.target.value)} placeholder="https://…" className="field min-h-11 flex-1"
        onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); if (ok) { onAdd(v.trim()); setV(""); setOpen(false); } } }} />
      <Button type="button" variant="secondary" className="min-h-11" disabled={!ok} onClick={() => { onAdd(v.trim()); setV(""); setOpen(false); }}>Thêm</Button>
    </span>
  );
}

/** Nhiều ảnh (dịch vụ, gói): ảnh đầu tiên là ảnh bìa; sắp thứ tự, bỏ, thêm từ máy / thư viện / link. */
export function ImagesField({ label = "Ảnh", value, onChange, max = 10, hint }: { label?: string; value: string[]; onChange: (v: string[]) => void; max?: number; hint?: string }) {
  const owner = useSession()?.role === "owner";
  const { upload, progress, error, busy } = useUploader();
  const [picking, setPicking] = useState(false);
  const add = (urls: string[]) => onChange([...value, ...urls.filter((u) => !value.includes(u))].slice(0, max));
  const move = (i: number, d: number) => { const xs = [...value]; [xs[i], xs[i + d]] = [xs[i + d], xs[i]]; onChange(xs); };
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-stone-700">{label} <span className="font-normal text-muted">({value.length}/{max})</span></p>
      {value.length > 0 && (
        <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
          {value.map((u, i) => (
            <li key={u}>
              <Thumb url={u} label={`ảnh ${i + 1}`} cover={i === 0}
                onLeft={owner && i > 0 ? () => move(i, -1) : undefined}
                onRight={owner && i < value.length - 1 ? () => move(i, 1) : undefined}
                onRemove={owner ? () => onChange(value.filter((x) => x !== u)) : undefined} />
            </li>
          ))}
        </ul>
      )}
      {owner && value.length < max && (
        <>
          <DropZone busy={busy} onFiles={async (f) => add((await upload(f.slice(0, max - value.length))).map((a) => a.url))}>
            {progress ? `Đang nén và tải ${progress.done}/${progress.total}…` : undefined}
          </DropZone>
          <div className="flex flex-wrap items-center gap-x-4">
            <button type="button" onClick={() => setPicking(true)} className="inline-flex min-h-11 items-center px-1 text-sm font-medium text-brand-700 underline-offset-4 hover:underline">Chọn từ thư viện</button>
            <LinkAdder onAdd={(u) => add([u])} />
          </div>
        </>
      )}
      {error && <ErrorBox message={error} />}
      {hint && <p className="text-xs text-muted">{hint}</p>}
      <MediaPickerDialog open={picking} multiple onClose={() => setPicking(false)} onPick={add} />
    </div>
  );
}

/** Một ảnh (mẫu bó, loại hoa). */
export function ImagePicker({ label = "Ảnh", value, onChange, hint }: { label?: string; value: string | null; onChange: (v: string | null) => void; hint?: string }) {
  const owner = useSession()?.role === "owner";
  const { upload, progress, error, busy } = useUploader();
  const [picking, setPicking] = useState(false);
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium text-stone-700">{label}</p>
      <div className="flex flex-wrap items-start gap-3">
        <div className="w-28 shrink-0">
          {value ? <Thumb url={value} label={label.toLowerCase()} onRemove={owner ? () => onChange(null) : undefined} /> : (
            <div className="flex aspect-square items-center justify-center rounded-xl border border-dashed border-stone-300 bg-paper text-xs text-muted">Chưa có ảnh</div>
          )}
        </div>
        {owner && (
          <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
            <DropZone multiple={false} busy={busy} onFiles={async (f) => { const [a] = await upload(f); if (a) onChange(a.url); }}>
              {progress ? "Đang nén và tải…" : value ? "Kéo thả để thay ảnh" : undefined}
            </DropZone>
            <div className="flex flex-wrap items-center gap-x-4">
              <button type="button" onClick={() => setPicking(true)} className="inline-flex min-h-11 items-center px-1 text-sm font-medium text-brand-700 underline-offset-4 hover:underline">Chọn từ thư viện</button>
              <LinkAdder onAdd={onChange} />
            </div>
          </div>
        )}
      </div>
      {error && <ErrorBox message={error} />}
      {hint && <p className="text-xs text-muted">{hint}</p>}
      <MediaPickerDialog open={picking} onClose={() => setPicking(false)} onPick={(u) => u[0] && onChange(u[0])} />
    </div>
  );
}

export const useDeleteMedia = () => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (id: number) => admin.deleteMedia(id), onSuccess: () => qc.invalidateQueries({ queryKey: ["media"] }) });
};
