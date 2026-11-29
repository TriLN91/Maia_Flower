import { Link, NavLink, Outlet, useLocation } from "react-router";
import { toast, useToast } from "../lib/toast";
import { useEffect, useState } from "react";
import { cartCount, useCart } from "../lib/cart";
import { BagIcon, CheckIcon, ReceiptIcon } from "./icons";
import { ServerWakeBanner } from "./ServerWakeBanner";

/** Logo giống trang chủ: dấu vòng tròn đỏ rượu vang + chữ "Maia". */
export function Logo({ light, sub }: { light?: boolean; sub?: string }) {
  return (
    // Trang chủ là trang tĩnh riêng (index.html), không thuộc React Router -> link thường
    <a href="/" className="group flex min-h-11 items-center gap-2" aria-label="Maia Flower, về trang chủ">
      <span className={`mark-ring size-[22px] ${light ? "text-cream" : "text-brand-700"}`} aria-hidden />
      <span className={`text-[22px] font-medium leading-none tracking-[-0.02em] ${light ? "text-cream" : "text-ink"}`}>
        Maia
      </span>
      {sub && (
        <span className={`ml-1 border-l pl-2.5 text-[13px] ${light ? "border-white/20 text-white/60" : "border-line text-muted"}`}>
          {sub}
        </span>
      )}
    </a>
  );
}

/** Link chữ có gạch chân vẽ ra khi rê chuột / khi đang ở trang đó. */
const underline =
  "relative py-2 text-[15px] transition-colors after:absolute after:inset-x-0 after:bottom-0.5 after:h-px after:origin-left after:bg-current after:transition-transform after:duration-300";
const navCls = ({ isActive }: { isActive: boolean }) =>
  `${underline} ${isActive ? "text-ink after:scale-x-100" : "text-stone-600 after:scale-x-0 hover:text-ink hover:after:scale-x-100"}`;

const LINKS = [
  { to: "/mau-hoa", label: "Mẫu hoa", router: true },
  { to: "/mau-hoa#uu-dai", label: "Ưu đãi", router: true },
  { to: "/dich-vu-su-kien", label: "Hoa sự kiện", router: true },
  { to: "/#cach-dat", label: "Cách đặt" },
  { to: "/#giao-hang", label: "Giao hàng" },
];

function Toaster() {
  const t = useToast();
  const { pathname } = useLocation();
  if (!t) return null;
  return (
    <div role="status" key={t.id} className="pb-safe fixed inset-x-0 bottom-24 z-[1002] flex justify-center px-4 lg:bottom-6">
      <div className="flex w-full max-w-sm animate-fade-up items-center gap-3 rounded-xl bg-ink py-2.5 pl-4 pr-2 text-sm text-cream shadow-[0_16px_40px_-12px_rgba(43,35,38,.45)]">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-sage-500 text-white">
          <CheckIcon className="size-4" />
        </span>
        <span className="min-w-0 flex-1 truncate">{t.text}</span>
        {pathname !== "/gio-hang" && (
          <Link
            to="/gio-hang"
            onClick={() => toast.hide()}
            className="shrink-0 rounded-md px-3 py-2 font-medium text-brand-200 transition hover:bg-white/10"
          >
            Xem giỏ
          </Link>
        )}
      </div>
    </div>
  );
}

