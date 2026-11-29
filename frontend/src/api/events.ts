/**
 * Dịch vụ hoa sự kiện / B2B — kiểu dữ liệu khớp `backend/app/schemas/events.py`
 * và các hàm gọi API công khai (`/shop/events`). Phần quản trị nằm ở `admin/eventsApi.ts`.
 */
import { post, request } from "./client";
import type { Page } from "./types";

// ---------------------------------------------------------------- Giá trị liệt kê (khớp models/events.py)
export type PricingModel = "fixed" | "per_unit" | "per_table" | "per_area" | "recurring" | "quote";
export type PackageType = "one_time" | "recurring";
export type InquiryStatus =
  | "new"
  | "contacted"
  | "consultation"
  | "quotation_sent"
  | "negotiation"
  | "confirmed"
  | "completed"
  | "rejected"
  | "cancelled"
  | "archived";
export type ContactPreference = "phone" | "zalo" | "email";
export type QuotationStatus = "draft" | "sent" | "viewed" | "accepted" | "rejected" | "expired" | "revised";
export type LineKind = "arrangement" | "service" | "labor" | "transport" | "setup" | "teardown" | "fee" | "other";
export type ProjectStatus =
  | "confirmed"
  | "planning"
  | "preparing"
  | "ready"
  | "delivering"
  | "setup"
  | "teardown"
  | "completed"
  | "cancelled";
export type StockStatus = "none" | "reserved" | "released";
export type PaymentKind = "deposit" | "balance" | "refund";
export type PaymentMethod = "bank_transfer" | "cash" | "card" | "other";
export type PaymentState = "unpaid" | "partial" | "deposit_paid" | "paid" | "overpaid";

export const PRICING_LABEL: Record<PricingModel, string> = {
  fixed: "Trọn gói",
  per_unit: "Theo số lượng",
  per_table: "Theo bàn tiệc",
  per_area: "Theo khu vực",
  recurring: "Định kỳ",
  quote: "Báo giá sau khảo sát",
};
export const LINE_KIND_LABEL: Record<LineKind, string> = {
  arrangement: "Hoa / tiểu cảnh",
  service: "Dịch vụ",
  labor: "Nhân công",
  transport: "Vận chuyển",
  setup: "Dựng",
  teardown: "Tháo dỡ",
  fee: "Phí",
  other: "Khác",
};
export const CONTACT_LABEL: Record<ContactPreference, string> = { phone: "Gọi điện", zalo: "Zalo", email: "Email" };
export const RECURRENCE_LABEL: Record<string, string> = { weekly: "hằng tuần", monthly: "hằng tháng" };

// ---------------------------------------------------------------- Catalog
export interface EventCategory {
  id: number;
  name: string;
  slug: string;
  description: string;
  display_order: number;
  is_active: boolean;
}
export interface CategoryBrief {
  id: number;
  name: string;
  slug: string;
}
export interface EventService {
  id: number;
  slug: string;
  name: string;
  category: CategoryBrief;
  description: string;
  scope: string | null;
  image_urls: string[];
  event_type_slugs: string[];
  pricing_model: PricingModel;
  starting_price: number | null;
  unit_label: string | null;
  prep_days: number | null;
  attributes: Record<string, unknown>;
  is_available: boolean;
}
export interface PackageItem {
  id: number;
  position: number;
  service_id: number | null;
  template_id: number | null;
  description: string;
  area: string | null;
  quantity: number;
  unit_label: string | null;
  is_optional: boolean;
}
export interface EventPackage {
  id: number;
  slug: string;
  name: string;
  category: CategoryBrief;
  description: string;
  package_type: PackageType;
  recurrence: string | null;
  price_from: number | null;
  price_to: number | null;
  pricing_notes: string | null;
  min_order_amount: number | null;
  duration_hours: number | null;
  decoration_areas: string[];
  image_urls: string[];
  is_customizable: boolean;
  items: PackageItem[];
}

