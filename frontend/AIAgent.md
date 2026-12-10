# AIAgent.md — Frontend (React SPA + landing tĩnh)

> Tổng quan dự án: [../AIAgent.md](../AIAgent.md). Backend: [../backend/AIAgent.md](../backend/AIAgent.md). Đường dẫn trong file này tính từ `frontend/`.

## 1. Tech stack FE

| Hạng mục | Công nghệ | Nơi |
|---|---|---|
| Framework | React 19 (StrictMode) | `src/main.tsx` |
| Ngôn ngữ | TypeScript 7, `strict`, `noUnusedLocals/Parameters` | `tsconfig.json` |
| Build | Vite 8 (multi-page: `index.html` + `app.html`), `@vitejs/plugin-react` | `vite.config.ts` |
| Routing | React Router 8 (`BrowserRouter`, import từ `"react-router"`) | `src/main.tsx`, `src/admin/AdminApp.tsx` |
| Server state | TanStack Query 5 | `QueryClient` trong `src/main.tsx` |
| Client state | Store tự viết bằng `useSyncExternalStore` (không Redux/Zustand/Context) | `lib/cart.ts`, `lib/toast.ts`, `admin/api.ts` (session) |
| Styling | Tailwind CSS 4 (`@theme` trong CSS, plugin `@tailwindcss/vite`) | `src/index.css` |
| Bản đồ | Leaflet + react-leaflet (OpenStreetMap) | `components/AddressMap.tsx` |
| UI lib | **Không dùng** (không shadcn/MUI); component tự viết | `components/ui.tsx`, `admin/ui.tsx` |
| Font | Work Sans (Google Fonts, nạp qua `<link>` trong HTML) | `app.html`, `index.html` |
| Test / lint | **Không có** (không ESLint, Prettier, test runner); chỉ `tsc -b` | `package.json` |

## 2. Cấu trúc thư mục FE

| Đường dẫn | Vai trò |
|---|---|
| `index.html` | **Landing tĩnh** ở `/` (HTML thuần + CSS/JS trong `public/assets/`, nạp bằng `vite-ignore`) |
| `app.html` | Entry của **React SPA** (`<div id="root">` + `src/main.tsx`) |
| `public/` | `favicon.svg`, `share.jpg`, `credits.html` (ghi công ảnh), `assets/` (CSS/JS của landing, `img/` ảnh WebP nhiều cỡ `-500/-960`, `img/events/`) |
| `src/main.tsx` | Gốc ứng dụng: Query client, router, lazy chunk, trang 404 |
| `src/api/` | Lớp gọi API **công khai**: `base.ts` (URL), `client.ts` (`request`, `post`, `ApiError`, object `api`), `events.ts` (kiểu + `eventsApi` cho khách), `types.ts` |
| `src/lib/` | Tiện ích: `cart.ts`, `orders.ts` (đơn đã lưu), `format.ts` (tiền/giờ/`STATUS`), `errors.ts` (`friendlyError`), `delivery.ts`, `title.ts` (`useTitle`), `toast.ts`, `image.ts` (nén ảnh trước khi tải) |
| `src/components/` | Component dùng chung cho khách: `Layout.tsx` (header/footer/toaster/`Logo`), `ui.tsx`, `icons.tsx`, `BouquetArt.tsx`, `AddressMap.tsx`, `OrderItems.tsx`, `QuotationDocument.tsx`, `ServerWakeBanner.tsx` |
| `src/pages/` | Trang cho khách; `pages/events/` là mảng dịch vụ sự kiện |
| `src/admin/` | **Khu quản trị** (tải lazy): `AdminApp.tsx` (layout + route + đăng nhập), `api.ts` (session + `call/send` + `admin` + kiểu admin), `eventsApi.ts` (`ev` + nhãn trạng thái sự kiện), `ui.tsx`, `media.tsx`, `pages/`, `pages/events/` |
| `src/index.css` | Theme Tailwind + utility tự định nghĩa |

## 3. Routing

SPA phục vụ mọi đường dẫn **trừ `/`** (landing tĩnh). Định nghĩa tập trung trong [src/main.tsx](src/main.tsx):

