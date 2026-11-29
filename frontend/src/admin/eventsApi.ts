/**
 * API quản trị mảng sự kiện (`/admin/events/*`) — dùng chung `call`/`send` của admin/api.ts
 * (cùng phiên đăng nhập, cùng xử lý 401). Kiểu khớp `backend/app/schemas/events.py`.
 */
import type { Page } from "../api/types";
import type {
  CategoryBrief,
  ContactPreference,
  EventCategory,
  EventPackage,
  EventService,
  InquiryFields,
  InquiryStatus,
  LineKind,
  PackageType,
  PaymentKind,
  PaymentMethod,
  PaymentState,
  PricingModel,
  ProjectStatus,
  QuotationStatus,
  StockStatus,
  VersionCommon,
} from "../api/events";
import { call, send } from "./api";

// ---------------------------------------------------------------- Catalog
export interface ServiceAdmin extends EventService {
  is_active: boolean;
  display_order: number;
  notes: string | null;
  created_at: string;
  updated_at: string;
}
export interface ServiceInput {
  category_id?: number;
  name?: string;
  slug?: string | null;
  description?: string | null;
  scope?: string | null;
  image_urls?: string[];
  event_type_slugs?: string[];
  pricing_model?: PricingModel;
  starting_price?: number | null;
  unit_label?: string | null;
  prep_days?: number | null;
  is_available?: boolean;
  is_active?: boolean;
  display_order?: number;
  notes?: string | null;
}
export interface PackageAdmin extends EventPackage {
  is_active: boolean;
  display_order: number;
  created_at: string;
  updated_at: string;
}
export interface PackageItemInput {
  service_id: number | null;
  template_id: number | null;
  description: string;
  area: string | null;
  quantity: number;
  unit_label: string | null;
  is_optional: boolean;
}
export interface PackageInput {
  category_id?: number;
  name?: string;
  slug?: string | null;
  package_type?: PackageType;
  description?: string | null;
  recurrence?: "weekly" | "monthly" | null;
  price_from?: number | null;
  price_to?: number | null;
  pricing_notes?: string | null;
  min_order_amount?: number | null;
  duration_hours?: number | null;
  decoration_areas?: string[];
  image_urls?: string[];
  is_customizable?: boolean;
  is_active?: boolean;
  display_order?: number;
  items?: PackageItemInput[];
}
export interface CategoryInput {
  name?: string;
  slug?: string | null;
  description?: string;
  display_order?: number;
  is_active?: boolean;
}

// ---------------------------------------------------------------- Yêu cầu
export interface InquirySummary {
  id: number;
  code: string;
  status: InquiryStatus;
  source: string;
  customer_name: string;
  customer_phone: string;
  business_name: string | null;
  category: CategoryBrief | null;
  event_type_label: string | null;
  event_date: string | null;
  guest_count: number | null;
  budget_max: number | null;
  assigned_to_id: number | null;
  created_at: string;
}
export interface InquiryAdmin extends InquirySummary {
  customer_email: string | null;
  contact_preference: ContactPreference;
  event_time: string | null;
  venue_name: string | null;
  venue_address: string | null;
  venue_lat: number | null;
  venue_lng: number | null;
  table_count: number | null;
  zone_count: number | null;
  preferred_flowers: string | null;
  preferred_colors: string | null;
  requirements: string | null;
  requested_service_ids: number[];
  package_id: number | null;
  budget_min: number | null;
  notes: string | null;
  reference_image_urls: string[];
  updated_at: string;
}
export interface InquiryAdminCreate extends InquiryFields {
  customer_name: string;
  customer_phone: string;
  source: "phone" | "zalo" | "email" | "walk_in" | "admin";
}
export interface Activity {
  id: number;
  kind: string;
  from_status: string | null;
  to_status: string | null;
  note: string | null;
  data: Record<string, unknown> | null;
  actor_id: number | null;
  created_at: string;
}

