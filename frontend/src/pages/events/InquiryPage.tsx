import { useMutation, useQuery } from "@tanstack/react-query";
import { useId, useMemo, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router";
import { CONTACT_LABEL, eventsApi, type ContactPreference, type InquiryCreate, type InquiryCreated } from "../../api/events";
import { CheckIcon } from "../../components/icons";
import { BtnArrow, Button, ErrorBox, btnCls } from "../../components/ui";
import { friendlyError } from "../../lib/errors";
import { money } from "../../lib/format";
import { useTitle } from "../../lib/title";

// Cùng điều kiện với backend (schemas/catalog.py Phone) + ít nhất 9 chữ số
const PHONE_RE = /^\+?[0-9 .-]{8,20}$/;
const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
const URL_RE = /^https?:\/\/\S+$/;
const todayVN = () => new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });

/**
 * Câu hỏi riêng theo loại sự kiện. Backend có các trường chung (số khách, số bàn, số khu vực,
 * tên doanh nghiệp…); câu hỏi không có trường riêng được ghi vào "Yêu cầu" kèm nhãn rõ ràng.
 */
interface Profile {
  business?: string; // nhãn ô tên doanh nghiệp, có thì hiện
  date: string;
  venue: string;
  guests?: boolean;
  tables?: boolean;
  zones?: string;
  areas?: string[]; // khu vực trang trí (chọn nhiều)
  extras?: { key: string; label: string }[];
  frequency?: boolean;
}
const PROFILES: Record<string, Profile> = {
  "tiec-cuoi": {
    date: "Ngày cưới", venue: "Nhà hàng / địa điểm tổ chức", guests: true, tables: true, zones: "Số khu vực trang trí",
    areas: ["Lễ gia tiên", "Lễ đường / lễ thành hôn", "Cổng chào", "Bàn gallery / bàn ký tên", "Sân khấu", "Bàn tiệc", "Xe hoa"],
    extras: [{ key: "bridal", label: "Cần hoa cầm tay cô dâu" }, { key: "boutonniere", label: "Hoa cài áo chú rể / gia đình" }],
  },
  "dam-hoi": {
    date: "Ngày đám hỏi", venue: "Địa điểm (nhà riêng / nhà hàng)", guests: true, tables: true, zones: "Số khu vực trang trí",
    areas: ["Bàn thờ gia tiên", "Phông nền chụp ảnh", "Cổng / lối vào", "Bàn tiệc", "Mâm quả"],
    extras: [{ key: "bridal", label: "Cần hoa cầm tay cô dâu" }],
  },
  "nha-hang-khach-san": {
    business: "Tên nhà hàng / khách sạn", date: "Ngày muốn bắt đầu", venue: "Chi nhánh", zones: "Số khu vực cần cắm hoa",
    areas: ["Sảnh / quầy lễ tân", "Bàn ăn", "Quầy bar", "Phòng riêng", "Phòng khách sạn", "Lối vào"], frequency: true,
  },
  "su-kien-doanh-nghiep": {
    business: "Tên công ty", date: "Ngày sự kiện", venue: "Địa điểm tổ chức", guests: true, zones: "Số khu vực trang trí",
    areas: ["Sân khấu", "Bục phát biểu", "Bàn đại biểu", "Khu check-in", "Bàn tiệc", "Sảnh đón khách"],
    extras: [{ key: "brand", label: "Hoa theo màu thương hiệu / có logo" }],
  },
  "khai-truong": {
    business: "Tên cửa hàng / doanh nghiệp", date: "Ngày khai trương", venue: "Địa điểm khai trương", guests: true,
    areas: ["Cổng hoa", "Kệ hoa chúc mừng", "Băng rôn / backdrop", "Bàn lễ cắt băng", "Mặt tiền cửa hàng"],
  },
};
const DEFAULT_PROFILE: Profile = { date: "Ngày sự kiện", venue: "Địa điểm", guests: true, zones: "Số khu vực trang trí" };
const STYLES = ["Tối giản, thanh lịch", "Lãng mạn, nhiều hoa", "Cổ điển", "Hiện đại", "Đồng quê / rustic", "Nhiệt đới"];
const FREQ = ["Hằng tuần", "2 tuần một lần", "Hằng tháng", "Theo dịp"];

