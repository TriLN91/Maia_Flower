import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { api } from "../api/client";
import type { Template } from "../api/types";
import { flowerDot } from "../components/BouquetArt";
import { LeafIcon, SearchIcon } from "../components/icons";
import { CardSkeleton, Empty, ErrorBox, PageHeader, Section, TemplateCard } from "../components/ui";
import { earliestLabel, useEarliestSlot } from "../lib/delivery";
import { friendlyError } from "../lib/errors";
import { useTitle } from "../lib/title";
import { money } from "../lib/format";

const SORTS = [
  { value: "name", label: "Tên A–Z" },
  { value: "price_asc", label: "Giá thấp → cao" },
  { value: "price_desc", label: "Giá cao → thấp" },
];

const PRICE_RANGES = [
  { id: "all", label: "Mọi mức giá", test: () => true },
  { id: "lt300", label: "Dưới 300k", test: (p: number) => p < 300_000 },
  { id: "300-500", label: "300k – 500k", test: (p: number) => p >= 300_000 && p <= 500_000 },
  { id: "gt500", label: "Trên 500k", test: (p: number) => p > 500_000 },
];

const mainColor = (t: Template) => t.items[0]?.flower_type.color ?? "";
const mainFlower = (t: Template) => t.items[0]?.flower_type;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** So khớp không phân biệt hoa thường và dấu: "tulip" khớp "Tulip Hà Lan", "cuc" khớp "Cúc tana". */
const norm = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d");

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`flex min-h-10 shrink-0 items-center gap-2 rounded-full border px-4 text-sm transition active:scale-[.97] ${active ? "border-ink bg-ink text-cream" : "border-stone-300 bg-white text-stone-700 hover:border-stone-400 hover:text-ink"}`}
    >
      {children}
    </button>
  );
}

