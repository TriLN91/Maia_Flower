import { useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { Link } from "react-router";
import type { Template } from "../api/types";
import { cart } from "../lib/cart";
import { money } from "../lib/format";
import { toast } from "../lib/toast";
import { BouquetArt, flowerDot } from "./BouquetArt";
import { ArrowRightIcon, CheckIcon, PlusIcon } from "./icons";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const VARIANT: Record<Variant, string> = {
  primary: "bg-brand-700 text-white hover:bg-brand-800 disabled:bg-brand-300",
  secondary:
    "border border-stone-300 bg-white text-ink hover:border-stone-400 hover:bg-stone-50 disabled:opacity-50",
  ghost: "text-brand-700 hover:bg-brand-50 disabled:opacity-50",
  danger: "border border-red-200 bg-white text-red-700 hover:bg-red-50 disabled:opacity-50",
};

/** Lớp chung của nút (8px, cao 48px, nhấn lún nhẹ) — dùng cả cho <Link> trông như nút. */
export const btnCls = (variant: Variant = "primary", extra = "") =>
  `group/btn inline-flex min-h-12 items-center justify-center gap-2 rounded-md px-5 font-medium transition duration-150 active:translate-y-px active:scale-[.985] disabled:pointer-events-none ${VARIANT[variant]} ${extra}`;

/** Mũi tên sau chữ trên nút chính, trượt 3px khi rê chuột (giống nút trên trang chủ). */
export function BtnArrow() {
  return <ArrowRightIcon className="size-4 transition-transform duration-200 group-hover/btn:translate-x-[3px]" />;
}

export function Button({
  variant = "primary",
  className = "",
  loading,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
  loading?: boolean;
}) {
  return (
    <button className={btnCls(variant, className)} disabled={loading || props.disabled} {...props}>
      {loading && <Spinner small />}
      {children}
    </button>
  );
}

export function Spinner({ small }: { small?: boolean }) {
  return (
    <span
      role="status"
      aria-label="Đang tải"
      className={`inline-block animate-spin rounded-full border-2 border-current border-t-transparent ${small ? "size-4" : "size-7 text-brand-600"}`}
    />
  );
}

export function Loading({ text = "Đang tải…" }: { text?: string }) {
  return (
    <div className="flex flex-col items-center gap-3 py-16 text-sm text-muted">
      <Spinner />
      <p>{text}</p>
    </div>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div
      role="alert"
      className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
    >
      <p>{message}</p>
      {onRetry && (
        <button className="font-medium underline underline-offset-4" onClick={onRetry}>
          Thử lại
        </button>
      )}
    </div>
  );
}

export function Empty({ icon, title, children }: { icon: ReactNode; title: string; children?: ReactNode }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-20 text-center">
      <span className="flex size-16 items-center justify-center rounded-2xl bg-paper text-brand-700 [&_svg]:size-7">
        {icon}
      </span>
      <h1 className="display text-3xl text-ink">{title}</h1>
      <div className="text-muted">{children}</div>
    </div>
  );
}

/** Tiêu đề trang của khu mua hàng: nhãn nhỏ, tiêu đề lớn nét mảnh, một dòng phụ. */
export function PageHeader({
  eyebrow,
  title,
  children,
  action,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  children?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4 pb-2">
      <div className="space-y-2">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="display text-4xl text-ink sm:text-5xl">{title}</h1>
        {children && <div className="max-w-xl text-muted">{children}</div>}
      </div>
      {action}
    </header>
  );
}

export function Price({
  price,
  finalPrice,
  pct,
  size = "md",
}: {
  price: number;
  finalPrice?: number | null;
  pct?: number;
  size?: "md" | "lg";
}) {
  const big = size === "lg" ? "text-3xl tracking-tight" : "text-base";
  if (pct && finalPrice != null && finalPrice < price) {
    return (
      <span className="flex flex-wrap items-baseline gap-x-2">
        <span className={`font-medium tabular-nums text-brand-700 ${big}`}>{money(finalPrice)}</span>
        <span className="text-sm tabular-nums text-stone-400 line-through">{money(price)}</span>
      </span>
    );
  }
  return <span className={`font-medium tabular-nums text-ink ${big}`}>{money(price)}</span>;
}

export function DiscountBadge({ pct, className = "" }: { pct: number; className?: string }) {
  return (
    <span className={`rounded-md bg-brand-700 px-2 py-1 text-xs font-semibold tabular-nums text-white ${className}`}>
      −{pct}%
    </span>
  );
}

/** Chấm màu + tên hoa chính — tóm tắt thành phần cho thẻ sản phẩm. */
export function Composition({ template, className = "" }: { template: Template; className?: string }) {
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      <span className="flex -space-x-1">
        {template.items.slice(0, 4).map((i) => (
          <span
            key={i.flower_type.id}
            className="size-3 rounded-full ring-2 ring-cream"
            style={{ background: flowerDot(i.flower_type.name, i.flower_type.color) }}
          />
        ))}
      </span>
      <span className="line-clamp-1 text-[13px] text-muted">
        {template.items
          .filter((i) => !i.flower_type.name.toLowerCase().startsWith("lá"))
          .map((i) => i.flower_type.name)
          .join(" · ")}
      </span>
    </div>
  );
}

const STRETCHED_LINK = "after:absolute after:inset-0 after:content-['']";

/** Thẻ sản phẩm kiểu tạp chí: hình trong khung bo 20px, chữ nằm thẳng trên nền trang (không hộp
 * trắng). Rê chuột: thẻ nhấc 2px, hình phóng 1.03 trong khung. Nút "+" thêm nhanh vào giỏ. */
