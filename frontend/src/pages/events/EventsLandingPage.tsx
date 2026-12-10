import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router";
import { api } from "../../api/client";
import { eventsApi, packagePrice, RECURRENCE_LABEL, servicePrice, type EventPackage, type EventService } from "../../api/events";
import { LeafIcon } from "../../components/icons";
import { BtnArrow, ErrorBox, btnCls } from "../../components/ui";
import { friendlyError } from "../../lib/errors";
import { money } from "../../lib/format";
import { useTitle } from "../../lib/title";
import { Lookbook } from "./Lookbook";
import { EVENT_PHOTOS, photoSrc, photoSrcSet, photosFor } from "./photos";

const STEPS = [
  { t: "Gửi yêu cầu", d: "Cho shop biết loại sự kiện, ngày, địa điểm và ngân sách dự kiến. Chỉ cần tên và số điện thoại." },
  { t: "Tư vấn", d: "Shop gọi lại, hỏi thêm về phong cách, màu hoa, khu vực cần trang trí." },
  { t: "Báo giá từng hạng mục", d: "Bạn nhận link báo giá ghi rõ hoa, công dựng, vận chuyển. Có thể xin chỉnh, mỗi lần chỉnh là một phiên bản mới." },
  { t: "Chốt lịch & đặt cọc", d: "Bạn chấp nhận báo giá trên link. Shop xác nhận lịch và ghi nhận tiền cọc." },
  { t: "Chuẩn bị, giao & dựng", d: "Hoa được giữ từ kho trong 7 ngày trước sự kiện để còn tươi, rồi giao và dựng đúng giờ đã hẹn." },
];

function ServiceCard({ s, i }: { s: EventService; i: number }) {
  const pool = photosFor(s.category.slug);
  const photo = (pool.length ? pool : EVENT_PHOTOS)[i % (pool.length || EVENT_PHOTOS.length)];
  return (
    <article className="group relative flex flex-col gap-3 transition duration-300 hover:-translate-y-0.5">
      <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-paper">
        {s.image_urls[0] ? (
          <img src={s.image_urls[0]} alt={s.name} loading="lazy" className="size-full object-cover transition duration-500 ease-out group-hover:scale-[1.03]" />
        ) : (
          <img src={photoSrc(photo)} srcSet={photoSrcSet(photo)} sizes="(max-width: 639px) 100vw, 33vw" alt={photo.alt} loading="lazy" className="size-full object-cover transition duration-500 ease-out group-hover:scale-[1.03]" />
        )}
        {!s.is_available && <span className="absolute left-3 top-3 rounded-md bg-white/95 px-2 py-1 text-xs font-medium text-stone-700">Tạm kín lịch</span>}
      </div>
      <div className="space-y-1 px-0.5">
        <p className="text-[13px] text-sage-700">{s.category.name}</p>
        <h3 className="text-[1.0625rem] font-medium leading-snug tracking-tight text-ink">
          <Link to={`/dich-vu-su-kien/dich-vu/${s.slug}`} className="after:absolute after:inset-0">{s.name}</Link>
        </h3>
        {s.description && <p className="line-clamp-2 text-sm text-muted">{s.description}</p>}
        <p className="text-sm font-medium tabular-nums text-ink">{servicePrice(s, money)}</p>
      </div>
    </article>
  );
}

export function PackageCard({ p }: { p: EventPackage }) {
  const included = p.items.filter((i) => !i.is_optional);
  return (
    <article className="panel group relative flex flex-col p-5 transition duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_40px_-28px_rgba(43,35,38,.45)] sm:p-6">
      {p.image_urls[0] && (
        <div className="-mx-5 -mt-5 mb-5 aspect-[16/9] overflow-hidden rounded-t-3xl sm:-mx-6 sm:-mt-6">
          <img src={p.image_urls[0]} alt={p.name} loading="lazy" className="size-full object-cover transition duration-500 group-hover:scale-[1.03]" />
        </div>
      )}
      <p className="text-[13px] text-sage-700">{p.category.name} · {p.package_type === "recurring" ? `Định kỳ ${RECURRENCE_LABEL[p.recurrence ?? ""] ?? ""}` : "Một lần"}</p>
      <h3 className="mt-1 text-xl font-medium tracking-tight text-ink">
        <Link to={`/dich-vu-su-kien/goi/${p.slug}`} className="after:absolute after:inset-0">{p.name}</Link>
      </h3>
      {p.description && <p className="mt-2 line-clamp-3 text-sm text-muted">{p.description}</p>}
      {included.length > 0 && (
        <ul className="mt-4 space-y-1.5 text-sm text-stone-700">
          {included.slice(0, 4).map((i) => (
            <li key={i.id} className="flex gap-2"><span className="mt-2 size-1 shrink-0 rounded-full bg-brand-700" aria-hidden />{i.quantity > 1 ? `${i.quantity} ${i.unit_label ?? ""} ` : ""}{i.description}</li>
          ))}
          {included.length > 4 && <li className="text-muted">+ {included.length - 4} hạng mục khác</li>}
        </ul>
      )}
      <div className="mt-auto pt-5">
        <p className="text-xs text-muted">Giá ước tính</p>
        <p className="text-lg font-medium tabular-nums text-ink">{packagePrice(p, money)}</p>
      </div>
    </article>
  );
}