| Path | Trang | Ghi chú |
|---|---|---|
| `/mau-hoa` | `HomePage` | Danh mục mẫu, "Tươi nhất hôm nay", lọc/sắp xếp |
| `/mau/:slug` | `TemplatePage` | Chi tiết mẫu, thành phần, ưu đãi |
| `/gio-hang` | `CartPage` | |
| `/dat-hang` | `CheckoutPage` (lazy — có Leaflet) | Bản đồ, khung giờ, tạo đơn |
| `/payment-result` | `PaymentResultPage` | Cổng thanh toán redirect về (chỉ hiển thị) |
| `/don/:token` | `TrackPage` | Theo dõi đơn, poll 10s tới trạng thái cuối |
| `/don-cua-toi` | `MyOrdersPage` | Đơn lưu trong `localStorage` |
| `/dich-vu-su-kien` | `EventsLandingPage` (lazy) | Giới thiệu + catalog + Lookbook |
| `/dich-vu-su-kien/tu-van` | `InquiryPage` | Form yêu cầu tư vấn |
| `/dich-vu-su-kien/dich-vu/:slug`, `/goi/:slug` | `EventServicePage`, `EventPackagePage` | `EventDetailPages.tsx` |
| `/yeu-cau/:token`, `/bao-gia/:token` | `InquiryTrackPage`, `QuotationPublicPage` | `TokenPages.tsx` — khách xem/chấp nhận báo giá |
| `/admin/*` | `AdminApp` (lazy) | Route con khai báo trong `AdminApp.tsx` |
| `*` | `NotFound` | |

Khu admin ([src/admin/AdminApp.tsx](src/admin/AdminApp.tsx)): chưa đăng nhập thì `/admin` hiện `LoginPage`, đường dẫn khác redirect về `/admin`. Route admin: `don-hang[/:id]`, `mau-bo[/moi|/:id]`, `gia`, `anh`, `kho`, `loai-hoa`, `nha-cung-cap`, `du-bao`, `su-kien` (+ `yeu-cau[/:id]`, `bao-gia[/:id]`, `du-an[/:id]`, `lich`, `dich-vu`, `goi[/:id]`), `nhan-vien`, `giao-hang`, `cai-dat`. Menu chia nhóm (`GROUPS`); mục `ownerOnly` bị ẩn với thợ và bọc `RequireOwner` — **chỉ là UX, quyền thật do BE kiểm**. Mobile: 4 tab dưới (`MOBILE_TABS`), còn lại trong "Thêm".

Landing tĩnh dùng link thường (`<a href>`); trong SPA, link về `/` cũng phải là `<a>` (không phải `<Link>`) — xem `Logo` ở `Layout.tsx` và `NotFound` ở `main.tsx`.

## 4. Quản lý state

| Loại | Cách làm | Ví dụ |
|---|---|---|
| Dữ liệu từ server | `useQuery` / `useMutation` (TanStack Query) | mọi trang |
| Giỏ hàng | store ngoài + `useSyncExternalStore`, lưu `localStorage` key `maia.cart.v1`, đồng bộ giữa tab qua sự kiện `storage`; **chỉ lưu `template_id` + số lượng** (giá do server tính), tối đa `MAX_PER_LINE=20` | `lib/cart.ts` |
| Đơn đã đặt | `localStorage` (tối đa 30) lưu `code` + `token` | `lib/orders.ts` |
| Toast | store tối giản, tự ẩn sau 2,8s | `lib/toast.ts` |
| Phiên admin | store ngoài, JWT trong **`sessionStorage`** key `maia.admin.session` (đóng tab là đăng xuất) | `admin/api.ts` (`useSession`, `login`, `logout`) |
| State UI cục bộ | `useState` | form, dialog, filter |

Cấu hình Query mặc định: `staleTime 30s`, `refetchOnWindowFocus: false`, **không retry lỗi 4xx** (chỉ lỗi mạng/5xx, tối đa 2 lần).

## 5. Gọi API

