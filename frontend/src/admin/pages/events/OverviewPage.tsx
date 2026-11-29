import { useQuery } from "@tanstack/react-query";
import { Link } from "react-router";
import type { ProjectStatus } from "../../../api/events";
import { BtnArrow, ErrorBox, Loading, btnCls } from "../../../components/ui";
import { friendlyError } from "../../../lib/errors";
import { useSession } from "../../api";
import { ev, STOCK_STATUS } from "../../eventsApi";
import { Card, PageTitle } from "../../ui";
import { InquiryStatusBadge } from "./InquiriesPage";
import { ProjectStatusBadge } from "./ProjectsPage";
import { fmtDate, fmtDateTime } from "./shared";

const ACTIVE: ProjectStatus[] = ["confirmed", "planning", "preparing", "ready", "delivering", "setup", "teardown"];
const vnDay = (offset = 0) => new Date(Date.now() + offset * 86400000).toLocaleDateString("en-CA", { timeZone: "Asia/Ho_Chi_Minh" });

/** Ô số liệu có link sang danh sách đã lọc sẵn. Số lấy từ `total` của API, không tự đếm. */
function Metric({ label, value, to, hint, loading }: { label: string; value: number | undefined; to: string; hint?: string; loading?: boolean }) {
  return (
    <Link to={to} className="panel group flex min-h-28 flex-col justify-between p-4 transition hover:-translate-y-0.5 hover:shadow-[0_12px_30px_-22px_rgba(43,35,38,.5)]">
      <span className="text-sm text-muted">{label}</span>
      <span className="text-3xl font-medium tabular-nums tracking-tight text-ink">{loading ? "…" : (value ?? "—")}</span>
      {hint && <span className="text-xs text-muted">{hint}</span>}
    </Link>
  );
}

