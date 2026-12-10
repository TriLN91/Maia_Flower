import { useEffect, useState, type ComponentType, type FormEvent, type ReactNode, type SVGProps } from "react";
import { Navigate, NavLink, Outlet, Route, Routes, useLocation } from "react-router";
import {
  BoxIcon,
  BriefcaseIcon,
  CalendarIcon,
  ChartIcon,
  DocIcon,
  InboxIcon,
  LayersIcon,
  CogIcon,
  GiftIcon,
  GridIcon,
  ImageIcon,
  LeafIcon,
  ReceiptIcon,
  SparkleIcon,
  TagIcon,
  TrendIcon,
  TruckIcon,
  UsersIcon,
} from "../components/icons";
import { Logo } from "../components/Layout";
import { ServerWakeBanner } from "../components/ServerWakeBanner";
import { BtnArrow, Button, ErrorBox } from "../components/ui";
import { friendlyError } from "../lib/errors";
import { useTitle } from "../lib/title";
import { login, logout, useSession } from "./api";
import { DashboardPage } from "./pages/DashboardPage";
import { DeliveryPage } from "./pages/DeliveryPage";
import { FlowerTypesPage } from "./pages/FlowerTypesPage";
import { ForecastPage } from "./pages/ForecastPage";
import { InventoryPage } from "./pages/InventoryPage";
import { MediaPage } from "./pages/MediaPage";
import { OrderDetailPage, OrdersPage } from "./pages/OrdersPage";
import { PricingPage } from "./pages/PricingPage";
import { SettingsPage } from "./pages/SettingsPage";
import { StaffPage } from "./pages/StaffPage";
import { SuppliersPage } from "./pages/SuppliersPage";
import { TemplateEditorPage, TemplatesPage } from "./pages/TemplatesPage";
import { EventInquiriesPage, EventInquiryDetailPage } from "./pages/events/InquiriesPage";
import { EventsOverviewPage } from "./pages/events/OverviewPage";
import { EventPackageEditorPage, EventPackagesPage } from "./pages/events/PackagesPage";
import { EventProjectDetailPage, EventProjectsPage } from "./pages/events/ProjectsPage";
import { EventQuotationDetailPage, EventQuotationsPage } from "./pages/events/QuotationsPage";
import { EventSchedulePage } from "./pages/events/SchedulePage";
import { EventServicesPage } from "./pages/events/ServicesPage";

type Icon = ComponentType<SVGProps<SVGSVGElement>>;
interface NavItem {
  to: string;
  label: string;
  icon: Icon;
  end?: boolean;
  ownerOnly?: boolean;
}

/** Menu chia nhóm theo công việc; nhóm "Quản lý" chỉ chủ shop thấy. */
const GROUPS: { title?: string; items: NavItem[] }[] = [
  { items: [{ to: "/admin", label: "Tổng quan", icon: ChartIcon, end: true }] },
  {
    title: "Bán hàng",
    items: [
      { to: "/admin/don-hang", label: "Đơn hàng", icon: ReceiptIcon },
      { to: "/admin/mau-bo", label: "Mẫu bó hoa", icon: GiftIcon },
      { to: "/admin/gia", label: "Giá & giảm giá", icon: TagIcon },
      { to: "/admin/anh", label: "Thư viện ảnh", icon: ImageIcon },
    ],
  },
  {
    title: "Kho",
    items: [
      { to: "/admin/kho", label: "Tồn kho & lô", icon: LeafIcon },
      { to: "/admin/loai-hoa", label: "Loại hoa", icon: SparkleIcon },
      { to: "/admin/nha-cung-cap", label: "Nhà cung cấp", icon: BoxIcon },
      { to: "/admin/du-bao", label: "Dự báo", icon: TrendIcon },
    ],
  },
  {
    // Thợ không xem yêu cầu / báo giá (dữ liệu khách, ngân sách, giá) — khớp phân quyền backend
    title: "Sự kiện",
    items: [
      { to: "/admin/su-kien", label: "Tổng quan sự kiện", icon: SparkleIcon, end: true },
      { to: "/admin/su-kien/yeu-cau", label: "Yêu cầu tư vấn", icon: InboxIcon, ownerOnly: true },
      { to: "/admin/su-kien/bao-gia", label: "Báo giá", icon: DocIcon, ownerOnly: true },
      { to: "/admin/su-kien/du-an", label: "Dự án", icon: BriefcaseIcon },
      { to: "/admin/su-kien/lich", label: "Lịch sự kiện", icon: CalendarIcon },
      { to: "/admin/su-kien/dich-vu", label: "Dịch vụ", icon: LayersIcon },
      { to: "/admin/su-kien/goi", label: "Gói dịch vụ", icon: GiftIcon },
    ],
  },
  {
    title: "Quản lý",
    items: [
      { to: "/admin/nhan-vien", label: "Nhân viên", icon: UsersIcon, ownerOnly: true },
      { to: "/admin/giao-hang", label: "Giao hàng", icon: TruckIcon, ownerOnly: true },
      { to: "/admin/cai-dat", label: "Cài đặt", icon: CogIcon, ownerOnly: true },
    ],
  },
];