- URL: `apiUrl(path) = {VITE_API_BASE_URL}/api/v1{path}` ([src/api/base.ts](src/api/base.ts)). Dev để trống → cùng origin, Vite proxy `/api` & `/mock-gateway` sang `API_PROXY_TARGET` (mặc định `http://localhost:8000`).
- **Hai client riêng, cố ý tách:**
  - Công khai: `request/post` + object `api` ([src/api/client.ts](src/api/client.ts)), `eventsApi` ([src/api/events.ts](src/api/events.ts)). Chỉ gửi `Content-Type` khi có body để GET là "simple request" (tránh preflight khi khác origin).
  - Admin: `call/send` + object `admin` ([src/admin/api.ts](src/admin/api.ts)), `ev` ([src/admin/eventsApi.ts](src/admin/eventsApi.ts)). Tự gắn `Authorization: Bearer`; token hết hạn hoặc nhận **401 → tự đăng xuất**; `FormData` (tải ảnh) để trình duyệt tự đặt boundary.
- Lỗi: ném `ApiError(status, code, message, extra)` (khớp `{detail, code, extra}` của BE). Hiển thị bằng `friendlyError(err)` ([src/lib/errors.ts](src/lib/errors.ts)) — **switch theo `code`**, trả câu tiếng Việt; lỗi không phải `ApiError` ⇒ "Không kết nối được tới cửa hàng".
- Đặt hàng gửi header `Idempotency-Key`. Đăng nhập admin gửi form-urlencoded (`username`=email).
- Loading/error trong UI: `Loading`, `ErrorBox` (có nút thử lại), `Empty`, `CardSkeleton` ([components/ui.tsx](src/components/ui.tsx)).
- API "ngủ" trên Render free: `ServerWakeBanner` ping `/health` (báo chậm sau 2,5s, bỏ cuộc sau 120s).
- Polling: `TrackPage` 10s (dừng khi đơn ở trạng thái cuối), `PaymentResultPage`, admin Dashboard/Orders 30s, `CheckoutPage` làm mới báo giá ship mỗi 10 phút (token sống 15 phút).

## 6. Kiến trúc component

- **Hai bộ UI tách biệt:** `components/ui.tsx` (khách: `Button`, `btnCls`, `PageHeader`, `Price`, `TemplateCard`, `Stepper`, `BottomBar`, `Section`, `Card`, `SumRow`…) và `admin/ui.tsx` (quản trị: `Card`, `Stat`, `PageTitle`, `Dialog`, `ConfirmDialog`, `Field`, `Toolbar`, `FilterSelect`, `DataTable<T>` + `Column<T>`, `usePaged`, `Pager`, `ActiveBadge`, `Notice`…). Tên `Card` trùng ở hai file — import đúng bên.
- `components/Layout.tsx`: khung khách (`<Outlet/>`), `Logo` dùng chung cho admin.
- `components/BouquetArt.tsx` (~470 dòng): minh họa bó hoa bằng SVG/code (không dùng ảnh).
- `components/icons.tsx`: bộ icon SVG tự viết (`LeafIcon`, `BagIcon`…).
- Admin sự kiện dùng chung `pages/events/shared.tsx` (`Badge`, `Crumbs`); `QuotationDocument.tsx` render báo giá cho cả khách lẫn admin.
- Thư viện ảnh: `admin/media.tsx` (`useUploader`, `DropZone`, `MediaPickerDialog`, `ImagePicker`, `ImagesField`, `useDeleteMedia`) + `lib/image.ts` (`compressImage`: cạnh dài tối đa 1600px, xuất WebP, giữ ảnh gốc nếu nhỏ hơn).
- Lazy chunk: `AdminApp`, `CheckoutPage` (Leaflet), toàn bộ trang `events/*` — thêm trang nặng mới thì cũng `lazy()` + `Suspense fallback={<Loading/>}`.
- Hook/util đáng biết: `useTitle`, `useCart`, `useSession`, `usePaged`, `useEarliestSlot`, `money()`, `dateTime()`, `vnDate()`.

## 7. Styling

