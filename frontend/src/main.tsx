import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode, Suspense, lazy, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, Link, Route, Routes } from "react-router";
import { ApiError } from "./api/client";
import { LeafIcon } from "./components/icons";
import { Layout } from "./components/Layout";
import { BtnArrow, Empty, Loading, btnCls } from "./components/ui";
import "./index.css";
import { CartPage } from "./pages/CartPage";
import { HomePage } from "./pages/HomePage";
import { MyOrdersPage } from "./pages/MyOrdersPage";
import { PaymentResultPage } from "./pages/PaymentResultPage";
import { TemplatePage } from "./pages/TemplatePage";
import { TrackPage } from "./pages/TrackPage";

// Tải tách riêng: khu quản trị và trang đặt hàng (có Leaflet) chỉ tải khi cần
const AdminApp = lazy(() => import("./admin/AdminApp"));
const CheckoutPage = lazy(() =>
  import("./pages/CheckoutPage").then((m) => ({ default: m.CheckoutPage })),
);

// Trang dịch vụ sự kiện / B2B: tải riêng, không làm nặng trang mua bó hoa lẻ
const EventsLandingPage = lazy(() => import("./pages/events/EventsLandingPage").then((m) => ({ default: m.EventsLandingPage })));
const InquiryPage = lazy(() => import("./pages/events/InquiryPage").then((m) => ({ default: m.InquiryPage })));
const EventServicePage = lazy(() => import("./pages/events/EventDetailPages").then((m) => ({ default: m.EventServicePage })));
const EventPackagePage = lazy(() => import("./pages/events/EventDetailPages").then((m) => ({ default: m.EventPackagePage })));
const InquiryTrackPage = lazy(() => import("./pages/events/TokenPages").then((m) => ({ default: m.InquiryTrackPage })));
const QuotationPublicPage = lazy(() => import("./pages/events/TokenPages").then((m) => ({ default: m.QuotationPublicPage })));
const lazyEl = (el: ReactNode) => <Suspense fallback={<Loading />}>{el}</Suspense>;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      // Không thử lại lỗi 4xx (dữ liệu sai / không tìm thấy / bị giới hạn) — chỉ lỗi mạng & 5xx
      retry: (count, err) => !(err instanceof ApiError && err.status < 500) && count < 2,
      refetchOnWindowFocus: false,
    },
  },
});

function NotFound() {
  return (
    <Empty icon={<LeafIcon />} title="Không tìm thấy trang">
      <p>Đường dẫn này không tồn tại hoặc đã thay đổi.</p>
      <div className="mt-6 flex flex-wrap justify-center gap-3">
        <Link to="/mau-hoa" className={btnCls("primary")}>
          Xem các mẫu hoa <BtnArrow />
        </Link>
        <a href="/" className={btnCls("secondary")}>
          Về trang chủ
        </a>
      </div>
    </Empty>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          <Route
            path="admin/*"
            element={
              <Suspense fallback={<Loading />}>
                <AdminApp />
              </Suspense>
            }
          />
          <Route element={<Layout />}>
            {/* "/" là trang giới thiệu tĩnh (index.html); danh mục mẫu hoa nằm ở /mau-hoa */}
            <Route path="mau-hoa" element={<HomePage />} />
            <Route path="mau/:slug" element={<TemplatePage />} />
            <Route path="gio-hang" element={<CartPage />} />
            <Route
              path="dat-hang"
              element={
                <Suspense fallback={<Loading />}>
                  <CheckoutPage />
                </Suspense>
              }
            />
            <Route path="payment-result" element={<PaymentResultPage />} />
            <Route path="don/:token" element={<TrackPage />} />
            <Route path="don-cua-toi" element={<MyOrdersPage />} />
            <Route path="dich-vu-su-kien" element={lazyEl(<EventsLandingPage />)} />
            <Route path="dich-vu-su-kien/tu-van" element={lazyEl(<InquiryPage />)} />
            <Route path="dich-vu-su-kien/dich-vu/:slug" element={lazyEl(<EventServicePage />)} />
            <Route path="dich-vu-su-kien/goi/:slug" element={lazyEl(<EventPackagePage />)} />
            <Route path="yeu-cau/:token" element={lazyEl(<InquiryTrackPage />)} />
            <Route path="bao-gia/:token" element={lazyEl(<QuotationPublicPage />)} />
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