// ---------------------------------------------------------------- Báo giá
export interface LineFlower {
  flower_type_id: number;
  stems_per_unit: number;
}
export interface Line {
  id: number;
  position: number;
  kind: LineKind;
  description: string;
  area: string | null;
  service_id: number | null;
  template_id: number | null;
  quantity: number;
  unit_label: string | null;
  unit_price: number;
  line_total: number;
  note: string | null;
  flowers: LineFlower[];
}
export interface LineInput {
  kind: LineKind;
  description: string;
  area: string | null;
  service_id: number | null;
  template_id: number | null;
  quantity: number;
  unit_label: string | null;
  unit_price: number;
  note: string | null;
  flowers: LineFlower[] | null;
}
export interface Version extends VersionCommon {
  id: number;
  customer_phone: string;
  customer_email: string | null;
  category_id: number | null;
  internal_notes: string | null;
  public_token: string | null;
  viewed_at: string | null;
  decision_note: string | null;
  created_at: string;
  lines: Line[];
}
export interface Quotation {
  id: number;
  number: string;
  inquiry_id: number | null;
  status: QuotationStatus;
  current_version: number;
  project_id: number | null;
  created_at: string;
  versions: Version[];
}
export interface QuotationSummary {
  id: number;
  number: string;
  inquiry_id: number | null;
  status: QuotationStatus;
  current_version: number;
  customer_name: string;
  event_title: string | null;
  event_starts_at: string | null;
  total: number;
  valid_until: string | null;
  created_at: string;
}
export interface VersionHeader {
  customer_name?: string | null;
  customer_phone?: string | null;
  customer_email?: string | null;
  business_name?: string | null;
  event_title?: string | null;
  category_id?: number | null;
  event_starts_at?: string | null;
  event_ends_at?: string | null;
  venue_name?: string | null;
  venue_address?: string | null;
  discount_amount?: number | null;
  tax_pct?: number | null;
  deposit_pct?: number | null;
  payment_terms?: string | null;
  valid_until?: string | null;
  conditions?: string | null;
  customer_notes?: string | null;
  internal_notes?: string | null;
}
export interface QuotationCreate extends VersionHeader {
  inquiry_id?: number | null;
  package_id?: number | null;
  lines?: LineInput[];
}

// ---------------------------------------------------------------- Dự án
export interface Assignment {
  id: number;
  project_id: number;
  staff_id: number;
  role: string;
  starts_at: string;
  ends_at: string;
  note: string | null;
}
export interface Payment {
  id: number;
  kind: PaymentKind;
  amount: number;
  method: string;
  reference: string | null;
  received_at: string;
  note: string | null;
  recorded_by_id: number | null;
  created_at: string;
}
export interface ProjectOps {
  id: number;
  code: string;
  status: ProjectStatus;
  stock_status: StockStatus;
  title: string;
  category_id: number | null;
  event_starts_at: string;
  event_ends_at: string | null;
  venue_name: string | null;
  venue_address: string | null;
  contact_person: string | null;
  contact_phone: string | null;
  requirements: string | null;
  delivery_starts_at: string | null;
  delivery_ends_at: string | null;
  setup_starts_at: string | null;
  setup_ends_at: string | null;
  teardown_required: boolean;
  teardown_starts_at: string | null;
  teardown_ends_at: string | null;
  transport_notes: string | null;
  assignments: Assignment[];
}
/** Bản đầy đủ cho chủ shop; thợ chỉ nhận `ProjectOps` (không tiền, không ghi chú nội bộ). */
export interface ProjectAdmin extends ProjectOps {
  quotation_id: number;
  quotation_version_id: number;
  inquiry_id: number | null;
  customer_name: string;
  customer_phone: string;
  customer_email: string | null;
  business_name: string | null;
  total_amount: number;
  deposit_required: number;
  amount_paid: number;
  balance_due: number;
  payment_state: PaymentState;
  internal_notes: string | null;
  customer_notes: string | null;
  cancelled_reason: string | null;
  payments: Payment[];
  created_at: string;
  updated_at: string;
}
export const isFullProject = (p: ProjectOps | ProjectAdmin): p is ProjectAdmin => "total_amount" in p;
export interface ProjectSummary {
  id: number;
  code: string;
  status: ProjectStatus;
  stock_status: StockStatus;
  title: string;
  customer_name: string;
  event_starts_at: string;
  venue_name: string | null;
  total_amount: number | null;
  payment_state: PaymentState | null;
}
export interface ProjectPatch {
  title?: string;
  event_starts_at?: string | null;
  event_ends_at?: string | null;
  venue_name?: string | null;
  venue_address?: string | null;
  contact_person?: string | null;
  contact_phone?: string | null;
  requirements?: string | null;
  delivery_starts_at?: string | null;
  delivery_ends_at?: string | null;
  setup_starts_at?: string | null;
  setup_ends_at?: string | null;
  teardown_required?: boolean;
  teardown_starts_at?: string | null;
  teardown_ends_at?: string | null;
  transport_notes?: string | null;
  internal_notes?: string | null;
  customer_notes?: string | null;
}
export interface FlowerRequirement {
  flower_type_id: number;
  name: string;
  required: number;
  reserved: number;
  still_needed: number;
  available_fresh: number;
  shortage: number;
}
export interface Requirements {
  project_id: number;
  deliver_by: string;
  stock_status: StockStatus;
  lines: FlowerRequirement[];
  can_reserve: boolean;
  blockers: string[];
}
export interface Allocation {
  id: number;
  batch_id: number;
  flower_type_id: number;
  quantity: number;
  created_at: string;
}
export interface PaymentInput {
  kind: PaymentKind;
  amount: number;
  method: PaymentMethod;
  reference: string | null;
  received_at: string | null;
  note: string | null;
}
export interface AssignmentInput {
  staff_id: number;
  role: string;
  starts_at: string;
  ends_at: string;
  note: string | null;
}