/** 4 mục hay dùng nhất nằm ở thanh dưới trên điện thoại; còn lại trong "Thêm". */
const MOBILE_TABS = ["/admin", "/admin/don-hang", "/admin/kho", "/admin/mau-bo"];

function LoginPage() {
  useTitle("Đăng nhập quản trị");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await login(email, password);
    } catch (err) {
      setError(
        err instanceof Error && "status" in err && err.status === 401
          ? "Email hoặc mật khẩu không đúng."
          : friendlyError(err),
      );
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex min-h-dvh flex-col bg-cream">
      <ServerWakeBanner />
      <div className="grid flex-1 lg:grid-cols-[1fr_1.1fr]">
        <div className="flex flex-col justify-between gap-10 p-6 sm:p-10">
          <Logo sub="Quản trị" />
          <form onSubmit={submit} className="mx-auto w-full max-w-sm space-y-5">
            <div className="space-y-2">
              <h1 className="display text-4xl text-ink">Đăng nhập</h1>
              <p className="text-muted">Dành cho chủ shop và thợ bó của Maia.</p>
            </div>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-stone-700">Email</span>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" className="field" />
            </label>
            <label className="block space-y-1.5">
              <span className="text-sm font-medium text-stone-700">Mật khẩu</span>
              <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" className="field" />
            </label>
            {error && <ErrorBox message={error} />}
            <Button type="submit" className="w-full" loading={busy}>
              Đăng nhập <BtnArrow />
            </Button>
          </form>
          <a href="/" className="text-sm text-muted underline-offset-4 transition hover:text-ink hover:underline">
            ← Về trang chủ Maia
          </a>
        </div>
        {/* Ảnh bàn bó hoa (ảnh thay thế, cùng bộ ảnh của trang chủ; nguồn ở /credits.html) */}
        <div className="relative hidden overflow-hidden lg:block">
          <img
            src="/assets/img/photo-f138226682-960.webp"
            srcSet="/assets/img/photo-f138226682-960.webp 960w, /assets/img/photo-f138226682.webp 1280w"
            sizes="55vw"
            alt="Cành hoa xếp trên bàn bó hoa"
            className="absolute inset-0 size-full object-cover"
          />
        </div>
      </div>
    </div>
  );
}

const sideLink = ({ isActive }: { isActive: boolean }) =>
  `relative flex min-h-11 items-center gap-3 rounded-md px-3 text-[15px] transition ${isActive ? "bg-paper font-medium text-ink before:absolute before:inset-y-2.5 before:left-0 before:w-0.5 before:rounded-full before:bg-brand-700" : "text-stone-600 hover:bg-paper/60 hover:text-ink"}`;

function NavGroups({ groups, onNavigate }: { groups: typeof GROUPS; onNavigate?: () => void }) {
  return (
    <div className="space-y-5">
      {groups.map((g, i) => (
        <div key={g.title ?? i}>
          {g.title && <p className="mb-1 px-3 text-[11px] font-medium uppercase tracking-[0.08em] text-stone-500">{g.title}</p>}
          <ul className="space-y-0.5">
            {g.items.map((n) => (
              <li key={n.to}>
                <NavLink to={n.to} end={n.end} className={sideLink} onClick={onNavigate}>
                  <n.icon className="size-[18px]" />
                  {n.label}
                </NavLink>
              </li>
            ))}
          </ul>
        </div>
      ))}
    </div>
  );
}