function Section({ n, title, sub, children }: { n: number; title: string; sub?: string; children: ReactNode }) {
  const id = useId();
  return (
    <fieldset aria-labelledby={id} className="grid gap-6 border-t border-line pt-8 lg:grid-cols-[14rem_1fr] lg:gap-10">
      <div>
        <span className="display block text-3xl tabular-nums text-brand-700" aria-hidden>{String(n).padStart(2, "0")}</span>
        <h2 id={id} className="mt-1 text-lg font-medium text-ink">{title}</h2>
        {sub && <p className="mt-1 text-sm text-muted">{sub}</p>}
      </div>
      <div className="min-w-0 space-y-5">{children}</div>
    </fieldset>
  );
}
function F({ label, hint, error, children, req }: { label: string; hint?: string; error?: string | null; children: ReactNode; req?: boolean }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-stone-700">{label}{req && <span className="text-brand-700"> *</span>}</span>
      {children}
      {error ? <span className="block text-xs text-red-700" role="alert">{error}</span> : hint ? <span className="block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}
function Chip({ on, onClick, children }: { on: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={on} onClick={onClick}
      className={`inline-flex min-h-11 items-center gap-2 rounded-full border px-4 text-sm transition ${on ? "border-brand-700 bg-brand-50 text-brand-800" : "border-line bg-white text-stone-700 hover:border-stone-400"}`}>
      {on && <CheckIcon className="size-4" />}{children}
    </button>
  );
}

export function InquiryPage() {
  useTitle("Gửi yêu cầu tư vấn hoa sự kiện");
  const [params] = useSearchParams();
  const cats = useQuery({ queryKey: ["pub-ev-categories"], queryFn: eventsApi.categories });
  const [catSlug, setCatSlug] = useState(params.get("nhom") ?? "");
  const services = useQuery({ queryKey: ["pub-ev-services", catSlug], queryFn: () => eventsApi.services({ category: catSlug || undefined }) });
  const packages = useQuery({ queryKey: ["pub-ev-packages", catSlug], queryFn: () => eventsApi.packages({ category: catSlug || undefined }) });
  const profile = PROFILES[catSlug] ?? DEFAULT_PROFILE;
  const cat = cats.data?.find((c) => c.slug === catSlug);

  const [f, setF] = useState({
    name: "", phone: "", email: "", business: "", contact: "phone" as ContactPreference,
    date: "", time: "", venue: "", address: "", guests: "", tables: "", zones: "",
    budgetMin: "", budgetMax: "", flowers: "", colors: "", style: "", frequency: "",
    requirements: "", notes: "", images: "", website: "",
  });
  const set = (k: keyof typeof f, v: string) => setF((x) => ({ ...x, [k]: v }));
  const [areas, setAreas] = useState<string[]>([]);
  const [extras, setExtras] = useState<string[]>([]);
  const [serviceIds, setServiceIds] = useState<number[]>(() => (params.get("dich-vu") ? [Number(params.get("dich-vu"))] : []));
  const [packageId, setPackageId] = useState<number | null>(() => (params.get("goi") ? Number(params.get("goi")) : null));
  const [touched, setTouched] = useState(false);
  const formRef = useRef<HTMLFormElement>(null);
  const toggle = (list: string[], v: string, fn: (x: string[]) => void) => fn(list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

  const images = f.images.split(/\s+/).map((s) => s.trim()).filter(Boolean);
  const errors = useMemo(() => ({
    name: f.name.trim() ? null : "Cho shop biết tên bạn nhé.",
    phone: PHONE_RE.test(f.phone.trim()) && f.phone.replace(/\D/g, "").length >= 9 ? null : "Số điện thoại chưa đúng.",
    email: !f.email.trim() || EMAIL_RE.test(f.email.trim()) ? null : "Email chưa đúng.",
    date: !f.date || f.date >= todayVN() ? null : "Ngày đã qua, bạn chọn từ hôm nay trở đi.",
    budget: f.budgetMin && f.budgetMax && +f.budgetMax < +f.budgetMin ? "Mức tối đa phải lớn hơn hoặc bằng mức tối thiểu." : null,
    images: images.length > 10 ? "Tối đa 10 link ảnh." : images.find((u) => !URL_RE.test(u)) ? "Mỗi link ảnh phải bắt đầu bằng http:// hoặc https://" : null,
  }), [f, images]);
  const show = (e: string | null) => (touched ? e : null);

  const submit = useMutation({
    mutationFn: () => {
      const s = (v: string) => v.trim() || null;
      const n = (v: string) => (v.trim() === "" ? null : Math.max(0, Math.round(+v)));
      // Câu hỏi không có trường riêng: ghi thành các dòng có nhãn ở đầu phần yêu cầu
      const lines = [
        areas.length ? `Khu vực trang trí: ${areas.join(", ")}` : "",
        profile.extras?.filter((x) => extras.includes(x.key)).map((x) => x.label).join("; ") ?? "",
        f.style ? `Phong cách: ${f.style}` : "",
        f.frequency ? `Tần suất: ${f.frequency}` : "",
        f.requirements.trim(),
      ].filter(Boolean);
      const body: InquiryCreate = {
        customer_name: f.name.trim(),
        customer_phone: f.phone.trim(),
        customer_email: s(f.email),
        business_name: profile.business ? s(f.business) : null,
        contact_preference: f.contact,
        category_id: cat?.id ?? null,
        event_type_label: cat?.name ?? null,
        event_date: f.date || null,
        event_time: f.time || null,
        venue_name: s(f.venue),
        venue_address: s(f.address),
        guest_count: profile.guests ? n(f.guests) : null,
        table_count: profile.tables ? n(f.tables) : null,
        zone_count: profile.zones ? n(f.zones) : null,
        preferred_flowers: s(f.flowers),
        preferred_colors: s(f.colors),
        requirements: lines.join("\n") || null,
        requested_service_ids: serviceIds.length ? serviceIds : null,
        package_id: packageId,
        budget_min: n(f.budgetMin),
        budget_max: n(f.budgetMax),
        notes: s(f.notes),
        reference_image_urls: images.length ? images : null,
        website: f.website || undefined,
      };
      return eventsApi.createInquiry(body);
    },
    onSuccess: () => window.scrollTo({ top: 0, behavior: "smooth" }),
  });

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (Object.values(errors).some(Boolean)) {
      window.setTimeout(() => formRef.current?.querySelector<HTMLElement>("[aria-invalid='true']")?.focus(), 0);
      return;
    }
    if (!submit.isPending) submit.mutate();
  };

  if (submit.data) return <Success r={submit.data} name={f.name.trim()} />;

  const visibleServices = services.data?.items ?? [];
  const visiblePackages = packages.data?.items ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-10">
      <header className="max-w-2xl space-y-3">
        <Link to="/dich-vu-su-kien" className="inline-flex min-h-11 items-center text-sm text-muted transition hover:text-ink">← Dịch vụ sự kiện</Link>
        <p className="eyebrow">Yêu cầu tư vấn</p>
        <h1 className="display text-4xl text-ink sm:text-5xl">Kể cho shop về sự kiện của bạn</h1>
        <p className="text-muted">Chỉ tên và số điện thoại là bắt buộc. Càng nhiều chi tiết, báo giá càng sát. Gửi yêu cầu chưa phải đặt lịch và chưa mất phí.</p>
      </header>

      <form ref={formRef} onSubmit={onSubmit} noValidate className="space-y-10">
        {/* Bẫy bot: ẩn với người thật */}
        <div className="absolute -left-[9999px] h-px w-px overflow-hidden" aria-hidden>
          <label>Website<input tabIndex={-1} autoComplete="off" value={f.website} onChange={(e) => set("website", e.target.value)} /></label>
        </div>

        <Section n={1} title="Loại sự kiện" sub="Câu hỏi bên dưới đổi theo loại bạn chọn">
          <div className="flex flex-wrap gap-2">
            {cats.data?.map((c) => (
              <Chip key={c.id} on={catSlug === c.slug} onClick={() => { setCatSlug(catSlug === c.slug ? "" : c.slug); setAreas([]); setExtras([]); }}>{c.name}</Chip>
            ))}
            {cats.error && <ErrorBox message={friendlyError(cats.error)} onRetry={() => cats.refetch()} />}
          </div>
        </Section>

        <Section n={2} title="Thời gian & địa điểm">
          <div className="grid gap-5 sm:grid-cols-2">
            <F label={profile.date} error={show(errors.date)}>
              <input type="date" min={todayVN()} value={f.date} onChange={(e) => set("date", e.target.value)} aria-invalid={!!show(errors.date)} className="field" />
            </F>
            <F label="Giờ bắt đầu"><input type="time" value={f.time} onChange={(e) => set("time", e.target.value)} className="field" /></F>
            {profile.business && <F label={profile.business}><input maxLength={200} value={f.business} onChange={(e) => set("business", e.target.value)} className="field" autoComplete="organization" /></F>}
            <F label={profile.venue}><input maxLength={200} value={f.venue} onChange={(e) => set("venue", e.target.value)} className="field" /></F>
            <F label="Địa chỉ" hint="Đường và quận là đủ để shop ước tính vận chuyển"><input maxLength={500} value={f.address} onChange={(e) => set("address", e.target.value)} className="field" /></F>
          </div>
          {(profile.guests || profile.tables || profile.zones) && (
            <div className="grid grid-cols-2 gap-5 sm:grid-cols-3">
              {profile.guests && <F label="Số khách dự kiến"><input type="number" inputMode="numeric" min={0} max={100000} value={f.guests} onChange={(e) => set("guests", e.target.value)} className="field tabular-nums" /></F>}
              {profile.tables && <F label="Số bàn tiệc"><input type="number" inputMode="numeric" min={0} max={10000} value={f.tables} onChange={(e) => set("tables", e.target.value)} className="field tabular-nums" /></F>}
              {profile.zones && <F label={profile.zones}><input type="number" inputMode="numeric" min={0} max={1000} value={f.zones} onChange={(e) => set("zones", e.target.value)} className="field tabular-nums" /></F>}
            </div>
          )}
          {profile.frequency && (
            <div>
              <p className="mb-2 text-sm font-medium text-stone-700">Bao lâu thay hoa một lần?</p>
              <div className="flex flex-wrap gap-2">{FREQ.map((x) => <Chip key={x} on={f.frequency === x} onClick={() => set("frequency", f.frequency === x ? "" : x)}>{x}</Chip>)}</div>
            </div>
          )}
        </Section>

        <Section n={3} title="Mong muốn về hoa">
          {profile.areas && (
            <div>
              <p className="mb-2 text-sm font-medium text-stone-700">Khu vực cần trang trí</p>
              <div className="flex flex-wrap gap-2">{profile.areas.map((a) => <Chip key={a} on={areas.includes(a)} onClick={() => toggle(areas, a, setAreas)}>{a}</Chip>)}</div>
            </div>
          )}
          {profile.extras && (
            <div className="flex flex-wrap gap-2">{profile.extras.map((x) => <Chip key={x.key} on={extras.includes(x.key)} onClick={() => toggle(extras, x.key, setExtras)}>{x.label}</Chip>)}</div>
          )}
          <div>
            <p className="mb-2 text-sm font-medium text-stone-700">Phong cách</p>
            <div className="flex flex-wrap gap-2">{STYLES.map((x) => <Chip key={x} on={f.style === x} onClick={() => set("style", f.style === x ? "" : x)}>{x}</Chip>)}</div>
          </div>
          <div className="grid gap-5 sm:grid-cols-2">
            <F label="Hoa yêu thích" hint="vd. hồng trắng, cẩm tú cầu, lan hồ điệp"><input maxLength={500} value={f.flowers} onChange={(e) => set("flowers", e.target.value)} className="field" /></F>
            <F label="Màu chủ đạo" hint="vd. trắng – xanh lá, pastel"><input maxLength={300} value={f.colors} onChange={(e) => set("colors", e.target.value)} className="field" /></F>
          </div>
          {visiblePackages.length > 0 && (
            <F label="Gói quan tâm">
              <select value={packageId ?? ""} onChange={(e) => setPackageId(e.target.value ? +e.target.value : null)} className="field">
                <option value="">Chưa chọn gói</option>
                {visiblePackages.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </F>
          )}
          {visibleServices.length > 0 && (
            <div>
              <p className="mb-2 text-sm font-medium text-stone-700">Dịch vụ quan tâm</p>
              <div className="flex flex-wrap gap-2">
                {visibleServices.map((s) => <Chip key={s.id} on={serviceIds.includes(s.id)} onClick={() => setServiceIds((xs) => (xs.includes(s.id) ? xs.filter((x) => x !== s.id) : [...xs, s.id]))}>{s.name}</Chip>)}
              </div>
            </div>
          )}
          <F label="Yêu cầu khác"><textarea rows={4} maxLength={4000} value={f.requirements} onChange={(e) => set("requirements", e.target.value)} className="field min-h-28 py-3" placeholder="Ý tưởng, chủ đề, những điều shop cần biết…" /></F>
          <F label="Link ảnh tham khảo" hint="Dán link Pinterest, Google Drive… mỗi link một dòng (tối đa 10)" error={show(errors.images)}>
            <textarea rows={2} value={f.images} onChange={(e) => set("images", e.target.value)} aria-invalid={!!show(errors.images)} className="field min-h-20 py-3" placeholder="https://" />
          </F>
        </Section>

        <Section n={4} title="Ngân sách" sub="Không bắt buộc, giúp shop đề xuất phương án phù hợp">
          <div className="grid grid-cols-2 gap-5">
            <F label="Từ (đ)" hint={f.budgetMin ? money(+f.budgetMin) : undefined}><input type="number" inputMode="numeric" min={0} step={1} value={f.budgetMin} onChange={(e) => set("budgetMin", e.target.value)} className="field tabular-nums" /></F>
            <F label="Đến (đ)" hint={f.budgetMax ? money(+f.budgetMax) : undefined} error={show(errors.budget)}><input type="number" inputMode="numeric" min={0} step={1} value={f.budgetMax} onChange={(e) => set("budgetMax", e.target.value)} aria-invalid={!!show(errors.budget)} className="field tabular-nums" /></F>
          </div>
        </Section>

        <Section n={5} title="Liên hệ">
          <div className="grid gap-5 sm:grid-cols-2">
            <F label="Họ tên" req error={show(errors.name)}><input maxLength={120} value={f.name} onChange={(e) => set("name", e.target.value)} aria-invalid={!!show(errors.name)} autoComplete="name" className="field" /></F>
            <F label="Số điện thoại" req error={show(errors.phone)}><input type="tel" inputMode="tel" maxLength={20} value={f.phone} onChange={(e) => set("phone", e.target.value)} aria-invalid={!!show(errors.phone)} autoComplete="tel" className="field tabular-nums" /></F>
            <F label="Email" error={show(errors.email)}><input type="email" maxLength={255} value={f.email} onChange={(e) => set("email", e.target.value)} aria-invalid={!!show(errors.email)} autoComplete="email" className="field" /></F>
            <div>
              <p className="mb-1.5 text-sm font-medium text-stone-700">Shop liên hệ bạn qua</p>
              <div className="flex flex-wrap gap-2">{(Object.keys(CONTACT_LABEL) as ContactPreference[]).map((k) => <Chip key={k} on={f.contact === k} onClick={() => set("contact", k)}>{CONTACT_LABEL[k]}</Chip>)}</div>
            </div>
          </div>
          <F label="Ghi chú thêm"><textarea rows={2} maxLength={5000} value={f.notes} onChange={(e) => set("notes", e.target.value)} className="field min-h-20 py-3" placeholder="vd. Gọi sau 18h" /></F>
        </Section>

        <div className="space-y-3 border-t border-line pt-8 lg:pl-[16.5rem]">
          {touched && Object.values(errors).some(Boolean) && <ErrorBox message="Còn vài ô chưa đúng, bạn xem các dòng màu đỏ phía trên nhé." />}
          {submit.error && <ErrorBox message={friendlyError(submit.error)} />}
          <Button type="submit" loading={submit.isPending} className="w-full sm:w-auto">Gửi yêu cầu <BtnArrow /></Button>
          <p className="text-xs text-muted">Shop chỉ dùng thông tin này để liên hệ tư vấn cho sự kiện của bạn.</p>
        </div>
      </form>
    </div>
  );
}

function Success({ r, name }: { r: InquiryCreated; name: string }) {
  const link = `${window.location.origin}/yeu-cau/${r.tracking_token}`;
  const [copied, setCopied] = useState(false);
  return (
    <div className="mx-auto max-w-xl animate-fade-up py-10 text-center">
      <span className="mx-auto flex size-16 items-center justify-center rounded-full bg-sage-100 text-sage-700"><CheckIcon className="size-7" /></span>
      <h1 className="display mt-6 text-4xl text-ink">Shop đã nhận yêu cầu</h1>
      <p className="mt-3 text-muted">Cảm ơn {name}. Shop sẽ liên hệ để tư vấn và gửi báo giá. Mã yêu cầu của bạn là <b className="font-medium tabular-nums text-ink">{r.code}</b>.</p>
      <div className="panel mt-8 p-5 text-left">
        <p className="text-sm font-medium text-ink">Link theo dõi yêu cầu</p>
        <p className="mt-1 text-sm text-muted">Lưu lại link này để xem trạng thái. Ai có link đều xem được, bạn đừng chia sẻ công khai.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link to={`/yeu-cau/${r.tracking_token}`} className={btnCls("primary")}>Xem trạng thái <BtnArrow /></Link>
          <button type="button" onClick={() => navigator.clipboard.writeText(link).then(() => setCopied(true)).catch(() => undefined)} className={btnCls("secondary")}>
            {copied ? "Đã chép link" : "Chép link"}
          </button>
        </div>
      </div>
      <Link to="/dich-vu-su-kien" className="mt-6 inline-flex min-h-11 items-center text-sm text-muted underline-offset-4 hover:text-ink hover:underline">← Về trang dịch vụ sự kiện</Link>
    </div>
  );
}
