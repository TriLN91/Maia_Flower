import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Link, useParams } from "react-router";
import { ApiError } from "../../api/client";
import { eventsApi, type InquiryStatus, type QuotationPublic } from "../../api/events";
import { CheckIcon, LeafIcon } from "../../components/icons";
import { QuotationDocument } from "../../components/QuotationDocument";
import { BtnArrow, Button, Empty, ErrorBox, Loading, btnCls } from "../../components/ui";
import { friendlyError } from "../../lib/errors";
import { dateTime, money } from "../../lib/format";
import { useTitle } from "../../lib/title";

function BadLink({ error, retry, what }: { error: unknown; retry: () => void; what: string }) {
  if (error instanceof ApiError && (error.status === 404 || error.status === 422)) {
    return (
      <Empty icon={<LeafIcon />} title="Link không hợp lệ">
        <p>Không tìm thấy {what} theo link này. Bạn kiểm tra lại link shop gửi, hoặc liên hệ shop để được gửi lại.</p>
        <Link to="/dich-vu-su-kien" className={btnCls("secondary", "mt-6")}>Dịch vụ sự kiện</Link>
      </Empty>
    );
  }
  return <ErrorBox message={friendlyError(error)} onRetry={retry} />;
}

// ---------------------------------------------------------------- Theo dõi yêu cầu
const INQ_PUBLIC: Record<InquiryStatus, { label: string; text: string; step: number }> = {
  new: { label: "Đã nhận", text: "Shop đã nhận yêu cầu và sẽ liên hệ bạn sớm.", step: 0 },
  contacted: { label: "Đang tư vấn", text: "Shop đã liên hệ và đang trao đổi với bạn.", step: 1 },
  consultation: { label: "Đang tư vấn", text: "Shop đang tư vấn phương án cho sự kiện của bạn.", step: 1 },
  negotiation: { label: "Đang trao đổi báo giá", text: "Shop và bạn đang trao đổi để chỉnh báo giá.", step: 2 },
  quotation_sent: { label: "Đã gửi báo giá", text: "Shop đã gửi báo giá. Bạn mở link báo giá shop gửi để xem và trả lời.", step: 2 },
  confirmed: { label: "Đã chốt", text: "Sự kiện đã được xác nhận. Shop đang chuẩn bị.", step: 3 },
  completed: { label: "Hoàn thành", text: "Sự kiện đã hoàn thành. Cảm ơn bạn đã chọn Maia!", step: 4 },
  rejected: { label: "Shop chưa nhận được", text: "Rất tiếc, shop không nhận được lịch này. Bạn có thể gửi yêu cầu cho ngày khác.", step: -1 },
  cancelled: { label: "Đã hủy", text: "Yêu cầu đã được hủy.", step: -1 },
  archived: { label: "Đã đóng", text: "Yêu cầu đã đóng.", step: -1 },
};
const STEPS = ["Đã nhận", "Tư vấn", "Báo giá", "Đã chốt", "Hoàn thành"];

export function InquiryTrackPage() {
  const { token = "" } = useParams();
  const q = useQuery({ queryKey: ["pub-inquiry", token], queryFn: () => eventsApi.trackInquiry(token) });
  useTitle(q.data ? `Yêu cầu ${q.data.code}` : "Theo dõi yêu cầu");
  if (q.isPending) return <Loading />;
  if (q.error) return <BadLink error={q.error} retry={() => q.refetch()} what="yêu cầu" />;
  const r = q.data;
  const st = INQ_PUBLIC[r.status];
  return (
    <div className="mx-auto max-w-2xl space-y-8">
      <header className="space-y-2">
        <p className="eyebrow">Yêu cầu tư vấn · {r.code}</p>
        <h1 className="display text-4xl text-ink">{st.label}</h1>
        <p className="text-muted">{st.text}</p>
      </header>
      {st.step >= 0 && (
        <ol className="grid grid-cols-5 gap-1.5" aria-label="Tiến trình">
          {STEPS.map((s, i) => (
            <li key={s}>
              <div className={`h-1.5 rounded-full ${i <= st.step ? "bg-brand-700" : "bg-stone-200"}`} />
              <p className={`mt-1.5 text-xs ${i === st.step ? "font-medium text-ink" : "text-muted"}`} aria-current={i === st.step ? "step" : undefined}>{s}</p>
            </li>
          ))}
        </ol>
      )}
      <dl className="panel grid gap-4 p-5 sm:grid-cols-2">
        <div><dt className="text-xs text-muted">Người gửi</dt><dd className="text-ink">{r.customer_name}</dd></div>
        <div><dt className="text-xs text-muted">Gửi lúc</dt><dd className="text-ink">{dateTime(r.created_at)}</dd></div>
        <div><dt className="text-xs text-muted">Loại sự kiện</dt><dd className="text-ink">{r.category?.name ?? "—"}</dd></div>
        <div><dt className="text-xs text-muted">Ngày sự kiện</dt><dd className="text-ink">{r.event_date ? new Date(`${r.event_date}T00:00:00`).toLocaleDateString("vi-VN") : "—"}</dd></div>
        {r.venue_name && <div className="sm:col-span-2"><dt className="text-xs text-muted">Địa điểm</dt><dd className="text-ink">{r.venue_name}</dd></div>}
      </dl>
      <Link to="/dich-vu-su-kien" className="inline-flex min-h-11 items-center text-sm text-muted underline-offset-4 hover:text-ink hover:underline">← Dịch vụ sự kiện</Link>
    </div>
  );
}