export function EventsOverviewPage() {
  const owner = useSession()?.role === "owner";
  const newInq = useQuery({ queryKey: ["ev-inquiries", "count-new"], queryFn: () => ev.inquiries({ status: ["new"], limit: 5, sort: "-created_at" }), enabled: owner });
  const nego = useQuery({ queryKey: ["ev-inquiries", "count-open"], queryFn: () => ev.inquiries({ status: ["contacted", "consultation", "negotiation"], limit: 1 }), enabled: owner });
  const waiting = useQuery({ queryKey: ["ev-quotations", "count-waiting"], queryFn: () => ev.quotations({ status: ["sent", "viewed"], limit: 1 }), enabled: owner });
  const accepted = useQuery({ queryKey: ["ev-quotations", "count-accepted"], queryFn: () => ev.quotations({ status: ["accepted"], limit: 50 }), enabled: owner });
  const active = useQuery({ queryKey: ["ev-projects", "count-active"], queryFn: () => ev.projects({ status: ACTIVE, limit: 1 }) });
  const week = useQuery({ queryKey: ["ev-projects", "week"], queryFn: () => ev.projects({ status: ACTIVE, date_from: vnDay(), date_to: vnDay(7), sort: "event_starts_at", limit: 10 }) });
  const preparing = useQuery({ queryKey: ["ev-projects", "count-prep"], queryFn: () => ev.projects({ status: ["preparing", "ready"], limit: 1 }) });
  // Báo giá đã chấp nhận nhưng chưa thành dự án: danh sách không trả project_id nên không đếm ở đây.

  return (
    <div className="space-y-6">
      <PageTitle sub={owner ? "Tư vấn, báo giá và dự án hoa cho tiệc cưới, nhà hàng, doanh nghiệp" : "Các sự kiện bạn cần chuẩn bị"}>Dịch vụ sự kiện</PageTitle>

      <div className={`grid gap-3 ${owner ? "grid-cols-2 lg:grid-cols-5" : "grid-cols-2 lg:grid-cols-3"}`}>
        {owner && <Metric label="Yêu cầu mới" value={newInq.data?.total} loading={newInq.isPending} to="/admin/su-kien/yeu-cau" hint="Chưa liên hệ" />}
        {owner && <Metric label="Đang tư vấn" value={nego.data?.total} loading={nego.isPending} to="/admin/su-kien/yeu-cau" hint="Đã liên hệ / thương lượng" />}
        {owner && <Metric label="Báo giá chờ khách" value={waiting.data?.total} loading={waiting.isPending} to="/admin/su-kien/bao-gia" hint="Đã gửi, chưa trả lời" />}
        <Metric label="Dự án đang chạy" value={active.data?.total} loading={active.isPending} to="/admin/su-kien/du-an" />
        <Metric label="Đang chuẩn bị / sẵn sàng" value={preparing.data?.total} loading={preparing.isPending} to="/admin/su-kien/du-an" />
        {!owner && <Metric label="Sự kiện 7 ngày tới" value={week.data?.total} loading={week.isPending} to="/admin/su-kien/lich" />}
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card title="7 ngày tới" action={<Link to="/admin/su-kien/lich" className="-my-2 inline-flex min-h-11 items-center text-sm font-medium text-brand-700 underline-offset-4 hover:underline">Xem lịch</Link>}>
          {week.isPending ? <Loading /> : week.error ? <ErrorBox message={friendlyError(week.error)} onRetry={() => week.refetch()} /> : week.data.items.length === 0 ? (
            <p className="text-sm text-muted">Không có sự kiện nào trong 7 ngày tới.</p>
          ) : (
            <ul className="divide-y divide-line">
              {week.data.items.map((p) => (
                <li key={p.id}>
                  <Link to={`/admin/su-kien/du-an/${p.id}`} className="flex min-h-16 flex-wrap items-center justify-between gap-2 py-2.5 transition hover:bg-paper/50">
                    <span className="min-w-0">
                      <span className="block font-medium text-ink">{p.title}</span>
                      <span className="block text-sm text-muted">{fmtDateTime(p.event_starts_at)}{p.venue_name ? ` · ${p.venue_name}` : ""}</span>
                    </span>
                    <span className="flex flex-col items-end gap-1">
                      <ProjectStatusBadge s={p.status} />
                      <span className={`text-xs ${p.stock_status === "reserved" ? "text-sage-700" : "text-amber-800"}`}>{STOCK_STATUS[p.stock_status]}</span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <div className="space-y-6">
          {owner && (
            <Card title="Yêu cầu mới nhất" action={<Link to="/admin/su-kien/yeu-cau" className="-my-2 inline-flex min-h-11 items-center text-sm font-medium text-brand-700 underline-offset-4 hover:underline">Tất cả</Link>}>
              {newInq.isPending ? <Loading /> : newInq.error ? <ErrorBox message={friendlyError(newInq.error)} /> : newInq.data.items.length === 0 ? (
                <p className="text-sm text-muted">Không có yêu cầu mới.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {newInq.data.items.map((i) => (
                    <li key={i.id}>
                      <Link to={`/admin/su-kien/yeu-cau/${i.id}`} className="flex min-h-14 items-center justify-between gap-2 py-2 transition hover:bg-paper/50">
                        <span className="min-w-0">
                          <span className="block truncate font-medium text-ink">{i.customer_name}</span>
                          <span className="block text-xs text-muted">{i.category?.name ?? i.event_type_label ?? "Chưa rõ loại"} · {fmtDate(i.event_date)}</span>
                        </span>
                        <InquiryStatusBadge s={i.status} />
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          )}
          {owner && accepted.data && accepted.data.total > 0 && (
            <Card title="Báo giá đã chấp nhận">
              <p className="text-sm text-muted">{accepted.data.total} báo giá đã được khách chấp nhận. Mở từng báo giá để chuyển thành dự án khi đã xác nhận lịch.</p>
              <Link to="/admin/su-kien/bao-gia" className="mt-3 inline-flex min-h-11 items-center text-sm font-medium text-brand-700 underline-offset-4 hover:underline">Xem báo giá →</Link>
            </Card>
          )}
          <Card title="Lối tắt">
            <div className="grid gap-2">
              {owner && <Link to="/admin/su-kien/yeu-cau" className={btnCls("secondary", "!justify-between")}>Xử lý yêu cầu mới <BtnArrow /></Link>}
              {owner && <Link to="/admin/su-kien/bao-gia" className={btnCls("secondary", "!justify-between")}>Báo giá <BtnArrow /></Link>}
              <Link to="/admin/su-kien/du-an" className={btnCls("secondary", "!justify-between")}>Dự án <BtnArrow /></Link>
              <Link to="/admin/su-kien/dich-vu" className={btnCls("secondary", "!justify-between")}>Catalog dịch vụ <BtnArrow /></Link>
              <Link to="/admin/su-kien/goi" className={btnCls("secondary", "!justify-between")}>Gói dịch vụ <BtnArrow /></Link>
              <a href="/dich-vu-su-kien" target="_blank" rel="noreferrer" className={btnCls("ghost", "!justify-between")}>Xem trang khách ↗</a>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
