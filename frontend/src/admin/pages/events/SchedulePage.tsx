import { useQueries, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Link } from "react-router";
import type { ProjectStatus } from "../../../api/events";
import { ErrorBox, Loading } from "../../../components/ui";
import { friendlyError } from "../../../lib/errors";
import { useSession } from "../../api";
import { ev, type ProjectSummary } from "../../eventsApi";
import { Card, PageTitle } from "../../ui";
import { ProjectStatusBadge } from "./ProjectsPage";
import { Crumbs, fmtRange, useStaffNames } from "./shared";

const SHOWN: ProjectStatus[] = ["confirmed", "planning", "preparing", "ready", "delivering", "setup", "teardown", "completed"];
const WEEKDAYS = ["T2", "T3", "T4", "T5", "T6", "T7", "CN"];
const TZ = "Asia/Ho_Chi_Minh";
const ymd = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: TZ });
const time = (iso: string) => new Date(iso).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit", timeZone: TZ });

/** Lịch tháng các dự án (theo giờ bắt đầu sự kiện) + chi tiết ngày đã chọn: giao, dựng, tháo dỡ, nhân viên. */
export function EventSchedulePage() {
  const owner = useSession()?.role === "owner";
  const now = new Date();
  const [month, setMonth] = useState({ y: now.getFullYear(), m: now.getMonth() });
  const [mine, setMine] = useState(!owner);
  const [day, setDay] = useState(ymd(now));
  const first = new Date(month.y, month.m, 1);
  const last = new Date(month.y, month.m + 1, 0);
  const list = useQuery({
    queryKey: ["ev-projects", "calendar", month, mine],
    queryFn: () => ev.projects({ status: SHOWN, date_from: ymd(first), date_to: ymd(last), mine: mine || undefined, sort: "event_starts_at", limit: 100 }),
    placeholderData: (prev) => prev,
  });
  const byDay = new Map<string, ProjectSummary[]>();
  for (const p of list.data?.items ?? []) {
    const k = ymd(new Date(p.event_starts_at));
    byDay.set(k, [...(byDay.get(k) ?? []), p]);
  }
  // Ô lịch: bắt đầu từ thứ Hai của tuần chứa ngày 1
  const lead = (first.getDay() + 6) % 7;
  const cells: (Date | null)[] = [...Array(lead).fill(null), ...Array.from({ length: last.getDate() }, (_, i) => new Date(month.y, month.m, i + 1))];
  while (cells.length % 7) cells.push(null);
  const shift = (n: number) => setMonth(({ y, m }) => { const d = new Date(y, m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const selected = byDay.get(day) ?? [];
  const today = ymd(now);
  const btn = "flex min-h-11 min-w-11 items-center justify-center rounded-md border border-line px-3 text-sm font-medium transition hover:bg-paper";

  return (
    <div className="space-y-6">
      <div>
        <Crumbs items={[{ to: "/admin/su-kien", label: "Sự kiện" }, { label: "Lịch" }]} />
        <PageTitle sub="Sự kiện theo ngày diễn ra. Chọn một ngày để xem giờ giao, dựng, tháo dỡ và người phụ trách.">Lịch sự kiện</PageTitle>
      </div>
      <div className="grid items-start gap-6 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button type="button" className={btn} onClick={() => shift(-1)} aria-label="Tháng trước">‹</button>
              <h2 className="min-w-36 text-center text-lg font-medium capitalize tabular-nums text-ink" aria-live="polite">Tháng {month.m + 1}/{month.y}</h2>
              <button type="button" className={btn} onClick={() => shift(1)} aria-label="Tháng sau">›</button>
              <button type="button" className={btn} onClick={() => { setMonth({ y: now.getFullYear(), m: now.getMonth() }); setDay(today); }}>Hôm nay</button>
            </div>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} className="size-5 accent-brand-700" /> Chỉ lịch của tôi
            </label>
          </div>
          {list.error ? <ErrorBox message={friendlyError(list.error)} onRetry={() => list.refetch()} /> : (
            <>
              <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-line bg-line text-sm" role="grid" aria-label={`Lịch tháng ${month.m + 1}`}>
                {WEEKDAYS.map((w) => <div key={w} role="columnheader" className="bg-paper py-2 text-center text-xs font-medium text-muted">{w}</div>)}
                {cells.map((d, i) => {
                  if (!d) return <div key={i} className="min-h-16 bg-cream/60 sm:min-h-24" aria-hidden />;
                  const k = ymd(d);
                  const items = byDay.get(k) ?? [];
                  const isSel = k === day;
                  return (
                    <button key={i} type="button" role="gridcell" aria-selected={isSel} onClick={() => setDay(k)}
                      aria-label={`Ngày ${d.getDate()}, ${items.length} sự kiện`}
                      className={`flex min-h-16 flex-col items-stretch gap-1 bg-white p-1.5 text-left transition hover:bg-paper/60 sm:min-h-24 ${isSel ? "outline outline-2 -outline-offset-2 outline-brand-700" : ""}`}>
                      <span className={`flex size-6 items-center justify-center rounded-full text-xs tabular-nums ${k === today ? "bg-brand-700 font-medium text-white" : "text-stone-600"}`}>{d.getDate()}</span>
                      {/* Điện thoại: chỉ chấm; màn rộng: tên ngắn */}
                      <span className="flex flex-wrap gap-1 sm:hidden">{items.map((p) => <span key={p.id} className="size-1.5 rounded-full bg-brand-700" />)}</span>
                      <span className="hidden space-y-1 sm:block">
                        {items.slice(0, 3).map((p) => (
                          <span key={p.id} className={`block truncate rounded px-1.5 py-0.5 text-[11px] ${p.status === "completed" ? "bg-stone-100 text-stone-600" : "bg-brand-50 text-brand-800"}`}>{time(p.event_starts_at)} {p.title}</span>
                        ))}
                        {items.length > 3 && <span className="block text-[11px] text-muted">+{items.length - 3} nữa</span>}
                      </span>
                    </button>
                  );
                })}
              </div>
              {list.isFetching && <p className="mt-2 text-xs text-muted">Đang tải…</p>}
              {list.data && list.data.total > list.data.items.length && <p className="mt-2 text-xs text-muted">Tháng này có {list.data.total} dự án, lịch hiện {list.data.items.length} dự án đầu.</p>}
            </>
          )}
        </Card>
        <DayAgenda day={day} items={selected} owner={owner} />
      </div>
    </div>
  );
}

function DayAgenda({ day, items, owner }: { day: string; items: ProjectSummary[]; owner: boolean }) {
  const { name } = useStaffNames();
  // Chi tiết từng dự án trong ngày (thường chỉ vài dự án) để có giờ hậu cần và phân công
  const details = useQueries({ queries: items.map((p) => ({ queryKey: ["ev-project", p.id], queryFn: () => ev.project(p.id) })) });
  const label = new Date(`${day}T00:00:00`).toLocaleDateString("vi-VN", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" });
  return (
    <Card title={label.charAt(0).toUpperCase() + label.slice(1)}>
      {items.length === 0 ? <p className="text-sm text-muted">Không có sự kiện trong ngày này.</p> : (
        <ol className="space-y-4">
          {items.map((p, i) => {
            const d = details[i];
            const pr = d?.data;
            return (
              <li key={p.id} className="rounded-xl border border-line p-3">
                <div className="flex items-start justify-between gap-2">
                  <Link to={`/admin/su-kien/du-an/${p.id}`} className="font-medium text-ink underline-offset-4 hover:underline">{p.title}</Link>
                  <ProjectStatusBadge s={p.status} />
                </div>
                <p className="text-sm text-muted">{p.code} · {p.customer_name}{p.venue_name ? ` · ${p.venue_name}` : ""}</p>
                {d?.isPending ? <Loading /> : d?.error ? <ErrorBox message={friendlyError(d.error)} /> : pr && (
                  <dl className="mt-2 space-y-1 text-sm">
                    <Row label="Sự kiện">{fmtRange(pr.event_starts_at, pr.event_ends_at)}</Row>
                    {pr.delivery_starts_at && <Row label="Giao">{fmtRange(pr.delivery_starts_at, pr.delivery_ends_at)}</Row>}
                    {pr.setup_starts_at && <Row label="Dựng">{fmtRange(pr.setup_starts_at, pr.setup_ends_at)}</Row>}
                    {pr.teardown_required && <Row label="Tháo dỡ">{pr.teardown_starts_at ? fmtRange(pr.teardown_starts_at, pr.teardown_ends_at) : "Chưa xếp giờ"}</Row>}
                    <Row label="Nhân viên">
                      {pr.assignments.length === 0 ? <span className="text-amber-800">Chưa phân công</span> : (
                        <span className="block space-y-0.5">
                          {pr.assignments.map((a) => <span key={a.id} className="block">{owner ? name(a.staff_id) : `Nhân viên #${a.staff_id}`} · {a.role} <span className="text-muted">({fmtRange(a.starts_at, a.ends_at)})</span></span>)}
                        </span>
                      )}
                    </Row>
                  </dl>
                )}
              </li>
            );
          })}
        </ol>
      )}
      <p className="mt-4 text-xs text-muted">Trùng giờ nhân viên được kiểm tra khi phân công ở trang dự án; dự án đã hủy không còn chặn lịch.</p>
    </Card>
  );
}
function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[5.5rem_1fr] gap-2">
      <dt className="text-muted">{label}</dt>
      <dd className="text-ink">{children}</dd>
    </div>
  );
}