- **Tailwind 4 theo CSS**: toàn bộ token ở khối `@theme` trong [src/index.css](src/index.css) — không có `tailwind.config.js`.
- Bảng màu thương hiệu: `cream` (nền), `paper`, `ink` (chữ), `muted`, `line`; `brand-50…900` (đỏ rượu vang, màu hành động); `sage-*` (xanh xô thơm, màu phụ); **thang `stone-*` được ghi đè** thành xám ấm ngả mực — đừng giả định `stone` là xám mặc định của Tailwind.
- Bo góc "soft" (6/8/10/12/16/20px), nút 8px, **không** kính mờ/gradient. Họ chữ duy nhất Work Sans, tiêu đề nét 400 khít chữ.
- Utility tự định nghĩa (`@utility`): `display` (tiêu đề), `eyebrow`, `panel`, `field` (ô nhập; admin dùng `inputCls = "field min-h-11"`), `mark-ring` (logo). Animation `animate-fade-up`; tôn trọng `prefers-reduced-motion`; `pb-safe` cho safe-area iOS.
- Mobile-first: thanh dưới (`BottomBar`), tap target `min-h-11`. Màu trạng thái tập trung ở object `STATUS` (`lib/format.ts`) và `INQUIRY_STATUS`/`QUOTATION_STATUS`/`PROJECT_STATUS` (`admin/eventsApi.ts`).
- Landing tĩnh dùng stylesheet riêng trong `public/assets/` (`system.css`, `ui/`, `motion/`, `layout/`, `backgrounds/`, `icons/`) và cùng bảng màu (khai báo lại bằng biến `--p-*` trong `index.html`) — đổi màu thương hiệu phải sửa **cả hai** chỗ.

## 8. Các trang / tính năng chính

**Khách**
- Duyệt mẫu hoa, "Tươi nhất hôm nay" (mẫu đang giảm vì cần bán gấp), thành phần bó, ưu đãi + lý do.
- Giỏ nhiều bó, thanh tiến độ miễn phí ship; checkout không cần tài khoản: ghim địa chỉ (Leaflet; gợi ý địa chỉ chỉ khi BE có Goong), phí ship theo quãng đường, chọn ngày/khung giờ, đồng hồ giữ hoa 15 phút, thanh toán qua cổng giả lập; trang kết quả + theo dõi đơn bằng link bí mật.
- Hoa sự kiện / B2B: landing, catalog dịch vụ & gói (có Lookbook ảnh: `pages/events/Lookbook.tsx`, `photos.ts`), form yêu cầu tư vấn, theo dõi yêu cầu, xem/chấp nhận/từ chối báo giá.

**Quản trị** (`/admin`)
- Tổng quan theo khung giờ · Đơn hàng + chuyển trạng thái (`TRANSITIONS` trong `admin/api.ts`) · Mẫu bó (editor công thức) · Giá & giảm giá (urgency, nhật ký) · Thư viện ảnh · Kho & lô (nhập/hỏng/điều chỉnh/audit) · Loại hoa · Nhà cung cấp · Dự báo (+ ngày lễ `HolidaysCard`, backtest) · Nhân viên · Giao hàng (khung giờ/sức chứa) · Cài đặt.
- Sự kiện: tổng quan, yêu cầu tư vấn (owner), báo giá (owner; phiên bản, dòng, gửi/sửa/chấp nhận/chuyển dự án), dự án (trạng thái `PROJECT_NEXT`, cọc/thanh toán, phân công, giữ/nhả hoa), lịch, dịch vụ, gói (editor).
- Đăng nhập: demo `owner@maiaflower.vn` (chủ shop), `tho@maiaflower.vn` (thợ); mật khẩu = `DEMO_ACCOUNT_PASSWORD` trong `.env`.

