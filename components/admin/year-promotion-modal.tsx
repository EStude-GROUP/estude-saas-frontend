"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { ArrowRight, CalendarClock, LoaderCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { DateInput } from "@/components/ui/date-range-picker";
import { Input } from "@/components/ui/form-control";
import { Modal } from "@/components/ui/modal";
import { academicDataService } from "@/lib/assessment-api";
import { ApiError } from "@/lib/auth-api";
import type { AcademicYear, PromotionClass, PromotionPlan, PromotionResult, YearPromotion } from "@/types/assessment";

const message = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);
const moment = (value: string) => new Date(value).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });
/** Value of a datetime-local input, in the browser's time zone. */
const localInput = (value: Date) => new Date(value.getTime() - value.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const emptyPlan = (sourceYearId: string): PromotionPlan => ({ sourceYearId, name: "", startsAt: "", endsAt: "", terms: [{ startsAt: "", endsAt: "" }, { startsAt: "", endsAt: "" }] });

function Stat({ value, label, tone = "text-slate-900" }: { value: number; label: string; tone?: string }) {
  return <div className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2.5">
    <p className={`text-2xl font-extrabold tabular-nums leading-7 ${tone}`}>{value.toLocaleString("vi-VN")}</p>
    <p className="mt-0.5 text-xs text-slate-500">{label}</p>
  </div>;
}

function Group({ title, items, detail }: { title: string; items: PromotionClass[]; detail: (item: PromotionClass) => ReactNode }) {
  if (!items.length) return null;
  return <section aria-label={title}>
    <h4 className="mb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">{title} · {items.length} lớp</h4>
    <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white">
      {items.map((item, index) => <li key={`${item.fromName}-${index}`} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-3 py-2 text-sm">
        {detail(item)}
        {(item.alreadyPlaced > 0 || item.inactive > 0) && <p className="w-full text-xs text-amber-700">
          {[item.alreadyPlaced > 0 && `${item.alreadyPlaced} học sinh đã có lớp`, item.inactive > 0 && `${item.inactive} tài khoản ngừng hoạt động`].filter(Boolean).join(" · ")}
        </p>}
      </li>)}
    </ul>
  </section>;
}

function ResultView({ result, done }: { result: PromotionResult; done: boolean }) {
  const of = (action: PromotionClass["action"]) => result.classes.filter((item) => item.action === action);
  const count = (value: number) => <span className="shrink-0 tabular-nums text-slate-600">{value} học sinh</span>;
  const name = (value: string) => <b className="min-w-14 text-slate-900">{value}</b>;
  return <div className="space-y-3">
    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
      <Stat value={result.movedStudents} label={done ? "Học sinh đã chuyển" : "Học sinh sẽ chuyển"} tone="text-brand-700" />
      <Stat value={result.createdClasses} label={done ? "Lớp đã tạo" : "Lớp sẽ tạo"} />
      <Stat value={result.graduatedStudents} label="Học sinh khối cuối" />
      <Stat value={result.skippedStudents} label="Không được chuyển" tone={result.skippedStudents ? "text-rose-600" : "text-slate-400"} />
    </div>
    {result.yearExists && <p className="rounded-xl bg-amber-50 p-3 text-xs text-amber-800">Dùng năm học {result.plan.name} đã có sẵn, giữ nguyên lịch của năm đó.</p>}
    {!result.classes.length && <p className="text-sm text-slate-500">Năm học này chưa có lớp.</p>}
    <Group title="Không được chuyển" items={of("SKIP")} detail={(item) => <>
      <span className="flex min-w-0 items-center gap-2">{name(item.fromName)}<span className="text-rose-700">{item.reason}</span></span>
      {count(item.students)}
    </>} />
    <Group title="Lên lớp" items={of("PROMOTE")} detail={(item) => <>
      <span className="flex items-center gap-2">{name(item.fromName)}<ArrowRight aria-label="sang" className="size-4 text-slate-400" /><b className="text-brand-700">{item.toName}</b></span>
      {count(item.moved)}
    </>} />
    <Group title="Khối cuối, không xếp lớp mới" items={of("GRADUATE")} detail={(item) => <>
      {name(item.fromName)}
      {count(item.students)}
    </>} />
  </div>;
}

/** Schedules the automatic move of one year's students to the next year. */
export function YearPromotionModal({ year, onClose }: { year: AcademicYear; onClose: () => void }) {
  const [loading, setLoading] = useState(true);
  const [current, setCurrent] = useState<YearPromotion | null>(null);
  const [plan, setPlan] = useState<PromotionPlan>(() => emptyPlan(year.id));
  const [runAt, setRunAt] = useState("");
  const [preview, setPreview] = useState<PromotionResult | null>(null);
  const [confirming, setConfirming] = useState<"schedule" | "cancel" | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const sequence = useRef(0);

  const check = useCallback(async (next: Partial<PromotionPlan> & { sourceYearId: string }) => {
    const request = ++sequence.current;
    setBusy(true); setError(""); setPreview(null);
    try {
      const result = await academicDataService.previewYearPromotion(next);
      if (request !== sequence.current) return;
      setPreview(result); setPlan(result.plan);
    } catch (cause) {
      if (request === sequence.current) setError(message(cause, "Không xem trước được việc lên lớp"));
    } finally { if (request === sequence.current) setBusy(false); }
  }, []);

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const latest = (await academicDataService.getYearPromotions()).find((item) => item.sourceYearId === year.id) ?? null;
      setCurrent(latest);
      if (latest?.status !== "COMPLETED") {
        const scheduled = latest?.status === "SCHEDULED" ? latest : null;
        setRunAt(scheduled ? localInput(new Date(scheduled.runAt)) : "");
        if (latest) setPlan(latest.plan);
        await check(latest ? latest.plan : { sourceYearId: year.id });
      }
    } catch (cause) { setError(message(cause, "Không tải được lịch lên lớp")); }
    finally { setLoading(false); }
  }, [year.id, check]);

  useEffect(() => { void load(); }, [load]);

  /** Any edit needs a new preview before it can be scheduled. */
  const edit = (next: Partial<PromotionPlan>) => { sequence.current++; setBusy(false); setPreview(null); setNotice(""); setPlan((value) => ({ ...value, ...next })); };
  const editTerm = (index: number, next: Partial<PromotionPlan["terms"][number]>) => edit({ terms: plan.terms.map((term, i) => (i === index ? { ...term, ...next } : term)) });

  async function run(action: () => Promise<unknown>, done: string) {
    setBusy(true); setError(""); setNotice("");
    try { await action(); setConfirming(null); await load(); setNotice(done); }
    catch (cause) { setConfirming(null); setError(message(cause, "Không thực hiện được")); }
    finally { setBusy(false); }
  }

  const completed = current?.status === "COMPLETED";
  const scheduled = current?.status === "SCHEDULED";

  return <>
    <Modal open title={`Lên lớp · ${year.name}`} description="Đến giờ hẹn, hệ thống tạo năm học và học kỳ mới, tạo lớp và chuyển toàn bộ học sinh lên một khối. Không xét điểm hay lưu ban." width="max-w-3xl" bodyClassName="max-h-[72vh] overflow-y-auto" onClose={() => { if (!busy) onClose(); }} footer={<>
      <Button variant="outline" disabled={busy} onClick={onClose}>Đóng</Button>
      {!completed && <>
        {scheduled && <Button permission="classes.assign" variant="outline" disabled={busy} onClick={() => setConfirming("cancel")}>Hủy lịch</Button>}
        <Button permission="classes.assign" variant="secondary" disabled={busy || loading} onClick={() => void check(plan)}><RefreshCw className="size-4" />Xem trước</Button>
        <Button permission="classes.assign" disabled={busy || loading || !preview || !runAt} onClick={() => setConfirming("schedule")}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <CalendarClock className="size-4" />}{scheduled ? "Đổi lịch" : "Hẹn giờ"}</Button>
      </>}
    </>}>
      <div className="space-y-4">
        {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
        {notice && <p role="status" className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">{notice}</p>}
        {loading && <p className="text-sm text-slate-500">Đang tải...</p>}
        {scheduled && <p className="rounded-xl bg-blue-50 p-3 text-sm text-blue-800">Đã hẹn chạy lúc <b>{moment(current.runAt)}</b>. Danh sách học sinh được tính tại thời điểm chạy.</p>}
        {current?.status === "FAILED" && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">Lần chạy trước thất bại, chưa có gì thay đổi: {current.errorMessage}</p>}
        {completed && <>
          <p className="rounded-xl bg-emerald-50 p-3 text-sm text-emerald-800">Đã lên lớp sang năm học {current.result?.plan.name}{current.finishedAt ? ` lúc ${moment(current.finishedAt)}` : ""}. Mỗi năm học chỉ lên lớp một lần.</p>
          {current.result && <ResultView result={current.result} done />}
        </>}
        {!completed && !loading && <>
          <fieldset disabled={busy} className="grid gap-3">
            <Input label="Tên năm học mới" value={plan.name} onChange={(event) => edit({ name: event.target.value })} />
            <div className="grid gap-3 sm:grid-cols-2">
              <DateInput label="Ngày bắt đầu năm" type="date" value={plan.startsAt} onChange={(event) => edit({ startsAt: event.target.value })} />
              <DateInput label="Ngày kết thúc năm" type="date" value={plan.endsAt} onChange={(event) => edit({ endsAt: event.target.value })} />
              {plan.terms.map((term, index) => [
                <DateInput key={`start-${index}`} label={`Bắt đầu học kỳ ${index + 1}`} type="date" value={term.startsAt} onChange={(event) => editTerm(index, { startsAt: event.target.value })} />,
                <DateInput key={`end-${index}`} label={`Kết thúc học kỳ ${index + 1}`} type="date" value={term.endsAt} onChange={(event) => editTerm(index, { endsAt: event.target.value })} />,
              ])}
            </div>
            <DateInput label="Thời điểm chạy" type="datetime-local" value={runAt} onChange={(event) => { setNotice(""); setRunAt(event.target.value); }} />
          </fieldset>
          {preview && !runAt && <p className="text-xs text-slate-500">Chọn thời điểm chạy để bật nút “Hẹn giờ”.</p>}
          {preview ? <ResultView result={preview} done={false} /> : !busy && <p className="text-sm text-slate-500">Bấm “Xem trước” để kiểm tra trước khi hẹn giờ.</p>}
        </>}
      </div>
    </Modal>
    <ConfirmationDialog layerClassName="z-[110]" open={confirming !== null} title={confirming === "cancel" ? "Hủy lịch lên lớp" : "Hẹn giờ lên lớp"} onClose={() => setConfirming(null)} loading={busy} confirmVariant={confirming === "cancel" ? "danger" : "primary"} confirmLabel={confirming === "cancel" ? "Hủy lịch" : "Xác nhận hẹn giờ"} onConfirm={() => {
      if (confirming === "cancel" && current) void run(() => academicDataService.cancelYearPromotion(current.id), "Đã hủy lịch lên lớp.");
      if (confirming === "schedule") void run(() => academicDataService.scheduleYearPromotion({ ...plan, runAt: new Date(runAt).toISOString() }), "Đã hẹn giờ lên lớp.");
    }}>
      {confirming === "cancel"
        ? <p>Hủy lịch đang chờ của năm học <b>{year.name}</b>?</p>
        : <p>Lúc <b>{runAt ? moment(runAt) : ""}</b>, toàn bộ học sinh của <b>{year.name}</b> sẽ được chuyển sang <b>{plan.name}</b>. Sau khi chạy không thể hoàn tác tự động.</p>}
    </ConfirmationDialog>
  </>;
}