/** Ba thông tin giao hàng lấy từ dữ liệu thật của shop (khung giờ còn chỗ, phí ship, thời gian giữ hoa). */
function DeliveryFacts() {
  const earliest = useEarliestSlot();
  const shop = useQuery({ queryKey: ["shop-info"], queryFn: api.shopInfo, staleTime: 300_000 });
  const facts = [
    {
      label: "Giao sớm nhất",
      value: earliest.data ? earliestLabel(earliest.data) : earliest.isPending ? "Đang xem khung giờ…" : "Chọn ngày ở bước đặt hàng",
    },
    {
      label: "Phí giao hàng",
      value: shop.data?.free_ship_min_subtotal
        ? `Miễn phí cho đơn từ ${money(shop.data.free_ship_min_subtotal)}`
        : "Tính theo quãng đường thực tế",
    },
    {
      label: "Khi thanh toán",
      value: `Shop giữ hoa và khung giờ ${shop.data?.hold_minutes ?? 15} phút`,
    },
  ];
  return (
    <dl className="grid border-y border-line sm:grid-cols-3" aria-live="polite">
      {facts.map((f, i) => (
        <div key={f.label} className={`space-y-1 py-4 sm:px-6 ${i > 0 ? "border-t border-line sm:border-l sm:border-t-0" : "sm:pl-0"}`}>
          <dt className="text-[13px] text-muted">{f.label}</dt>
          <dd className="font-medium text-ink">{f.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function HomePage() {
  useTitle("Mẫu hoa");
  const [sort, setSort] = useState("name");
  const [color, setColor] = useState<string>("all");
  const [range, setRange] = useState("all");
  const [search, setSearch] = useState("");
  const fresh = useQuery({ queryKey: ["fresh-today"], queryFn: api.freshToday });
  const all = useQuery({ queryKey: ["templates", sort], queryFn: () => api.templates(sort) });

  const items = useMemo(() => all.data?.items ?? [], [all.data]);
  const loaded = !!all.data && !!fresh.data;
  useEffect(() => {
    // Vào bằng link "/mau-hoa#uu-dai": cuộn tới mục đó khi dữ liệu đã hiện
    if (loaded && window.location.hash) {
      document.getElementById(window.location.hash.slice(1))?.scrollIntoView();
    }
  }, [loaded]);
  const colors = useMemo(() => {
    const m = new Map<string, Template>();
    for (const t of items) if (!m.has(mainColor(t))) m.set(mainColor(t), t);
    return [...m.entries()];
  }, [items]);
  const test = PRICE_RANGES.find((r) => r.id === range)!.test;
  const needle = norm(search.trim());
  const matches = (t: Template) =>
    !needle || norm(t.name).includes(needle) || t.items.some((i) => norm(i.flower_type.name).includes(needle));
  const shown = items.filter((t) => (color === "all" || mainColor(t) === color) && test(t.final_price ?? t.price) && matches(t));
  const minPrice = items.length ? Math.min(...items.map((t) => t.final_price ?? t.price)) : null;
  const filtered = color !== "all" || range !== "all" || needle !== "";
  const reset = () => {
    setColor("all");
    setRange("all");
    setSearch("");
  };

  return (
    <div className="space-y-16 sm:space-y-24">
      <div className="space-y-8">
        <PageHeader eyebrow="Hoa bó giao tận nơi · TP.HCM" title="Mẫu hoa bó">
          {items.length > 0 && minPrice != null ? (
            <p>
              {items.length} mẫu cố định, từ {money(minPrice)}. Mỗi mẫu là một công thức: bạn biết chính xác
              mình nhận được những cành hoa nào.
            </p>
          ) : (
            <p>Mỗi mẫu là một công thức cố định: bạn biết chính xác mình nhận được những cành hoa nào.</p>
          )}
        </PageHeader>
        <DeliveryFacts />
      </div>

      {fresh.data && fresh.data.length > 0 && (
        <section id="uu-dai" className="scroll-mt-24 rounded-3xl bg-paper px-5 py-8 sm:px-8 sm:py-10">
          <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div className="space-y-2">
              <p className="eyebrow">Ưu đãi hoa tươi · {fresh.data.length} mẫu đang giảm</p>
              <h2 className="display text-3xl text-ink sm:text-4xl">Giá tự giảm khi hoa cần bán sớm</h2>
              <p className="max-w-xl text-muted">
                Khi một loại hoa trong kho cần bán trong 1–2 ngày, các mẫu dùng hoa đó tự giảm giá. Hoa vẫn tươi,
                ưu đãi cập nhật mỗi giờ.
              </p>
            </div>
          </div>
          <div className="no-scrollbar -mx-5 flex snap-x gap-4 overflow-x-auto px-5 pb-1 sm:-mx-8 sm:gap-6 sm:px-8 lg:mx-0 lg:grid lg:grid-cols-4 lg:overflow-visible lg:px-0">
            {fresh.data.map((t) => (
              <div key={t.id} className="w-[62%] shrink-0 snap-start sm:w-[38%] lg:w-auto">
                <TemplateCard template={t} />
              </div>
            ))}
          </div>
        </section>
      )}

      <Section
        id="cua-hang"
        eyebrow="Bộ sưu tập"
        title="Tất cả mẫu hoa"
        action={
          <label className="flex items-center gap-2 text-sm text-muted">
            Sắp xếp
            <select value={sort} onChange={(e) => setSort(e.target.value)} className="field min-h-10 w-auto pr-8 text-sm">
              {SORTS.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        }
      >
        <div className="space-y-3">
          <div className="relative max-w-md">
            <label htmlFor="tim-mau" className="sr-only">
              Tìm mẫu hoa
            </label>
            <SearchIcon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-stone-400" />
            <input
              id="tim-mau"
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm theo tên mẫu hoặc loại hoa, vd. tulip"
              className="field pl-10"
            />
          </div>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Lọc theo tông màu">
            <Chip active={color === "all"} onClick={() => setColor("all")}>
              Mọi tông màu
            </Chip>
            {colors.map(([c, t]) => {
              const f = mainFlower(t)!;
              return (
                <Chip key={c} active={color === c} onClick={() => setColor(c)}>
                  <span className="size-3 rounded-full ring-1 ring-black/10" style={{ background: flowerDot(f.name, f.color) }} />
                  {cap(c)}
                </Chip>
              );
            })}
          </div>
          <div className="no-scrollbar -mx-4 flex gap-2 overflow-x-auto px-4 sm:mx-0 sm:flex-wrap sm:px-0" role="group" aria-label="Lọc theo giá">
            {PRICE_RANGES.map((r) => (
              <Chip key={r.id} active={range === r.id} onClick={() => setRange(r.id)}>
                {r.label}
              </Chip>
            ))}
          </div>
          {all.data && items.length > 0 && (
            <p className="text-sm text-muted" aria-live="polite">
              {filtered ? `${shown.length} trên ${items.length} mẫu khớp bộ lọc` : `${items.length} mẫu`}
              {filtered && shown.length > 0 && (
                <>
                  {" · "}
                  <button
                    className="text-brand-700 underline underline-offset-4"
                    onClick={reset}
                  >
                    Bỏ lọc
                  </button>
                </>
              )}
            </p>
          )}
        </div>

        {all.error && <ErrorBox message={friendlyError(all.error)} onRetry={() => all.refetch()} />}
        {all.data && items.length === 0 && (
          <Empty icon={<LeafIcon />} title="Shop chưa có mẫu nào">
            Quay lại sau nhé.
          </Empty>
        )}
        {all.data && items.length > 0 && shown.length === 0 && (
          <div className="rounded-3xl border border-dashed border-stone-300 p-10 text-center text-muted">
            {needle ? `Không có mẫu nào khớp “${search.trim()}”.` : "Không có mẫu nào khớp bộ lọc."}{" "}
            <button
              className="font-medium text-brand-700 underline underline-offset-4"
              onClick={reset}
            >
              Bỏ lọc
            </button>
          </div>
        )}
        <div className="grid grid-cols-2 gap-x-4 gap-y-10 sm:gap-x-6 md:grid-cols-3 lg:grid-cols-4">
          {all.isPending && Array.from({ length: 8 }, (_, i) => <CardSkeleton key={i} />)}
          {shown.map((t) => (
            <TemplateCard key={t.id} template={t} />
          ))}
        </div>
      </Section>
    </div>
  );
}