export function TemplateCard({ template }: { template: Template }) {
  const [added, setAdded] = useState(false);
  return (
    <div className="group relative flex flex-col gap-3 transition duration-300 hover:-translate-y-0.5">
      <div className="relative overflow-hidden rounded-3xl bg-paper">
        <div className="transition duration-500 ease-out group-hover:scale-[1.03]">
          <BouquetArt template={template} />
        </div>
        {template.discount_pct > 0 && (
          <DiscountBadge pct={template.discount_pct} className="absolute left-3 top-3" />
        )}
        {/* Thêm nhanh vào giỏ: nằm trong góc khung hình để tên bó có đủ chỗ cả trên điện thoại */}
        <button
          type="button"
          onClick={() => {
            cart.add(template.id, 1);
            toast.show(`Đã thêm 1 bó ${template.name} vào giỏ`);
            setAdded(true);
            window.setTimeout(() => setAdded(false), 1600);
          }}
          className={`absolute bottom-3 right-3 z-10 flex size-11 items-center justify-center rounded-full shadow-[0_6px_16px_-8px_rgba(43,35,38,.5)] transition active:scale-95 ${added ? "bg-sage-700 text-white" : "bg-white text-ink hover:bg-brand-700 hover:text-white"}`}
          aria-label={added ? `Đã thêm ${template.name} vào giỏ` : `Thêm 1 bó ${template.name} vào giỏ`}
        >
          {added ? <CheckIcon className="size-4" /> : <PlusIcon className="size-4" />}
        </button>
      </div>
      <div className="min-w-0 space-y-1 px-0.5">
        <h3 className="text-[1.0625rem] font-medium leading-snug tracking-tight text-ink">
          {/* Cả thẻ bấm được (link phủ toàn thẻ), riêng nút "+" là thêm nhanh vào giỏ */}
          <Link to={`/mau/${template.slug}`} className={STRETCHED_LINK}>
            {template.name}
          </Link>
        </h3>
        <Composition template={template} />
        <Price price={template.price} finalPrice={template.final_price} pct={template.discount_pct} />
      </div>
    </div>
  );
}

export function CardSkeleton() {
  return (
    <div className="space-y-3" aria-hidden>
      <div className="aspect-[4/5] animate-pulse rounded-3xl bg-paper" />
      <div className="h-4 w-3/4 animate-pulse rounded bg-stone-100" />
      <div className="h-3 w-1/2 animate-pulse rounded bg-stone-100" />
      <div className="h-4 w-1/3 animate-pulse rounded bg-stone-100" />
    </div>
  );
}

export function Stepper({
  value,
  onChange,
  min = 1,
  max = 20,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  min?: number;
  max?: number;
  label: string;
}) {
  const btn =
    "flex size-11 items-center justify-center rounded-md text-xl text-stone-600 transition hover:bg-stone-50 hover:text-ink active:scale-95 disabled:opacity-30";
  return (
    <div className="inline-flex items-center rounded-md border border-stone-300 bg-white" role="group" aria-label={label}>
      <button type="button" className={btn} onClick={() => onChange(value - 1)} disabled={value <= min} aria-label="Giảm">
        −
      </button>
      <span className="w-8 text-center font-medium tabular-nums" aria-live="polite">
        {value}
      </span>
      <button type="button" className={btn} onClick={() => onChange(value + 1)} disabled={value >= max} aria-label="Tăng">
        +
      </button>
    </div>
  );
}

/** Thanh hành động dính đáy màn hình (ngón cái bấm dễ trên điện thoại). */
export function BottomBar({ children, desktopHidden }: { children: ReactNode; desktopHidden?: boolean }) {
  return (
    <>
      {/* Chừa chỗ để thanh cố định không che nội dung cuối trang */}
      <div className={`h-20 ${desktopHidden ? "lg:hidden" : ""}`} aria-hidden />
      <div
        className={`pb-safe fixed inset-x-0 bottom-0 z-[1000] border-t border-line bg-cream px-4 pt-3 ${desktopHidden ? "lg:hidden" : ""}`}
      >
        <div className="mx-auto flex max-w-2xl items-center gap-3">{children}</div>
      </div>
    </>
  );
}

export function Section({
  title,
  eyebrow,
  subtitle,
  children,
  action,
  id,
}: {
  title: string;
  eyebrow?: string;
  subtitle?: ReactNode;
  children: ReactNode;
  action?: ReactNode;
  id?: string;
}) {
  return (
    <section className="scroll-mt-24 space-y-6" id={id}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          {eyebrow && <p className="eyebrow">{eyebrow}</p>}
          <h2 className="display text-3xl text-ink sm:text-4xl">{title}</h2>
          {subtitle && <p className="max-w-xl text-muted">{subtitle}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`panel p-5 ${className}`}>{children}</section>;
}

/** Hàng "nhãn ……… giá trị" trong bảng tóm tắt tiền. */
export function SumRow({
  label,
  children,
  strong,
  tone,
}: {
  label: ReactNode;
  children: ReactNode;
  strong?: boolean;
  tone?: "brand";
}) {
  return (
    <div
      className={`flex items-baseline justify-between gap-4 ${strong ? "border-t border-line pt-3 text-base font-medium text-ink" : ""} ${tone === "brand" ? "text-brand-700" : ""}`}
    >
      <dt className={strong || tone ? "" : "text-muted"}>{label}</dt>
      <dd className={`tabular-nums ${strong ? "text-lg" : ""}`}>{children}</dd>
    </div>
  );
}