export function EventsLandingPage() {
  useTitle("Hoa cưới, hoa sự kiện & hoa nhà hàng");
  const [params, setParams] = useSearchParams();
  const cat = params.get("nhom") ?? "";
  const cats = useQuery({ queryKey: ["pub-ev-categories"], queryFn: eventsApi.categories });
  const services = useQuery({ queryKey: ["pub-ev-services", cat], queryFn: () => eventsApi.services({ category: cat || undefined }) });
  const packages = useQuery({ queryKey: ["pub-ev-packages", cat], queryFn: () => eventsApi.packages({ category: cat || undefined }) });
  const info = useQuery({ queryKey: ["shop-info"], queryFn: api.shopInfo });
  const catName = cats.data?.find((c) => c.slug === cat)?.name;
  const hero = EVENT_PHOTOS[0];
  const band = EVENT_PHOTOS.find((p) => p.id === "f193497696")!;

  return (
    <div className="space-y-24 sm:space-y-32">
      {/* Hero: chữ trái, ảnh lớn phải */}
      <section className="grid items-center gap-10 lg:grid-cols-[1.05fr_1fr] lg:gap-14">
        <div className="animate-fade-up space-y-6">
          <p className="eyebrow">Dịch vụ hoa sự kiện · TP.HCM</p>
          <h1 className="display text-[2.6rem] text-ink sm:text-6xl">Hoa cho tiệc cưới, nhà hàng và sự kiện doanh nghiệp</h1>
          <p className="max-w-lg text-lg text-muted">
            Báo giá ghi rõ từng hạng mục hoa, công dựng và vận chuyển. Hoa lấy từ kho của shop trong 7 ngày trước sự kiện để còn tươi tới hôm đó.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to="/dich-vu-su-kien/tu-van" className={btnCls("primary")}>Gửi yêu cầu tư vấn <BtnArrow /></Link>
            <a href={packages.data?.items.length ? "#goi" : "#dich-vu"} className={btnCls("secondary")}>{packages.data?.items.length ? "Xem gói dịch vụ" : "Xem dịch vụ"}</a>
          </div>
        </div>
        <div className="relative aspect-[4/5] overflow-hidden rounded-[2rem] bg-paper sm:aspect-[5/5] lg:aspect-[4/5]">
          <img src={photoSrc(hero, 1280)} srcSet={photoSrcSet(hero)} sizes="(max-width: 1023px) 100vw, 560px" alt={hero.alt} fetchPriority="high" className="size-full object-cover" />
        </div>
      </section>

      {/* Nhóm dịch vụ: lọc catalog bên dưới */}
      <section id="dich-vu" className="scroll-mt-24 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <p className="eyebrow">Dịch vụ</p>
            <h2 className="display text-3xl text-ink sm:text-4xl">{catName ? `Dịch vụ cho ${catName.toLowerCase()}` : "Shop nhận trang trí cho"}</h2>
          </div>
        </div>
        {cats.data && cats.data.length > 0 && (
          <nav aria-label="Lọc theo loại sự kiện" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
            <ul className="flex gap-2 sm:flex-wrap">
              <li>
                <button type="button" onClick={() => setParams({}, { replace: true })} aria-pressed={!cat}
                  className={`min-h-11 whitespace-nowrap rounded-full border px-4 text-sm transition ${!cat ? "border-ink bg-ink text-cream" : "border-line bg-white text-stone-700 hover:border-stone-400"}`}>Tất cả</button>
              </li>
              {cats.data.map((c) => (
                <li key={c.id}>
                  <button type="button" onClick={() => setParams({ nhom: c.slug }, { replace: true })} aria-pressed={cat === c.slug} title={c.description}
                    className={`min-h-11 whitespace-nowrap rounded-full border px-4 text-sm transition ${cat === c.slug ? "border-ink bg-ink text-cream" : "border-line bg-white text-stone-700 hover:border-stone-400"}`}>{c.name}</button>
                </li>
              ))}
            </ul>
          </nav>
        )}
        {services.error ? <ErrorBox message={friendlyError(services.error)} onRetry={() => services.refetch()} /> : services.isPending ? (
          <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3" aria-hidden>
            {[0, 1, 2].map((i) => <div key={i} className="aspect-[4/3] animate-pulse rounded-3xl bg-paper" />)}
          </div>
        ) : services.data.items.length === 0 ? (
          <div className="panel flex flex-col items-start gap-4 p-6 sm:flex-row sm:items-center sm:justify-between sm:p-8">
            <div className="flex items-start gap-4">
              <span className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-paper text-brand-700"><LeafIcon /></span>
              <div>
                <p className="font-medium text-ink">{catName ? `Shop chưa đăng dịch vụ cho ${catName.toLowerCase()}` : "Shop đang cập nhật danh sách dịch vụ"}</p>
                <p className="mt-1 text-sm text-muted">Bạn vẫn gửi yêu cầu được: shop tư vấn và báo giá riêng theo sự kiện của bạn.</p>
              </div>
            </div>
            <Link to={`/dich-vu-su-kien/tu-van${cat ? `?nhom=${cat}` : ""}`} className={btnCls("primary", "shrink-0")}>Gửi yêu cầu <BtnArrow /></Link>
          </div>
        ) : (
          <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {services.data.items.map((s, i) => <ServiceCard key={s.id} s={s} i={i} />)}
          </div>
        )}
      </section>

      {/* Mẫu trang trí: ảnh tham khảo theo loại sự kiện đang chọn */}
      <section id="mau" className="scroll-mt-24 space-y-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div className="max-w-2xl space-y-2">
            <p className="eyebrow">Mẫu trang trí</p>
            <h2 className="display text-3xl text-ink sm:text-4xl">{catName ? `Ý tưởng cho ${catName.toLowerCase()}` : "Ý tưởng hoa cho từng loại tiệc"}</h2>
            <p className="text-muted">Ảnh tham khảo phong cách. Chọn mẫu bạn thích, shop tư vấn hoa, màu và mức giá theo ngân sách của bạn.</p>
          </div>
          <Link to={`/dich-vu-su-kien/tu-van${cat ? `?nhom=${cat}` : ""}`} className={btnCls("secondary")}>Gửi mẫu bạn thích <BtnArrow /></Link>
        </div>
        <Lookbook cat={cat} catName={catName} />
      </section>

      {/* Gói: chỉ hiện khi shop có gói */}
      {packages.data && packages.data.items.length > 0 && (
        <section id="goi" className="scroll-mt-24 space-y-8">
          <div className="space-y-2">
            <p className="eyebrow">Gói dịch vụ</p>
            <h2 className="display text-3xl text-ink sm:text-4xl">Gói tham khảo</h2>
            <p className="max-w-xl text-muted">Giá trong gói là ước tính. Giá chốt nằm ở báo giá shop gửi sau khi tư vấn.</p>
          </div>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {packages.data.items.map((p) => <PackageCard key={p.id} p={p} />)}
          </div>
        </section>
      )}

      {/* Quy trình */}
      <section className="space-y-10">
        <div className="max-w-2xl space-y-2">
          <p className="eyebrow">Cách làm việc</p>
          <h2 className="display text-3xl text-ink sm:text-4xl">Từ cuộc gọi đầu tiên tới lúc dựng xong hoa</h2>
        </div>
        <ol className="grid gap-px overflow-hidden rounded-3xl border border-line bg-line sm:grid-cols-2 lg:grid-cols-5">
          {STEPS.map((s, i) => (
            <li key={s.t} className="flex flex-col gap-3 bg-cream p-6">
              <span className="display text-4xl tabular-nums text-brand-700">{String(i + 1).padStart(2, "0")}</span>
              <h3 className="font-medium text-ink">{s.t}</h3>
              <p className="text-sm leading-relaxed text-muted">{s.d}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Lời mời gửi yêu cầu */}
      <section className="grid overflow-hidden rounded-[2rem] bg-ink text-cream lg:grid-cols-2">
        <div className="flex flex-col justify-center gap-6 p-8 sm:p-12">
          <h2 className="display text-3xl sm:text-5xl">Kể cho shop về sự kiện của bạn</h2>
          <p className="max-w-md text-stone-300">Shop đọc từng yêu cầu và gọi lại để tư vấn. Gửi yêu cầu không phải là đặt lịch, bạn chưa phải trả gì.</p>
          <div className="flex flex-wrap gap-3">
            <Link to="/dich-vu-su-kien/tu-van" className={btnCls("secondary", "border-cream bg-cream hover:bg-white")}>Gửi yêu cầu tư vấn <BtnArrow /></Link>
          </div>
          {info.data?.shop_address && <p className="text-sm text-stone-400">Xưởng hoa: {info.data.shop_address}</p>}
        </div>
        <div className="relative min-h-72">
          <img src={photoSrc(band)} srcSet={photoSrcSet(band)} sizes="(max-width: 1023px) 100vw, 50vw" alt={band.alt} loading="lazy" className="absolute inset-0 size-full object-cover" />
        </div>
      </section>
    </div>
  );
}
