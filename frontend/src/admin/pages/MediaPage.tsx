import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import { ApiError } from "../../api/client";
import { Button, ErrorBox, Loading } from "../../components/ui";
import { friendlyError } from "../../lib/errors";
import { dateTime } from "../../lib/format";
import { fmtBytes } from "../../lib/image";
import { admin, useSession, type MediaAsset, type MediaUsage } from "../api";
import { DropZone, useDeleteMedia, useUploader } from "../media";
import { Card, ConfirmDialog, Dialog, Field, FilterSelect, PageTitle, inputCls } from "../ui";

const KIND: Record<MediaUsage["kind"], { label: string; to: (id: number) => string }> = {
  template: { label: "Mẫu bó", to: (id) => `/admin/mau-bo/${id}` },
  flower_type: { label: "Loại hoa", to: () => "/admin/loai-hoa" },
  event_service: { label: "Dịch vụ sự kiện", to: () => "/admin/su-kien/dich-vu" },
  event_package: { label: "Gói sự kiện", to: (id) => `/admin/su-kien/goi/${id}` },
};
type Show = "all" | "used" | "unused";

function UsedBy({ items }: { items: MediaUsage[] }) {
  if (items.length === 0) return <p className="text-sm text-muted">Chưa dùng ở đâu.</p>;
  return (
    <ul className="space-y-1 text-sm">
      {items.map((u) => (
        <li key={`${u.kind}-${u.id}`}>
          <span className="text-muted">{KIND[u.kind].label}: </span>
          <Link to={KIND[u.kind].to(u.id)} className="text-brand-700 underline-offset-4 hover:underline">{u.name}</Link>
        </li>
      ))}
    </ul>
  );
}

function Detail({ m, onClose }: { m: MediaAsset; onClose: () => void }) {
  const owner = useSession()?.role === "owner";
  const qc = useQueryClient();
  const [alt, setAlt] = useState(m.alt);
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const save = useMutation({ mutationFn: () => admin.updateMedia(m.id, alt.trim()), onSuccess: () => qc.invalidateQueries({ queryKey: ["media"] }) });
  const del = useDeleteMedia();
  const blocked = del.error instanceof ApiError && del.error.code === "IN_USE";
  return (
    <div className="grid gap-5 sm:grid-cols-[1.2fr_1fr]">
      <div className="overflow-hidden rounded-xl border border-line bg-paper">
        <img src={m.url} alt={m.alt} className="max-h-[60vh] w-full object-contain" />
      </div>
      <div className="space-y-4">
        <dl className="grid grid-cols-2 gap-2 text-sm">
          <dt className="text-muted">Kích thước</dt><dd className="tabular-nums">{m.width && m.height ? `${m.width} × ${m.height}px` : "—"}</dd>
          <dt className="text-muted">Dung lượng</dt><dd className="tabular-nums">{fmtBytes(m.size_bytes)}</dd>
          <dt className="text-muted">Tải lên</dt><dd>{dateTime(m.created_at)}</dd>
          {m.original_name && <><dt className="text-muted">Tên file</dt><dd className="break-all">{m.original_name}</dd></>}
        </dl>
        <form onSubmit={(e) => { e.preventDefault(); save.mutate(); }} className="space-y-2">
          <Field label="Mô tả ảnh" hint="Đọc cho người dùng trình đọc màn hình và khi ảnh không tải được">
            <input maxLength={300} disabled={!owner} value={alt} onChange={(e) => setAlt(e.target.value)} className={inputCls} placeholder="vd. Cổng hoa hồng trắng tiệc cưới" />
          </Field>
          {owner && <Button type="submit" variant="secondary" disabled={alt.trim() === m.alt} loading={save.isPending}>{save.isSuccess && alt.trim() === m.alt ? "Đã lưu" : "Lưu mô tả"}</Button>}
          {save.error && <ErrorBox message={friendlyError(save.error)} />}
        </form>
        <div>
          <p className="mb-1 text-sm font-medium text-ink">Đang dùng ở</p>
          <UsedBy items={m.used_by} />
        </div>
        <div className="flex flex-wrap gap-2 border-t border-line pt-4">
          <Button type="button" variant="secondary" onClick={() => navigator.clipboard.writeText(m.url).then(() => setCopied(true))}>{copied ? "Đã chép link" : "Chép link ảnh"}</Button>
          {owner && <Button type="button" variant="danger" onClick={() => setConfirm(true)}>Xóa ảnh</Button>}
        </div>
      </div>
      <ConfirmDialog open={confirm} title="Xóa ảnh khỏi thư viện?" confirmLabel="Xóa" danger busy={del.isPending}
        error={del.error && !blocked ? friendlyError(del.error) : null}
        onConfirm={() => del.mutate(m.id, { onSuccess: () => { setConfirm(false); onClose(); } })}
        onClose={() => { setConfirm(false); del.reset(); }}>
        {blocked ? (
          <div role="alert" className="space-y-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-red-800">
            <p className="font-medium">Ảnh đang được dùng, gỡ ảnh khỏi những mục này trước:</p>
            <UsedBy items={((del.error as ApiError).extra.used_by as MediaUsage[]) ?? []} />
          </div>
        ) : (
          <p>Ảnh sẽ bị xóa hẳn và link ảnh không mở được nữa. Không hoàn tác được.</p>
        )}
      </ConfirmDialog>
    </div>
  );
}

