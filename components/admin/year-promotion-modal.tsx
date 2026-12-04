"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarClock, LoaderCircle, RefreshCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { DateInput } from "@/components/ui/date-range-picker";
import { Input } from "@/components/ui/form-control";
import { Modal } from "@/components/ui/modal";
import { academicDataService } from "@/lib/assessment-api";
import { ApiError } from "@/lib/auth-api";
import type { AcademicYear, PromotionPlan, PromotionResult, YearPromotion } from "@/types/assessment";

const message = (cause: unknown, fallback: string) => (cause instanceof ApiError ? cause.message : fallback);
const moment = (value: string) => new Date(value).toLocaleString("vi-VN", { dateStyle: "short", timeStyle: "short" });
/** Value of a datetime-local input, in the browser's time zone. */
const localInput = (value: Date) => new Date(value.getTime() - value.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
const emptyPlan = (sourceYearId: string): PromotionPlan => ({ sourceYearId, name: "", startsAt: "", endsAt: "", terms: [{ startsAt: "", endsAt: "" }, { startsAt: "", endsAt: "" }] });

function ResultView({ result, done }: { result: PromotionResult; done: boolean }) {
  return <div className="rounded-xl border border-slate-200 p-3 text-sm">
    <p className="font-bold text-slate-900">
      {done ? "Đã chuyển" : "Sẽ chuyển"} {result.movedStudents} học sinh · {done ? "đã tạo" : "sẽ tạo"} {result.createdClasses} lớp · {result.graduatedStudents} học sinh khối cuối · {result.skippedStudents} học sinh không được chuyển
    </p>
    {result.yearExists && <p className="mt-1 text-xs text-amber-700">Dùng năm học {result.plan.name} đã có sẵn, giữ nguyên lịch của năm đó.</p>}
    <ul className="mt-2 max-h-56 space-y-1 overflow-y-auto border-t border-slate-100 pt-2 text-xs">
      {!result.classes.length && <li className="text-slate-500">Năm học này chưa có lớp.</li>}
      {result.classes.map((item, index) => <li key={`${item.fromName}-${index}`} className={item.action === "SKIP" ? "text-rose-700" : "text-slate-700"}>
        <b>{item.fromName}</b>
        {item.action === "PROMOTE" ? ` → ${item.toName}: ${item.moved} học sinh` : item.action === "GRADUATE" ? `: khối cuối, ${item.students} học sinh không xếp lớp mới` : `: bỏ qua ${item.students} học sinh (${item.reason})`}
        {item.alreadyPlaced > 0 && ` · ${item.alreadyPlaced} đã có lớp`}
        {item.inactive > 0 && ` · ${item.inactive} tài khoản ngừng hoạt động`}
      </li>)}
    </ul>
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