function AdminLayout() {
  useTitle("Quản trị");
  const session = useSession()!;
  const location = useLocation();
  const [moreOpen, setMoreOpen] = useState(false);
  const groups = GROUPS.map((g) => ({ ...g, items: g.items.filter((n) => !n.ownerOnly || session.role === "owner") })).filter(
    (g) => g.items.length > 0,
  );
  const all = groups.flatMap((g) => g.items);
  const tabs = MOBILE_TABS.map((to) => all.find((n) => n.to === to)!).filter(Boolean);
  // Mục đang mở không nằm ở 4 tab -> tô sáng nút "Thêm"
  const inMore = !tabs.some((t) => (t.end ? location.pathname === t.to : location.pathname.startsWith(t.to)));
  useEffect(() => setMoreOpen(false), [location.pathname]);

  return (
    <div className="min-h-dvh bg-cream pb-20 text-ink md:pb-0 md:pl-60">
      <a href="#noi-dung" className="sr-only z-[2000] rounded-md bg-ink px-4 py-2 text-cream focus:not-sr-only focus:fixed focus:left-4 focus:top-4">
        Bỏ qua tới nội dung
      </a>
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-line bg-cream px-4 py-6 md:flex">
        <div className="mb-8 px-2">
          <Logo sub="Quản trị" />
        </div>
        <nav className="-mx-1 flex-1 overflow-y-auto px-1" aria-label="Quản trị">
          <NavGroups groups={groups} />
        </nav>
        <div className="mt-4 space-y-3 border-t border-line px-2 pt-5 text-sm">
          <div>
            <p className="font-medium text-ink">{session.fullName}</p>
            <p className="text-muted">{session.role === "owner" ? "Chủ shop" : "Thợ bó"}</p>
          </div>
          <div className="flex items-center gap-4">
            <button onClick={logout} className="min-h-11 font-medium text-brand-700 underline-offset-4 hover:underline">
              Đăng xuất
            </button>
            <a href="/mau-hoa" className="inline-flex min-h-11 items-center text-muted underline-offset-4 hover:text-ink hover:underline">
              Xem cửa hàng
            </a>
          </div>
        </div>
      </aside>
      <header className="sticky top-0 z-[1001] flex h-14 items-center justify-between border-b border-line bg-cream px-4 md:hidden">
        <Logo sub="Quản trị" />
        <button onClick={logout} className="min-h-11 text-sm font-medium text-brand-700">
          Đăng xuất
        </button>
      </header>
      <main id="noi-dung" className="mx-auto max-w-6xl px-4 py-6 md:px-8 md:py-10">
        <Outlet />
      </main>

      {/* Điện thoại: bảng menu đầy đủ trượt lên từ thanh dưới */}
      {moreOpen && (
        <div className="fixed inset-0 z-[1002] md:hidden" role="dialog" aria-modal="true" aria-label="Menu quản trị">
          <button type="button" className="absolute inset-0 bg-ink/40" aria-label="Đóng menu" onClick={() => setMoreOpen(false)} />
          <nav className="absolute inset-x-0 bottom-0 max-h-[80dvh] overflow-y-auto rounded-t-2xl bg-cream px-4 pb-24 pt-5" aria-label="Quản trị">
            <NavGroups groups={groups} onNavigate={() => setMoreOpen(false)} />
          </nav>
        </div>
      )}
      <nav className="pb-safe fixed inset-x-0 bottom-0 z-[1003] flex border-t border-line bg-cream md:hidden" aria-label="Quản trị nhanh">
        {tabs.map((n) => (
          <NavLink
            key={n.to}
            to={n.to}
            end={n.end}
            className={({ isActive }) =>
              `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] transition ${isActive && !moreOpen ? "font-medium text-brand-700" : "text-stone-500"}`
            }
          >
            <n.icon className="size-5" />
            {n.label === "Mẫu bó hoa" ? "Mẫu bó" : n.label === "Tồn kho & lô" ? "Kho" : n.label}
          </NavLink>
        ))}
        <button
          type="button"
          onClick={() => setMoreOpen((v) => !v)}
          aria-expanded={moreOpen}
          className={`flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 text-[11px] transition ${moreOpen || inMore ? "font-medium text-brand-700" : "text-stone-500"}`}
        >
          <GridIcon className="size-5" />
          Thêm
        </button>
      </nav>
    </div>
  );
}

function RequireOwner({ children }: { children: ReactNode }) {
  return useSession()?.role === "owner" ? children : <Navigate to="/admin" replace />;
}

export default function AdminApp() {
  const session = useSession();
  const location = useLocation();
  if (!session) return location.pathname === "/admin" ? <LoginPage /> : <Navigate to="/admin" replace />;
  return (
    <Routes>
      <Route element={<AdminLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="don-hang" element={<OrdersPage />} />
        <Route path="don-hang/:id" element={<OrderDetailPage />} />
        <Route path="mau-bo" element={<TemplatesPage />} />
        <Route path="mau-bo/moi" element={<RequireOwner><TemplateEditorPage /></RequireOwner>} />
        <Route path="mau-bo/:id" element={<TemplateEditorPage />} />
        <Route path="gia" element={<PricingPage />} />
        <Route path="anh" element={<MediaPage />} />
        <Route path="kho" element={<InventoryPage />} />
        <Route path="loai-hoa" element={<FlowerTypesPage />} />
        <Route path="nha-cung-cap" element={<SuppliersPage />} />
        <Route path="du-bao" element={<ForecastPage />} />
        <Route path="su-kien" element={<EventsOverviewPage />} />
        <Route path="su-kien/yeu-cau" element={<RequireOwner><EventInquiriesPage /></RequireOwner>} />
        <Route path="su-kien/yeu-cau/:id" element={<RequireOwner><EventInquiryDetailPage /></RequireOwner>} />
        <Route path="su-kien/bao-gia" element={<RequireOwner><EventQuotationsPage /></RequireOwner>} />
        <Route path="su-kien/bao-gia/:id" element={<RequireOwner><EventQuotationDetailPage /></RequireOwner>} />
        <Route path="su-kien/du-an" element={<EventProjectsPage />} />
        <Route path="su-kien/du-an/:id" element={<EventProjectDetailPage />} />
        <Route path="su-kien/lich" element={<EventSchedulePage />} />
        <Route path="su-kien/dich-vu" element={<EventServicesPage />} />
        <Route path="su-kien/goi" element={<EventPackagesPage />} />
        <Route path="su-kien/goi/:id" element={<EventPackageEditorPage />} />
        <Route path="nhan-vien" element={<RequireOwner><StaffPage /></RequireOwner>} />
        <Route path="giao-hang" element={<RequireOwner><DeliveryPage /></RequireOwner>} />
        <Route path="cai-dat" element={<RequireOwner><SettingsPage /></RequireOwner>} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>
    </Routes>
  );
}
