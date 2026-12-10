import { useQuery } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { Link, useParams } from "react-router";
import { ApiError } from "../../api/client";
import { eventsApi, packagePrice, PRICING_LABEL, RECURRENCE_LABEL, servicePrice } from "../../api/events";
import { ChevronLeftIcon, LeafIcon } from "../../components/icons";
import { BtnArrow, Empty, ErrorBox, Loading, btnCls } from "../../components/ui";
import { friendlyError } from "../../lib/errors";
import { money } from "../../lib/format";
import { useTitle } from "../../lib/title";
import { PackageCard } from "./EventsLandingPage";
import { Lookbook } from "./Lookbook";
import { EVENT_PHOTOS, photoSrc, photoSrcSet, photosFor } from "./photos";

function Back() {
  return (
    <Link to="/dich-vu-su-kien" className="inline-flex min-h-11 items-center gap-1 text-sm text-muted transition hover:text-ink">
      <ChevronLeftIcon className="size-4" /> Dịch vụ sự kiện
    </Link>
  );
}

function NotFoundOr({ error, retry }: { error: unknown; retry: () => void }) {
  if (error instanceof ApiError && error.status === 404) {
    return (
      <Empty icon={<LeafIcon />} title="Không tìm thấy">
        <p>Mục này không còn hoặc đã đổi tên.</p>
        <Link to="/dich-vu-su-kien" className={btnCls("primary", "mt-6")}>Xem các dịch vụ <BtnArrow /></Link>
      </Empty>
    );
  }
  return <ErrorBox message={friendlyError(error)} onRetry={retry} />;
}