export function MediaPage() {
  const owner = useSession()?.role === "owner";
  const list = useQuery({ queryKey: ["media"], queryFn: () => admin.media() });
  const { upload, progress, error, busy } = useUploader();
  const [show, setShow] = useState<Show>("all");
  const [open, setOpen] = useState<number | null>(null);
  const items = (list.data?.items ?? []).filter((m) => show === "all" || (show === "used") === m.used_by.length > 0);
  const current = list.data?.items.find((m) => m.id === open) ?? null;

  return (
    <div className="space-y-6">
      <PageTitle sub="Ảnh bó hoa, loại hoa và dịch vụ sự kiện. Ảnh được nén trước khi tải lên và lưu trên máy chủ của shop.">Thư viện ảnh</PageTitle>
      {owner && (
        <Card>
          <DropZone busy={busy} onFiles={(f) => void upload(f)}>
            {progress ? `Đang nén và tải ${progress.done}/${progress.total}…` : undefined}
          </DropZone>
          {error && <div className="mt-3"><ErrorBox message={error} /></div>}
        </Card>
      )}
      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <p className="text-sm text-muted">{list.data ? `${list.data.total} ảnh` : ""}</p>
          <FilterSelect<Show> label="Lọc" value={show} onChange={setShow}
            options={[{ value: "all", label: "Tất cả ảnh" }, { value: "used", label: "Đang dùng" }, { value: "unused", label: "Chưa dùng" }]} />
        </div>
        {list.isPending ? <Loading /> : list.error ? <ErrorBox message={friendlyError(list.error)} onRetry={() => list.refetch()} /> : items.length === 0 ? (
          <p className="py-10 text-center text-sm text-muted">{show === "all" ? "Chưa có ảnh nào. Kéo thả ảnh vào ô phía trên để bắt đầu." : "Không có ảnh nào khớp bộ lọc."}</p>
        ) : (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-6">
            {items.map((m) => (
              <li key={m.id}>
                <button type="button" onClick={() => setOpen(m.id)} className="group block w-full text-left">
                  <span className="relative block aspect-square overflow-hidden rounded-xl border border-line bg-paper">
                    <img src={m.url} alt={m.alt} loading="lazy" className="size-full object-cover transition duration-300 group-hover:scale-[1.03]" />
                    {m.used_by.length > 0 && <span className="absolute left-1.5 top-1.5 rounded-md bg-white/95 px-1.5 py-0.5 text-[11px] font-medium text-sage-800">Đang dùng · {m.used_by.length}</span>}
                  </span>
                  <span className="mt-1 block truncate text-xs text-muted">{m.alt || m.original_name || `Ảnh #${m.id}`}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Dialog wide open={current !== null} title={current?.alt || current?.original_name || "Ảnh"} onClose={() => setOpen(null)}>
        {current && <Detail key={current.id} m={current} onClose={() => setOpen(null)} />}
      </Dialog>
    </div>
  );
}
