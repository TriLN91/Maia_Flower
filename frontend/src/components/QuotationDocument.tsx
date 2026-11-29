import { LINE_KIND_LABEL, type PublicLine, type VersionCommon } from "../api/events";
import { dateTime, money } from "../lib/format";

const fmtDay = (iso: string) => new Date(`${iso}T00:00:00`).toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" });

/**
 * Báo giá trình bày như một văn bản: thông tin sự kiện, bảng dòng, tổng tiền, điều khoản.
 * Dùng cho trang khách mở qua link và bản xem trước trong quản trị (cùng một giao diện).
 * Mọi con số lấy từ server — không tự tính lại ở đây.
 */
export function QuotationDocument({ number, v, lines }: { number: string; v: VersionCommon; lines: PublicLine[] }) {
  return (
    <article className="overflow-hidden rounded-3xl border border-line bg-white">
      <header className="flex flex-wrap items-start justify-between gap-4 border-b border-line bg-paper/60 px-5 py-6 sm:px-8">
        <div>
          <p className="eyebrow">Báo giá dịch vụ hoa</p>
          <h2 className="display mt-1 text-3xl text-ink">{v.event_title || "Báo giá sự kiện"}</h2>
          <p className="mt-1 text-sm text-muted">Gửi {v.customer_name}{v.business_name ? ` · ${v.business_name}` : ""}</p>
        </div>
        <dl className="text-right text-sm">
          <dt className="text-muted">Số báo giá</dt>
          <dd className="font-medium tabular-nums text-ink">{number} · bản {v.version}</dd>
          {v.valid_until && (
            <>
              <dt className="mt-2 text-muted">Hiệu lực đến</dt>
              <dd className="font-medium tabular-nums text-ink">{fmtDay(v.valid_until)}</dd>
            </>
          )}
        </dl>
      </header>

      <section className="grid gap-4 border-b border-line px-5 py-5 text-sm sm:grid-cols-3 sm:px-8">
        <div>
          <p className="text-muted">Thời gian</p>
          <p className="mt-0.5 text-ink">{v.event_starts_at ? dateTime(v.event_starts_at) : "Chưa chốt"}{v.event_ends_at ? ` – ${dateTime(v.event_ends_at)}` : ""}</p>
        </div>
        <div>
          <p className="text-muted">Địa điểm</p>
          <p className="mt-0.5 text-ink">{v.venue_name || "Chưa chốt"}</p>
        </div>
        <div>
          <p className="text-muted">Địa chỉ</p>
          <p className="mt-0.5 text-ink">{v.venue_address || "—"}</p>
        </div>
      </section>

      <section className="px-5 py-5 sm:px-8">
        <h3 className="sr-only">Hạng mục</h3>
        {lines.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted">Chưa có hạng mục.</p>
        ) : (
          <>
            <table className="hidden w-full text-sm sm:table">
              <thead>
                <tr className="text-left text-xs text-muted">
                  <th className="pb-2 pr-3 font-normal">Hạng mục</th>
                  <th className="pb-2 pr-3 text-right font-normal">SL</th>
                  <th className="pb-2 pr-3 text-right font-normal">Đơn giá</th>
                  <th className="pb-2 text-right font-normal">Thành tiền</th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l, i) => (
                  <tr key={i} className="border-t border-line align-top">
                    <td className="py-3 pr-3">
                      <p className="text-ink">{l.description}</p>
                      <p className="text-xs text-muted">{[LINE_KIND_LABEL[l.kind], l.area].filter(Boolean).join(" · ")}</p>
                      {l.note && <p className="mt-0.5 text-xs text-stone-600">{l.note}</p>}
                    </td>
                    <td className="py-3 pr-3 text-right tabular-nums">{l.quantity}{l.unit_label ? ` ${l.unit_label}` : ""}</td>
                    <td className="py-3 pr-3 text-right tabular-nums">{money(l.unit_price)}</td>
                    <td className="py-3 text-right font-medium tabular-nums text-ink">{money(l.line_total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <ul className="divide-y divide-line sm:hidden">
              {lines.map((l, i) => (
                <li key={i} className="py-3 text-sm">
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-ink">{l.description}</p>
                    <p className="shrink-0 font-medium tabular-nums text-ink">{money(l.line_total)}</p>
                  </div>
                  <p className="text-xs text-muted">
                    {[LINE_KIND_LABEL[l.kind], l.area].filter(Boolean).join(" · ")} · {l.quantity}{l.unit_label ? ` ${l.unit_label}` : ""} × {money(l.unit_price)}
                  </p>
                  {l.note && <p className="mt-0.5 text-xs text-stone-600">{l.note}</p>}
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      <section className="border-t border-line bg-cream/60 px-5 py-5 sm:px-8">
        <dl className="ml-auto max-w-sm space-y-2 text-sm">
          <Row label="Tạm tính">{money(v.subtotal)}</Row>
          {v.discount_amount > 0 && <Row label="Giảm giá">{`−${money(v.discount_amount)}`}</Row>}
          {v.tax_pct > 0 && <Row label={`VAT ${v.tax_pct}%`}>{money(v.tax_amount)}</Row>}
          <div className="flex items-baseline justify-between gap-4 border-t border-line pt-3">
            <dt className="font-medium text-ink">Tổng cộng</dt>
            <dd className="text-2xl font-medium tabular-nums tracking-tight text-ink">{money(v.total)}</dd>
          </div>
          {v.deposit_amount > 0 && <Row label={`Đặt cọc ${v.deposit_pct}%`} strong>{money(v.deposit_amount)}</Row>}
        </dl>
      </section>

      {(v.payment_terms || v.conditions || v.customer_notes) && (
        <section className="grid gap-5 border-t border-line px-5 py-5 text-sm sm:grid-cols-2 sm:px-8">
          {v.payment_terms && <Block title="Thanh toán">{v.payment_terms}</Block>}
          {v.conditions && <Block title="Điều khoản">{v.conditions}</Block>}
          {v.customer_notes && <Block title="Ghi chú" wide>{v.customer_notes}</Block>}
        </section>
      )}
    </article>
  );
}

function Row({ label, children, strong }: { label: string; children: string; strong?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-4 ${strong ? "text-brand-700" : ""}`}>
      <dt className={strong ? "font-medium" : "text-muted"}>{label}</dt>
      <dd className="tabular-nums">{children}</dd>
    </div>
  );
}
function Block({ title, children, wide }: { title: string; children: string; wide?: boolean }) {
  return (
    <div className={wide ? "sm:col-span-2" : ""}>
      <h3 className="font-medium text-ink">{title}</h3>
      <p className="mt-1 whitespace-pre-line text-stone-600">{children}</p>
    </div>
  );
}