// ---------------------------------------------------------------- Gọi API
type Q = Record<string, string | number | boolean | undefined | null | (string | number)[]>;
const qs = (params: Q) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (Array.isArray(v)) v.forEach((x) => p.append(k, String(x)));
    else if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  }
  const s = p.toString();
  return s ? `?${s}` : "";
};
const E = "/admin/events";

export const ev = {
  // Danh mục
  categories: () => call<EventCategory[]>(`${E}/categories`),
  createCategory: (b: CategoryInput) => send<EventCategory>("POST", `${E}/categories`, b),
  updateCategory: (id: number, b: CategoryInput) => send<EventCategory>("PATCH", `${E}/categories/${id}`, b),
  deleteCategory: (id: number) => send<void>("DELETE", `${E}/categories/${id}`),

  // Dịch vụ
  services: (f: Q = {}) => call<Page<ServiceAdmin>>(`${E}/services${qs({ limit: 100, ...f })}`),
  service: (id: number) => call<ServiceAdmin>(`${E}/services/${id}`),
  createService: (b: ServiceInput) => send<ServiceAdmin>("POST", `${E}/services`, b),
  updateService: (id: number, b: ServiceInput) => send<ServiceAdmin>("PATCH", `${E}/services/${id}`, b),
  deleteService: (id: number) => send<void>("DELETE", `${E}/services/${id}`),

  // Gói
  packages: (f: Q = {}) => call<Page<PackageAdmin>>(`${E}/packages${qs({ limit: 100, ...f })}`),
  package: (id: number) => call<PackageAdmin>(`${E}/packages/${id}`),
  createPackage: (b: PackageInput) => send<PackageAdmin>("POST", `${E}/packages`, b),
  updatePackage: (id: number, b: PackageInput) => send<PackageAdmin>("PATCH", `${E}/packages/${id}`, b),
  replacePackageItems: (id: number, items: PackageItemInput[]) =>
    send<PackageAdmin>("PUT", `${E}/packages/${id}/items`, { items }),
  deletePackage: (id: number) => send<void>("DELETE", `${E}/packages/${id}`),

  // Yêu cầu
  inquiries: (f: Q = {}) => call<Page<InquirySummary>>(`${E}/inquiries${qs(f)}`),
  inquiry: (id: number) => call<InquiryAdmin>(`${E}/inquiries/${id}`),
  createInquiry: (b: InquiryAdminCreate) => send<InquiryAdmin>("POST", `${E}/inquiries`, b),
  updateInquiry: (id: number, b: InquiryFields & { customer_name?: string; customer_phone?: string }) =>
    send<InquiryAdmin>("PATCH", `${E}/inquiries/${id}`, b),
  inquiryStatus: (id: number, to_status: InquiryStatus, note?: string) =>
    send<InquiryAdmin>("POST", `${E}/inquiries/${id}/status`, { to_status, note: note || null }),
  assignInquiry: (id: number, staff_id: number | null) =>
    send<InquiryAdmin>("POST", `${E}/inquiries/${id}/assign`, { staff_id }),
  inquiryNote: (id: number, note: string) => send<Activity>("POST", `${E}/inquiries/${id}/notes`, { note }),
  inquiryHistory: (id: number) => call<Activity[]>(`${E}/inquiries/${id}/history`),

  // Báo giá
  quotations: (f: Q = {}) => call<Page<QuotationSummary>>(`${E}/quotations${qs(f)}`),
  quotation: (id: number) => call<Quotation>(`${E}/quotations/${id}`),
  createQuotation: (b: QuotationCreate) => send<Quotation>("POST", `${E}/quotations`, b),
  patchQuotation: (id: number, b: VersionHeader) => send<Quotation>("PATCH", `${E}/quotations/${id}`, b),
  replaceLines: (id: number, lines: LineInput[]) => send<Quotation>("PUT", `${E}/quotations/${id}/lines`, { lines }),
  sendQuotation: (id: number, valid_until?: string | null) =>
    send<Quotation>("POST", `${E}/quotations/${id}/send`, { valid_until: valid_until || null }),
  reviseQuotation: (id: number) => send<Quotation>("POST", `${E}/quotations/${id}/revise`),
  acceptQuotation: (id: number, note?: string) =>
    send<Quotation>("POST", `${E}/quotations/${id}/accept`, { note: note || null }),
  rejectQuotation: (id: number, note?: string) =>
    send<Quotation>("POST", `${E}/quotations/${id}/reject`, { note: note || null }),
  convertQuotation: (id: number, b: { title?: string | null; contact_person?: string | null; contact_phone?: string | null; teardown_required: boolean }) =>
    send<ProjectAdmin>("POST", `${E}/quotations/${id}/convert`, b),

  // Dự án
  projects: (f: Q = {}) => call<Page<ProjectSummary>>(`${E}/projects${qs(f)}`),
  project: (id: number) => call<ProjectAdmin | ProjectOps>(`${E}/projects/${id}`),
  patchProject: (id: number, b: ProjectPatch) => send<ProjectAdmin>("PATCH", `${E}/projects/${id}`, b),
  projectStatus: (id: number, to_status: ProjectStatus, note?: string) =>
    send<ProjectAdmin | ProjectOps>("POST", `${E}/projects/${id}/status`, { to_status, note: note || null }),
  projectHistory: (id: number) => call<Activity[]>(`${E}/projects/${id}/history`),
  projectNote: (id: number, note: string) => send<Activity>("POST", `${E}/projects/${id}/notes`, { note }),
  assign: (id: number, b: AssignmentInput) => send<Assignment>("POST", `${E}/projects/${id}/assignments`, b),
  unassign: (id: number, assignmentId: number) => send<void>("DELETE", `${E}/projects/${id}/assignments/${assignmentId}`),
  pay: (id: number, b: PaymentInput) => send<ProjectAdmin>("POST", `${E}/projects/${id}/payments`, b),
  stock: (id: number) => call<Requirements>(`${E}/projects/${id}/stock`),
  allocations: (id: number) => call<Allocation[]>(`${E}/projects/${id}/stock/allocations`),
  reserve: (id: number, override_deposit: boolean, note?: string) =>
    send<ProjectAdmin>("POST", `${E}/projects/${id}/stock/reserve`, { override_deposit, note: note || null }),
  release: (id: number, reason: string) => send<ProjectAdmin>("POST", `${E}/projects/${id}/stock/release`, { reason }),
};