/** Thư viện ảnh: ảnh lớn + dải ảnh nhỏ để đổi. Không có ảnh thì dùng ảnh có sẵn của shop. */
function Gallery({ urls, alt, cat }: { urls: string[]; alt: string; cat: string }) {
  const [i, setI] = useState(0);
  if (urls.length === 0) {
    const p = photosFor(cat)[0] ?? EVENT_PHOTOS[0];
    return (
      <div className="aspect-[4/5] overflow-hidden rounded-[2rem] bg-paper">
        <img src={photoSrc(p, 1280)} srcSet={photoSrcSet(p)} sizes="(max-width: 1023px) 100vw, 560px" alt={p.alt} className="size-full object-cover" />
      </div>
    );
  }
  return (
    <div className="space-y-3">
      <div className="aspect-[4/5] overflow-hidden rounded-[2rem] bg-paper">
        <img src={urls[i]} alt={alt} className="size-full object-cover" />
      </div>
      {urls.length > 1 && (
        <div className="flex gap-2 overflow-x-auto">
          {urls.map((u, k) => (
            <button key={u} type="button" onClick={() => setI(k)} aria-label={`Ảnh ${k + 1}`} aria-pressed={k === i}
              className={`size-16 shrink-0 overflow-hidden rounded-xl border-2 transition ${k === i ? "border-brand-700" : "border-transparent opacity-80 hover:opacity-100"}`}>
              <img src={u} alt="" className="size-full object-cover" loading="lazy" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="border-t border-line py-3">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="mt-0.5 text-ink">{children}</dd>
    </div>
  );
}

export function EventServicePage() {
  const { slug = "" } = useParams();
  const s = useQuery({ queryKey: ["pub-ev-service", slug], queryFn: () => eventsApi.service(slug) });
  const cats = useQuery({ queryKey: ["pub-ev-categories"], queryFn: eventsApi.categories });
  const related = useQuery({
    queryKey: ["pub-ev-packages", s.data?.category.slug],
    queryFn: () => eventsApi.packages({ category: s.data!.category.slug }),
    enabled: !!s.data,
  });
  useTitle(s.data?.name);
  if (s.isPending) return <Loading />;
  if (s.error) return <NotFoundOr error={s.error} retry={() => s.refetch()} />;
  const v = s.data;
  const types = v.event_type_slugs.map((t) => cats.data?.find((c) => c.slug === t)?.name ?? t);
  const pkgs = (related.data?.items ?? []).filter((p) => p.items.some((i) => i.service_id === v.id));

  return (
    <div className="space-y-20">
      <div className="grid items-start gap-10 lg:grid-cols-[1fr_1fr] lg:gap-14">
        <Gallery urls={v.image_urls} alt={v.name} cat={v.category.slug} />
        <div className="space-y-6 lg:sticky lg:top-28">
          <Back />
          <div className="space-y-3">
            <p className="eyebrow">{v.category.name}</p>
            <h1 className="display text-4xl text-ink sm:text-5xl">{v.name}</h1>
            <p className="text-xl font-medium tabular-nums text-ink">{servicePrice(v, money)}</p>
            <p className="text-sm text-muted">Giá tham khảo. Giá chốt nằm trong báo giá sau khi shop tư vấn.</p>
          </div>
          {v.description && <p className="whitespace-pre-line text-stone-700">{v.description}</p>}
          <dl>
            <Fact label="Cách tính giá">{PRICING_LABEL[v.pricing_model]}{v.unit_label ? ` (theo ${v.unit_label})` : ""}</Fact>
            {v.prep_days != null && <Fact label="Đặt trước">Ít nhất {v.prep_days} ngày trước sự kiện</Fact>}
            {types.length > 0 && <Fact label="Phù hợp">{types.join(", ")}</Fact>}
            <Fact label="Tình trạng">{v.is_available ? "Đang nhận lịch" : "Tạm kín lịch, vẫn nhận tư vấn cho ngày khác"}</Fact>
          </dl>
          {v.scope && (
            <div>
              <h2 className="font-medium text-ink">Phạm vi công việc</h2>
              <p className="mt-1 whitespace-pre-line text-sm text-stone-700">{v.scope}</p>
            </div>
          )}
          <Link to={`/dich-vu-su-kien/tu-van?nhom=${v.category.slug}&dich-vu=${v.id}`} className={btnCls("primary", "w-full sm:w-auto")}>
            Nhận tư vấn & báo giá <BtnArrow />
          </Link>
        </div>
      </div>
      <section className="space-y-6">
        <h2 className="display text-3xl text-ink">Ý tưởng tương tự</h2>
        <Lookbook cat={v.category.slug} catName={v.category.name} />
      </section>
      {pkgs.length > 0 && (
        <section className="space-y-6">
          <h2 className="display text-3xl text-ink">Gói có dịch vụ này</h2>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{pkgs.map((p) => <PackageCard key={p.id} p={p} />)}</div>
        </section>
      )}
    </div>
  );
}

export function EventPackagePage() {
  const { slug = "" } = useParams();
  const p = useQuery({ queryKey: ["pub-ev-package", slug], queryFn: () => eventsApi.package(slug) });
  useTitle(p.data?.name);
  if (p.isPending) return <Loading />;
  if (p.error) return <NotFoundOr error={p.error} retry={() => p.refetch()} />;
  const v = p.data;
  const included = v.items.filter((i) => !i.is_optional);
  const optional = v.items.filter((i) => i.is_optional);
  const itemRow = (i: (typeof v.items)[number]) => (
    <li key={i.id} className="flex items-baseline justify-between gap-4 border-t border-line py-3">
      <span className="text-ink">{i.description}{i.area && <span className="block text-sm text-muted">{i.area}</span>}</span>
      <span className="shrink-0 tabular-nums text-stone-600">{i.quantity} {i.unit_label ?? ""}</span>
    </li>
  );

  return (
    <div className="space-y-20">
    <div className="grid items-start gap-10 lg:grid-cols-[1fr_1fr] lg:gap-14">
      <Gallery urls={v.image_urls} alt={v.name} cat={v.category.slug} />
      <div className="space-y-6">
        <Back />
        <div className="space-y-3">
          <p className="eyebrow">{v.category.name} · {v.package_type === "recurring" ? `Định kỳ ${RECURRENCE_LABEL[v.recurrence ?? ""] ?? ""}` : "Một lần"}</p>
          <h1 className="display text-4xl text-ink sm:text-5xl">{v.name}</h1>
          <p className="text-xl font-medium tabular-nums text-ink">{packagePrice(v, money)}</p>
          <p className="text-sm text-muted">Giá ước tính.{v.pricing_notes ? ` ${v.pricing_notes}` : ""} Giá chốt nằm trong báo giá.</p>
        </div>
        {v.description && <p className="whitespace-pre-line text-stone-700">{v.description}</p>}
        {included.length > 0 && (
          <section>
            <h2 className="font-medium text-ink">Gói gồm</h2>
            <ul className="mt-2">{included.map(itemRow)}</ul>
          </section>
        )}
        {optional.length > 0 && (
          <section>
            <h2 className="font-medium text-ink">Có thể thêm</h2>
            <ul className="mt-2">{optional.map(itemRow)}</ul>
          </section>
        )}
        <dl>
          {v.decoration_areas.length > 0 && <Fact label="Khu vực trang trí">{v.decoration_areas.join(" · ")}</Fact>}
          {v.min_order_amount != null && <Fact label="Giá trị tối thiểu">{money(v.min_order_amount)}</Fact>}
          {v.duration_hours != null && <Fact label="Thời lượng">{v.duration_hours} giờ</Fact>}
          <Fact label="Điều chỉnh">{v.is_customizable ? "Đổi được thành phần theo ý bạn" : "Gói cố định"}</Fact>
        </dl>
        <Link to={`/dich-vu-su-kien/tu-van?nhom=${v.category.slug}&goi=${v.id}`} className={btnCls("primary", "w-full sm:w-auto")}>
          Yêu cầu báo giá gói này <BtnArrow />
        </Link>
      </div>
    </div>
      <section className="space-y-6">
        <h2 className="display text-3xl text-ink">Ý tưởng tương tự</h2>
        <Lookbook cat={v.category.slug} catName={v.category.name} />
      </section>
    </div>
  );
}
