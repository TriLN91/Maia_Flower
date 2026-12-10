import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link } from "react-router";
import { BtnArrow, btnCls } from "../../components/ui";
import { photoSrc, photoSrcSet, photosFor, type EventPhoto } from "./photos";

/**
 * Mẫu trang trí: lưới ảnh nhiều cỡ theo loại sự kiện, bấm để xem lớn (← → để chuyển ảnh).
 * Ảnh là tham khảo phong cách — nút trong ảnh lớn đưa khách tới form tư vấn đúng nhóm.
 */
export function Lookbook({ cat, catName }: { cat: string; catName?: string }) {
  const photos = photosFor(cat || undefined);
  const list = photos.length ? photos : photosFor();
  const [open, setOpen] = useState<number | null>(null);
  return (
    <>
      <ul className="columns-2 gap-3 sm:columns-3 sm:gap-4 lg:columns-4 [&>li]:mb-3 sm:[&>li]:mb-4">
        {list.map((p, i) => (
          <li key={p.id} className="break-inside-avoid">
            <button type="button" onClick={() => setOpen(i)} aria-label={`Xem lớn: ${p.alt}`}
              className="group block w-full overflow-hidden rounded-2xl bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-700">
              <img src={photoSrc(p, 500)} srcSet={photoSrcSet(p)} sizes="(max-width: 639px) 50vw, (max-width: 1023px) 33vw, 25vw"
                alt={p.alt} loading="lazy" style={{ aspectRatio: String(p.ratio) }}
                className="w-full object-cover transition duration-500 ease-out group-hover:scale-[1.03]" />
            </button>
          </li>
        ))}
      </ul>
      {open !== null && <Lightbox photos={list} index={open} onIndex={setOpen} onClose={() => setOpen(null)} cat={cat} catName={catName} />}
    </>
  );
}

function Lightbox({ photos, index, onIndex, onClose, cat, catName }: { photos: EventPhoto[]; index: number; onIndex: (i: number) => void; onClose: () => void; cat: string; catName?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const p = photos[index];
  const go = (d: number) => onIndex((index + d + photos.length) % photos.length);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const nav = "flex size-12 items-center justify-center rounded-full bg-white/90 text-2xl text-ink shadow transition hover:bg-white";
  const target = cat || p.cats[0];
  return createPortal(
    <dialog ref={ref} onClose={onClose} onCancel={(e) => { e.preventDefault(); onClose(); }} aria-label={p.alt}
      className="m-auto h-dvh max-h-none w-screen max-w-none bg-ink/95 p-0 text-cream backdrop:bg-ink/80">
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="text-sm tabular-nums text-stone-300">{index + 1} / {photos.length}</span>
          <button type="button" onClick={onClose} className="flex size-11 items-center justify-center rounded-md text-3xl leading-none text-stone-200 hover:bg-white/10" aria-label="Đóng">×</button>
        </div>
        <div className="relative flex min-h-0 flex-1 items-center justify-center px-4">
          <img key={p.id} src={photoSrc(p, 1280)} srcSet={photoSrcSet(p)} sizes="100vw" alt={p.alt} className="max-h-full max-w-full animate-fade-up rounded-xl object-contain" />
          {photos.length > 1 && (
            <>
              <button type="button" onClick={() => go(-1)} className={`${nav} absolute left-3 top-1/2 -translate-y-1/2`} aria-label="Ảnh trước">‹</button>
              <button type="button" onClick={() => go(1)} className={`${nav} absolute right-3 top-1/2 -translate-y-1/2`} aria-label="Ảnh sau">›</button>
            </>
          )}
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
          <p className="max-w-xl text-sm text-stone-300">Shop làm theo phong cách này với hoa, màu và ngân sách của bạn.</p>
          <Link to={`/dich-vu-su-kien/tu-van?nhom=${target}`} onClick={onClose} className={btnCls("secondary", "border-cream bg-cream hover:bg-white")}>
            Tư vấn {catName ? catName.toLowerCase() : "mẫu này"} <BtnArrow />
          </Link>
        </div>
      </div>
    </dialog>,
    document.body,
  );
}