// ---------------------------------------------------------------- Yêu cầu tư vấn
export interface InquiryFields {
  customer_email?: string | null;
  business_name?: string | null;
  contact_preference?: ContactPreference | null;
  category_id?: number | null;
  event_type_label?: string | null;
  event_date?: string | null;
  event_time?: string | null;
  venue_name?: string | null;
  venue_address?: string | null;
  guest_count?: number | null;
  table_count?: number | null;
  zone_count?: number | null;
  preferred_flowers?: string | null;
  preferred_colors?: string | null;
  requirements?: string | null;
  requested_service_ids?: number[] | null;
  package_id?: number | null;
  budget_min?: number | null;
  budget_max?: number | null;
  notes?: string | null;
  reference_image_urls?: string[] | null;
}
export interface InquiryCreate extends InquiryFields {
  customer_name: string;
  customer_phone: string;
  /** Bẫy bot: trường ẩn, người thật để trống. */
  website?: string;
}
export interface InquiryCreated {
  code: string;
  tracking_token: string;
  status: InquiryStatus;
}
export interface InquiryPublic {
  code: string;
  status: InquiryStatus;
  customer_name: string;
  event_date: string | null;
  venue_name: string | null;
  category: CategoryBrief | null;
  created_at: string;
}

// ---------------------------------------------------------------- Báo giá (bản khách xem)
export interface PublicLine {
  kind: LineKind;
  description: string;
  area: string | null;
  quantity: number;
  unit_label: string | null;
  unit_price: number;
  line_total: number;
  note: string | null;
}
export interface VersionCommon {
  version: number;
  status: QuotationStatus;
  customer_name: string;
  business_name: string | null;
  event_title: string | null;
  event_starts_at: string | null;
  event_ends_at: string | null;
  venue_name: string | null;
  venue_address: string | null;
  subtotal: number;
  discount_amount: number;
  tax_pct: number;
  tax_amount: number;
  total: number;
  deposit_pct: number;
  deposit_amount: number;
  payment_terms: string | null;
  valid_until: string | null;
  conditions: string | null;
  customer_notes: string | null;
  sent_at: string | null;
  decided_at: string | null;
}
export interface QuotationPublic extends VersionCommon {
  number: string;
  lines: PublicLine[];
  can_respond: boolean;
}

// ---------------------------------------------------------------- API công khai
const qs = (params: Record<string, string | number | undefined | null>) => {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const s = p.toString();
  return s ? `?${s}` : "";
};
const enc = encodeURIComponent;

export const eventsApi = {
  categories: () => request<EventCategory[]>("/shop/events/categories"),
  services: (f: { category?: string; q?: string; limit?: number } = {}) =>
    request<Page<EventService>>(`/shop/events/services${qs({ category: f.category, q: f.q, limit: f.limit ?? 100 })}`),
  service: (slug: string) => request<EventService>(`/shop/events/services/${enc(slug)}`),
  packages: (f: { category?: string } = {}) =>
    request<Page<EventPackage>>(`/shop/events/packages${qs({ category: f.category, limit: 100 })}`),
  package: (slug: string) => request<EventPackage>(`/shop/events/packages/${enc(slug)}`),
  createInquiry: (body: InquiryCreate) => post<InquiryCreated>("/shop/events/inquiries", body),
  trackInquiry: (token: string) => request<InquiryPublic>(`/shop/events/inquiries/track/${enc(token)}`),
  quotation: (token: string) => request<QuotationPublic>(`/shop/events/quotations/${enc(token)}`),
  acceptQuotation: (token: string, note?: string) =>
    post<QuotationPublic>(`/shop/events/quotations/${enc(token)}/accept`, { note: note || null }),
  rejectQuotation: (token: string, note?: string) =>
    post<QuotationPublic>(`/shop/events/quotations/${enc(token)}/reject`, { note: note || null }),
};

// ---------------------------------------------------------------- Hiển thị
/** Giá dịch vụ: luôn là giá "từ", không phải giá chốt. */
export function servicePrice(s: Pick<EventService, "pricing_model" | "starting_price" | "unit_label">, money: (n: number) => string) {
  if (s.pricing_model === "quote" || s.starting_price == null) return "Báo giá sau khảo sát";
  const unit = s.unit_label ? ` / ${s.unit_label}` : s.pricing_model === "per_table" ? " / bàn" : "";
  return `Từ ${money(s.starting_price)}${unit}`;
}
export function packagePrice(p: Pick<EventPackage, "price_from" | "price_to">, money: (n: number) => string) {
  if (p.price_from != null && p.price_to != null) return `${money(p.price_from)} – ${money(p.price_to)}`;
  if (p.price_from != null) return `Từ ${money(p.price_from)}`;
  if (p.price_to != null) return `Đến ${money(p.price_to)}`;
  return "Báo giá theo yêu cầu";
}