// ---------------------------------------------------------------- Báo giá cho khách
const QUOTE_STATE: Partial<Record<QuotationPublic["status"], { title: string; text: string; tone: string }>> = {
  accepted: { title: "Bạn đã chấp nhận báo giá", text: "Shop sẽ liên hệ để xác nhận lịch và hướng dẫn đặt cọc.", tone: "border-sage-200 bg-sage-50 text-sage-800" },
  rejected: { title: "Bạn đã từ chối báo giá", text: "Nếu muốn điều chỉnh, bạn liên hệ shop để nhận bản báo giá mới.", tone: "border-line bg-paper text-stone-700" },
  expired: { title: "Báo giá đã hết hạn", text: "Giá hoa thay đổi theo mùa, bạn liên hệ shop để nhận báo giá mới.", tone: "border-amber-200 bg-amber-50 text-amber-900" },
  revised: { title: "Báo giá này đã có bản mới", text: "Shop đã gửi phiên bản điều chỉnh. Bạn mở link mới nhất shop gửi để xem.", tone: "border-amber-200 bg-amber-50 text-amber-900" },
};

export function QuotationPublicPage() {
  const { token = "" } = useParams();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["pub-quotation", token], queryFn: () => eventsApi.quotation(token) });
  const [mode, setMode] = useState<"accept" | "reject" | null>(null);
  const [note, setNote] = useState("");
  const decide = useMutation({
    mutationFn: () => (mode === "accept" ? eventsApi.acceptQuotation(token, note.trim()) : eventsApi.rejectQuotation(token, note.trim())),
    onSuccess: (x) => { qc.setQueryData(["pub-quotation", token], x); setMode(null); window.scrollTo({ top: 0, behavior: "smooth" }); },
    // Link cũ / hết hạn trong lúc khách đang xem: tải lại để thấy trạng thái mới
    onError: (e) => { if (e instanceof ApiError && e.status === 409) qc.invalidateQueries({ queryKey: ["pub-quotation", token] }); },
  });
  useTitle(q.data ? `Báo giá ${q.data.number}` : "Báo giá");
  if (q.isPending) return <Loading text="Đang mở báo giá…" />;
  if (q.error) return <BadLink error={q.error} retry={() => q.refetch()} what="báo giá" />;
  const v = q.data;
  const state = QUOTE_STATE[v.status];

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <h1 className="sr-only">Báo giá {v.number} gửi {v.customer_name}</h1>
      {state && (
        <div role="status" className={`flex items-start gap-3 rounded-2xl border px-5 py-4 ${state.tone}`}>
          {v.status === "accepted" && <CheckIcon className="mt-0.5 size-5" />}
          <div>
            <p className="font-medium">{state.title}</p>
            <p className="text-sm opacity-90">{state.text}</p>
          </div>
        </div>
      )}
      <QuotationDocument number={v.number} v={v} lines={v.lines} />
      {v.can_respond ? (
        <section className="panel space-y-4 p-5 sm:p-6">
          <div>
            <h2 className="text-lg font-medium text-ink">Bạn đồng ý với báo giá này?</h2>
            <p className="mt-1 text-sm text-muted">
              Chấp nhận báo giá chưa phải là thanh toán. Shop sẽ liên hệ xác nhận lịch{v.deposit_amount > 0 ? ` và hướng dẫn đặt cọc ${money(v.deposit_amount)}` : ""}.
              {v.valid_until ? ` Báo giá có hiệu lực đến ${new Date(`${v.valid_until}T00:00:00`).toLocaleDateString("vi-VN")}.` : ""}
            </p>
          </div>
          {mode === null ? (
            <div className="flex flex-wrap gap-3">
              <Button onClick={() => setMode("accept")}>Chấp nhận báo giá <BtnArrow /></Button>
              <Button variant="secondary" onClick={() => setMode("reject")}>Không đồng ý</Button>
            </div>
          ) : (
            <form onSubmit={(e) => { e.preventDefault(); decide.mutate(); }} className="space-y-3">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-stone-700">{mode === "accept" ? "Lời nhắn cho shop (tùy chọn)" : "Lý do hoặc điều bạn muốn chỉnh (tùy chọn)"}</span>
                <textarea rows={3} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} className="field min-h-24 py-3" />
              </label>
              {decide.error && <ErrorBox message={friendlyError(decide.error)} />}
              <div className="flex flex-wrap gap-3">
                <Button type="submit" variant={mode === "accept" ? "primary" : "danger"} loading={decide.isPending}>
                  {mode === "accept" ? `Xác nhận chấp nhận · ${money(v.total)}` : "Xác nhận từ chối"}
                </Button>
                <Button type="button" variant="secondary" onClick={() => { setMode(null); decide.reset(); }} disabled={decide.isPending}>Quay lại</Button>
              </div>
            </form>
          )}
        </section>
      ) : !state && <p className="text-sm text-muted">Báo giá này hiện không nhận phản hồi trực tuyến. Bạn liên hệ shop nếu cần hỗ trợ.</p>}
      <p className="text-center text-xs text-muted">Link này dành riêng cho bạn. Đừng chia sẻ công khai.</p>
    </div>
  );
}