## 9. Quy ước code FE
- **Tên:** component/page `PascalCase.tsx` (`CartPage.tsx`); util/store `camelCase.ts`; kiểu/interface `PascalCase`; hằng ánh xạ `UPPER_SNAKE` (`STATUS`, `GROUPS`, `MOBILE_TABS`). Path URL tiếng Việt không dấu, kebab-case (`/dich-vu-su-kien`, `don-hang`).
- **Export có tên** (named export), page import trực tiếp; lazy bọc `.then((m) => ({ default: m.X }))` cho export có tên (trừ `AdminApp` là default).
- File page có thể chứa nhiều component liên quan (`OrdersPage.tsx` có cả `OrderDetailPage`; `TokenPages.tsx` có hai trang).
- Kiểu dữ liệu API khai báo tay (không sinh từ OpenAPI): khách ở `api/types.ts` & `api/events.ts`, admin ở `admin/api.ts` & `admin/eventsApi.ts`. **Sửa schema BE ⇒ sửa tay các file này.**
- Query key dạng mảng có tiền tố miền (vd. `["admin-orders", …]`); sau mutation gọi `invalidateQueries` đúng key.
- Chuỗi hiển thị tiếng Việt viết thẳng trong JSX; mã lỗi map ở `errors.ts`; nhãn enum ở các object `Record<…, {label,tone}>`.
- Comment tiếng Việt giải thích lý do; không có Prettier nên giữ phong cách file đang sửa (nháy kép, dấu chấm phẩy, 2 space).
- A11y: `aria-label` cho logo/nút icon, `min-h-11` cho tap target, `:focus-visible` toàn cục.

## 10. Chạy & build

```powershell
npm --prefix frontend install
npm --prefix frontend run dev        # http://localhost:5173, proxy /api → http://localhost:8000
npm --prefix frontend run typecheck  # tsc -b
npm --prefix frontend run build      # tsc -b && vite build → frontend/dist
npm --prefix frontend run preview
```

- Chạy trong Docker: `docker compose --profile web up -d` (service `web`, `API_PROXY_TARGET=http://api:8000`).
- Dev server khai báo ở [../.claude/launch.json](../.claude/launch.json) (tên `web`, cổng 5173).
- CI: `npm ci` rồi `npm run build` với `VITE_API_BASE_URL=https://maia-flower.onrender.com`.
- Deploy: Render Static Site (`rootDir: frontend`, publish `dist`), rewrite `/*` → `/app.html`, `/assets/*` cache 1 năm `immutable` ([../render.yaml](../render.yaml)).

**Biến môi trường FE:** `VITE_API_BASE_URL` (lúc build; trống = dùng proxy cùng origin, khai báo kiểu ở `src/vite-env.d.ts`); `API_PROXY_TARGET` (chỉ cho dev server trong `vite.config.ts`).

## 11. Gotcha / nợ kỹ thuật FE
1. **Hai điểm vào HTML:** `/` là `index.html` (không thuộc React Router). Dev/preview dùng plugin `spaFallback` để đưa đường dẫn không phải file (và `Accept: text/html`) sang `app.html`, bỏ qua `/@…`, `/src/`, `/node_modules/`, `/api/`, `/mock-gateway`. Thêm route SPA mới **không** cần sửa gì, nhưng thêm trang tĩnh mới thì phải đăng ký thêm entry trong `build.rollupOptions.input`.
2. Hai client API gần giống nhau (`api/client.ts` và `admin/api.ts`) lặp logic parse lỗi — sửa hành vi lỗi thì sửa cả hai.
3. JWT admin **không có refresh**; hết hạn (60 phút theo mặc định BE) là bị đăng xuất. `expiresAt` trừ 30s dự phòng.
4. Kiểu API viết tay, dễ lệch BE; không có test FE nên lỗi lệch kiểu chỉ lộ khi chạy.
5. Một số file lớn: `admin/eventsApi.ts` (~550 dòng), `ProjectsPage.tsx` (~580), `QuotationsPage.tsx` (~575), `BouquetArt.tsx` (~470).
6. Quản trị sự kiện: thợ chỉ thấy dự án ở bản "ops" (ẩn tiền) — dùng type guard `isFullProject()` trước khi đọc `total_amount`… (`admin/eventsApi.ts`).
7. Ảnh tải lên có URL tuyệt đối từ BE (`{PUBLIC_BASE_URL}/api/v1/media/{id}`); ảnh tĩnh của landing/lookbook nằm ở `public/assets/img/` (xem `credits.html` cho ghi công).
8. Thay đổi chưa commit lúc viết: thư viện ảnh (`admin/media.tsx`, `MediaPage.tsx`, `lib/image.ts`) và Lookbook sự kiện.