// ---------------------------------------------------------------- Nhãn & quy tắc chuyển trạng thái (khớp backend)
export const INQUIRY_STATUS: Record<InquiryStatus, { label: string; tone: string }> = {
  new: { label: "Mới", tone: "bg-brand-50 text-brand-800" },
  contacted: { label: "Đã liên hệ", tone: "bg-sky-50 text-sky-800" },
  consultation: { label: "Đang tư vấn", tone: "bg-sky-50 text-sky-800" },
  quotation_sent: { label: "Đã gửi báo giá", tone: "bg-amber-50 text-amber-800" },
  negotiation: { label: "Thương lượng", tone: "bg-amber-50 text-amber-800" },
  confirmed: { label: "Đã chốt", tone: "bg-sage-100 text-sage-800" },
  completed: { label: "Hoàn thành", tone: "bg-sage-100 text-sage-800" },
  rejected: { label: "Shop từ chối", tone: "bg-stone-100 text-stone-600" },
  cancelled: { label: "Khách hủy", tone: "bg-stone-100 text-stone-600" },
  archived: { label: "Lưu trữ", tone: "bg-stone-100 text-stone-500" },
};
/** Bước chuyển chủ shop làm bằng tay — chép từ `MANUAL` trong services/events/inquiries.py. */
export const INQUIRY_NEXT: Record<InquiryStatus, InquiryStatus[]> = {
  new: ["contacted", "consultation", "rejected", "cancelled", "archived"],
  contacted: ["consultation", "negotiation", "rejected", "cancelled", "archived"],
  consultation: ["contacted", "negotiation", "rejected", "cancelled", "archived"],
  quotation_sent: ["negotiation", "rejected", "cancelled"],
  negotiation: ["consultation", "rejected", "cancelled"],
  confirmed: [],
  completed: ["archived"],
  rejected: ["contacted", "archived"],
  cancelled: ["contacted", "archived"],
  archived: [],
};
export const QUOTATION_STATUS: Record<QuotationStatus, { label: string; tone: string }> = {
  draft: { label: "Nháp", tone: "bg-stone-100 text-stone-700" },
  sent: { label: "Đã gửi", tone: "bg-sky-50 text-sky-800" },
  viewed: { label: "Khách đã xem", tone: "bg-amber-50 text-amber-800" },
  accepted: { label: "Đã chấp nhận", tone: "bg-sage-100 text-sage-800" },
  rejected: { label: "Bị từ chối", tone: "bg-red-50 text-red-700" },
  expired: { label: "Hết hạn", tone: "bg-stone-100 text-stone-600" },
  revised: { label: "Đã thay bằng bản mới", tone: "bg-stone-100 text-stone-500" },
};
export const PROJECT_STATUS: Record<ProjectStatus, { label: string; tone: string }> = {
  confirmed: { label: "Đã xác nhận", tone: "bg-brand-50 text-brand-800" },
  planning: { label: "Lập kế hoạch", tone: "bg-sky-50 text-sky-800" },
  preparing: { label: "Đang chuẩn bị", tone: "bg-amber-50 text-amber-800" },
  ready: { label: "Sẵn sàng", tone: "bg-amber-50 text-amber-800" },
  delivering: { label: "Đang giao", tone: "bg-sky-50 text-sky-800" },
  setup: { label: "Đang dựng", tone: "bg-sky-50 text-sky-800" },
  teardown: { label: "Tháo dỡ", tone: "bg-sky-50 text-sky-800" },
  completed: { label: "Hoàn thành", tone: "bg-sage-100 text-sage-800" },
  cancelled: { label: "Đã hủy", tone: "bg-stone-100 text-stone-600" },
};
/** Chép từ `TRANSITIONS` trong services/events/projects.py. Backend vẫn là nơi kiểm tra cuối cùng. */
export const PROJECT_NEXT: { from: ProjectStatus; to: ProjectStatus; ownerOnly?: boolean; needsStock?: boolean; teardown?: boolean }[] = [
  { from: "confirmed", to: "planning", ownerOnly: true },
  { from: "confirmed", to: "preparing", needsStock: true },
  { from: "planning", to: "preparing", needsStock: true },
  { from: "preparing", to: "ready" },
  { from: "ready", to: "delivering" },
  { from: "delivering", to: "setup" },
  { from: "setup", to: "teardown", teardown: true },
  { from: "setup", to: "completed", teardown: false },
  { from: "teardown", to: "completed" },
  { from: "confirmed", to: "cancelled", ownerOnly: true },
  { from: "planning", to: "cancelled", ownerOnly: true },
  { from: "preparing", to: "cancelled", ownerOnly: true },
  { from: "ready", to: "cancelled", ownerOnly: true },
];
export const PROJECT_FLOW: ProjectStatus[] = ["confirmed", "planning", "preparing", "ready", "delivering", "setup", "teardown", "completed"];
export const STOCK_STATUS: Record<StockStatus, string> = { none: "Chưa giữ hoa", reserved: "Đã giữ hoa", released: "Đã nhả hoa" };
export const PAYMENT_STATE: Record<PaymentState, { label: string; tone: string }> = {
  unpaid: { label: "Chưa thu", tone: "bg-red-50 text-red-700" },
  partial: { label: "Thu một phần", tone: "bg-amber-50 text-amber-800" },
  deposit_paid: { label: "Đã đủ cọc", tone: "bg-sky-50 text-sky-800" },
  paid: { label: "Đã thu đủ", tone: "bg-sage-100 text-sage-800" },
  overpaid: { label: "Thu dư", tone: "bg-amber-50 text-amber-800" },
};
export const PAYMENT_KIND: Record<PaymentKind, string> = { deposit: "Cọc", balance: "Tất toán", refund: "Hoàn tiền" };
export const PAYMENT_METHOD: Record<PaymentMethod, string> = { bank_transfer: "Chuyển khoản", cash: "Tiền mặt", card: "Thẻ", other: "Khác" };
export const SOURCE_LABEL: Record<string, string> = {
  web: "Website",
  phone: "Điện thoại",
  zalo: "Zalo",
  email: "Email",
  walk_in: "Tại shop",
  admin: "Nhập tay",
};
export const BLOCKER_LABEL: Record<string, string> = {
  ALREADY_RESERVED: "Đã giữ hoa rồi",
  DEPOSIT_REQUIRED: "Khách chưa đủ tiền cọc",
  RESERVE_TOO_EARLY: "Chưa tới khoảng 7 ngày trước sự kiện",
  EVENT_STARTED: "Sự kiện đã bắt đầu",
  OUT_OF_STOCK: "Kho chưa đủ hoa còn tươi tới ngày sự kiện",
};
export const blockerLabel = (b: string) =>
  BLOCKER_LABEL[b] ?? (b.startsWith("PROJECT_") ? `Dự án đang ở trạng thái không giữ hoa được` : b);