export function Layout() {
  const count = cartCount(useCart());
  const { pathname, hash } = useLocation();
  const [scrolled, setScrolled] = useState(false);
  const [menu, setMenu] = useState(false);
  useEffect(() => {
    const on = () => setScrolled(window.scrollY > 8);
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  useEffect(() => {
    setMenu(false);
    if (hash) {
      document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: "smooth" });
    } else {
      window.scrollTo(0, 0);
    }
  }, [pathname, hash]);

  const iconLink =
    "relative flex min-h-11 items-center gap-2 rounded-md px-2.5 text-[15px] text-stone-700 transition hover:bg-paper hover:text-ink";

  return (
    <div className="flex min-h-dvh flex-col">
      <a
        href="#noi-dung"
        className="sr-only z-[2000] rounded-md bg-ink px-4 py-2 text-cream focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        Bỏ qua tới nội dung
      </a>
      <ServerWakeBanner />
      <header
        className={`sticky top-0 z-[1001] border-b bg-cream transition-[border-color,box-shadow] ${scrolled || menu ? "border-line shadow-[0_10px_30px_-24px_rgba(43,35,38,.5)]" : "border-transparent"}`}
      >
        <div className="mx-auto flex h-16 max-w-6xl items-center gap-8 px-4 sm:h-[72px] sm:px-6">
          <Logo />
          <nav className="hidden flex-1 items-center gap-7 md:flex" aria-label="Chính">
            {LINKS.map((l) =>
              l.router ? (
                l.to.includes("#") ? (
                  <Link key={l.to} to={l.to} className={navCls({ isActive: false })}>
                    {l.label}
                  </Link>
                ) : (
                  <NavLink key={l.to} to={l.to} className={navCls}>
                    {l.label}
                  </NavLink>
                )
              ) : (
                <a key={l.to} href={l.to} className={navCls({ isActive: false })}>
                  {l.label}
                </a>
              ),
            )}
          </nav>
          <div className="ml-auto flex items-center gap-1">
            <NavLink to="/don-cua-toi" className={iconLink} aria-label="Đơn của tôi">
              <ReceiptIcon />
              <span className="hidden lg:inline">Đơn của tôi</span>
            </NavLink>
            <NavLink to="/gio-hang" className={iconLink} aria-label={`Giỏ hàng, ${count} bó`}>
              <span className="relative">
                <BagIcon />
                {count > 0 && (
                  <span
                    key={count}
                    className="absolute -right-2.5 -top-2 min-w-[18px] animate-fade-up rounded-full bg-brand-700 px-1 text-center text-[10px] font-semibold leading-[18px] text-white ring-2 ring-cream"
                  >
                    {count}
                  </span>
                )}
              </span>
              <span className="ml-1 hidden lg:inline">Giỏ hàng</span>
            </NavLink>
            <button
              type="button"
              className="flex size-11 items-center justify-center rounded-md text-stone-700 transition hover:bg-paper md:hidden"
              aria-expanded={menu}
              aria-controls="menu-chinh"
              aria-label={menu ? "Đóng menu" : "Mở menu"}
              onClick={() => setMenu((v) => !v)}
            >
              <span className="relative block h-3 w-5" aria-hidden>
                <span className={`absolute inset-x-0 top-0 h-px bg-current transition ${menu ? "top-1.5 rotate-45" : ""}`} />
                <span className={`absolute inset-x-0 bottom-0 h-px bg-current transition ${menu ? "bottom-1.5 -rotate-45" : ""}`} />
              </span>
            </button>
          </div>
        </div>
        {menu && (
          <nav id="menu-chinh" className="border-t border-line px-4 pb-4 md:hidden" aria-label="Chính">
            {LINKS.map((l) =>
              l.router ? (
                <Link key={l.to} to={l.to} className="flex min-h-12 items-center border-b border-line text-lg text-ink">
                  {l.label}
                </Link>
              ) : (
                <a key={l.to} href={l.to} className="flex min-h-12 items-center border-b border-line text-lg text-ink">
                  {l.label}
                </a>
              ),
            )}
          </nav>
        )}
      </header>

      <main id="noi-dung" className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 sm:py-12">
        <Outlet />
      </main>

      <Toaster />

      <footer className="mt-20 bg-ink text-stone-300">
        <div className="mx-auto max-w-6xl px-4 pt-14 sm:px-6">
          <div className="grid gap-10 pb-12 sm:grid-cols-2 lg:grid-cols-[1.4fr_1fr_1fr_1fr]">
            <div className="space-y-4">
              <Logo light />
              <p className="max-w-xs text-sm leading-relaxed text-stone-400">
                Hoa bó giao tận nơi ở TP.HCM. Thợ Maia bó từ hoa trong kho ngay khi bạn đặt và giao theo
                khung giờ bạn chọn.
              </p>
            </div>
            <div className="space-y-3 text-sm">
              <h2 className="font-medium text-cream">Mua hoa</h2>
              <Link to="/mau-hoa" className="block transition hover:text-cream">
                Tất cả mẫu hoa
              </Link>
              <Link to="/mau-hoa#uu-dai" className="block transition hover:text-cream">
                Ưu đãi hoa tươi hôm nay
              </Link>
              <Link to="/don-cua-toi" className="block transition hover:text-cream">
                Theo dõi đơn hàng
              </Link>
              <Link to="/dich-vu-su-kien" className="block transition hover:text-cream">
                Hoa cưới & sự kiện
              </Link>
            </div>
            <div className="space-y-3 text-sm">
              <h2 className="font-medium text-cream">Giao hàng</h2>
              <p>Giao theo khung giờ, 7 ngày trong tuần</p>
              <p>Phí ship tính theo quãng đường thực tế</p>
              <p>Giữ hoa 15 phút trong lúc bạn thanh toán</p>
            </div>
            <div className="space-y-3 text-sm">
              <h2 className="font-medium text-cream">Về dự án</h2>
              <p className="text-stone-400">Bản demo: thanh toán chạy qua cổng giả lập, không trừ tiền thật.</p>
              <a
                href="https://github.com/TriLN91/Maia_Flower"
                target="_blank"
                rel="noreferrer"
                className="block transition hover:text-cream"
              >
                Mã nguồn trên GitHub ↗
              </a>
              <Link to="/admin" className="block transition hover:text-cream">
                Trang quản trị (demo)
              </Link>
            </div>
          </div>
          <div className="flex flex-wrap justify-between gap-2 border-t border-white/10 py-6 text-xs text-stone-400">
            <span>© {new Date().getFullYear()} Maia Flower</span>
            <span>Không cần tạo tài khoản để đặt hoa</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
