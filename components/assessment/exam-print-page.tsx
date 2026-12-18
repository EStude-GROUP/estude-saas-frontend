"use client";

import { useEffect, useMemo, useState } from "react";
import { Check, Printer, SlidersHorizontal } from "lucide-react";
import { AssessmentShell, ErrorPanel, LoadingPanel } from "@/components/assessment/assessment-shell";
import { ExamPaper } from "@/components/assessment/exam-paper";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { CustomSelect, Input, Textarea } from "@/components/ui/form-control";
import { examService, questionBankService } from "@/lib/assessment-api";
import { buildPaper, paperQuestionsFromExam, type PaperQuestion } from "@/lib/exam-paper";
import { loadPrintDraft } from "@/lib/exam-print-draft";
import { toVietnameseSubjectName } from "@/lib/subject-localization";
import { useTenant } from "@/context/tenant-context";
import { prepareQuestionForPrint } from "@/lib/print-question-image";
import { defaultExamPrintConfig, examPrintMeta, validExamPrintConfig, type ExamPrintTemplateConfig } from "@/lib/exam-print-templates";

type Loaded = { title: string; subjectName: string; minutes: number; startsAt?: string; questions: PaperQuestion[] };

function PrintOption({ label, checked, onChange, disabled }: { label: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }) {
  return <Button variant="plain" type="button" aria-pressed={checked} disabled={disabled} onClick={() => onChange(!checked)} className={`flex min-h-10 items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 disabled:opacity-50 ${checked ? "border-brand-200 bg-brand-50 text-brand-700" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`}><span className={`grid size-4 shrink-0 place-items-center rounded border ${checked ? "border-brand-600 bg-brand-600 text-white" : "border-slate-300"}`}><Check className={`size-3 ${checked ? "" : "invisible"}`} /></span>{label}</Button>;
}

/** Local print options are independent of the school's reusable Admin templates. */
export function ExamPrintPage({ examId }: { examId?: string }) {
  const tenant = useTenant();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState("");
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState("");
  const [versionCount, setVersionCount] = useState(1);
  const [firstCode, setFirstCode] = useState(101);
  const [showSheet, setShowSheet] = useState(true);
  const [showKey, setShowKey] = useState(true);
  const [showTitle, setShowTitle] = useState(true);
  const [showSubject, setShowSubject] = useState(true);
  const [showDuration, setShowDuration] = useState(true);
  const [showFooter, setShowFooter] = useState(false);
  const [config, setConfig] = useState<ExamPrintTemplateConfig>({ ...defaultExamPrintConfig, dateMode: "HIDDEN" });

  useEffect(() => {
    let active = true;
    setData(null); setError(""); setPrintError("");
    async function load(): Promise<Loaded> {
      if (examId) {
        const exam = await examService.getExamById(examId);
        return { title: exam.title, subjectName: toVietnameseSubjectName(exam.subjectName), minutes: exam.settings.durationMinutes, startsAt: exam.settings.startsAt, questions: paperQuestionsFromExam(exam.questions) };
      }
      const draft = loadPrintDraft();
      if (!draft) throw new Error("Không còn dữ liệu bộ đề để in. Hãy mở lại từ trang tạo bộ đề AI.");
      if (active && draft.templateConfig) {
        let validTemplate = false;
        try { validTemplate = validExamPrintConfig(draft.templateConfig); } catch { /* Reject malformed browser storage. */ }
        if (!validTemplate) throw new Error("Mẫu đề đã lưu không hợp lệ. Hãy mở lại bộ đề để in.");
        setConfig(draft.templateConfig);
        setShowSheet(draft.templateConfig.showAnswerSheet);
        setShowKey(draft.templateConfig.showAnswerKey);
        setShowFooter(Boolean(draft.templateConfig.footerText));
      }
      const questions = await Promise.all(draft.items.map(async item => {
        const q = await questionBankService.getQuestionById(item.questionId);
        const imageUrl = q.imageEnabled ? (await questionBankService.getQuestionImage(q.id)).url : null;
        if (q.imageEnabled && !imageUrl) throw new Error("Không tải được ảnh câu hỏi. Vui lòng tải lại trước khi in.");
        return { id: q.id, type: q.type, content: q.content, options: q.options, correctOptionIds: q.correctOptionIds, explanation: q.explanation, imageEnabled: q.imageEnabled, imageLayout: q.imageLayout, imageUrl, points: item.points } satisfies PaperQuestion;
      }));
      if (!questions.length) throw new Error("Bộ đề chưa có câu hỏi để in.");
      return { title: draft.title, subjectName: draft.subjectName, minutes: draft.minutes, questions };
    }
    load().then(async value => {
      await document.fonts?.ready;
      const questions = await Promise.all(value.questions.map(prepareQuestionForPrint));
      if (active) setData({ ...value, questions });
    }).catch(cause => active && setError(cause instanceof Error ? cause.message : "Không tải được đề để in"));
    return () => { active = false; };
  }, [examId]);

  const valid = validExamPrintConfig({ ...config, durationMinutes: showDuration ? config.durationMinutes : 0 }) && (!config.showCode || Number.isInteger(firstCode) && firstCode >= 1 && firstCode + versionCount - 1 <= 9999);
  async function print() {
    if (printing || !valid) return;
    setPrinting(true); setPrintError("");
    try {
      await document.fonts.ready;
      await Promise.all(Array.from(document.querySelectorAll<HTMLImageElement>(".print-paper img")).map(image => image.decode()));
      window.print();
    } catch { setPrintError("Chưa tải được đầy đủ ảnh hoặc phông chữ. Vui lòng tải lại trang trước khi in."); }
    finally { setPrinting(false); }
  }

  const versions = useMemo(() => data ? buildPaper(data.questions, versionCount, Number.isInteger(firstCode) ? firstCode : 101) : [], [data, versionCount, firstCode]);
  function update<K extends keyof ExamPrintTemplateConfig>(key: K, value: ExamPrintTemplateConfig[K]) { setConfig(current => ({ ...current, [key]: value })); }
  const schoolName = tenant?.branding.displayName || tenant?.name || "";
  const meta = data ? { ...examPrintMeta(config, data, schoolName, tenant?.branding.timezone), showTitle, showSubject, showDuration, footerText: showFooter ? config.footerText : "" } : null;
  const fallback = data ? examPrintMeta({ ...config, dateMode: "EXAM", timeMode: "EXAM" }, { ...data, startsAt: data.startsAt || new Date().toISOString() }, schoolName, tenant?.branding.timezone) : null;

  if (error) return <AssessmentShell><ErrorPanel message={error} /></AssessmentShell>;
  if (!data || !meta) return <AssessmentShell><LoadingPanel /></AssessmentShell>;
  return <AssessmentShell>
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div><h1 className="text-lg font-bold text-slate-900">Chuẩn bị bản in</h1><p className="mt-1 text-sm text-slate-500">Tích thông tin muốn hiển thị và xem thay đổi ngay trên đề.</p></div>
        <Button onClick={() => void print()} disabled={printing || !valid}><Printer className="size-4" />{printing ? "Đang chuẩn bị…" : "In đề / Lưu PDF"}</Button>
      </div>
      {printError ? <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700 print:hidden">{printError}</p> : null}
      <div className="grid items-start gap-5 xl:grid-cols-[300px_minmax(0,1fr)]">
        <form onSubmit={event => { event.preventDefault(); void print(); }} className="min-w-0 rounded-xl border border-slate-200 bg-white shadow-card print:hidden">
          <fieldset disabled={printing} className="min-w-0 divide-y divide-slate-100">
            <section className="space-y-4 p-4">
              <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900"><SlidersHorizontal className="size-4 text-brand-600" />Thông tin trên đề</h2>
              <div className="grid grid-cols-2 gap-2">
                <PrintOption label="Tên trường" checked={config.schoolMode !== "HIDDEN"} onChange={v => update("schoolMode", v ? "CURRENT" : "HIDDEN")} />
                <PrintOption label="Loại kiểm tra" checked={showTitle} onChange={setShowTitle} />
                <PrintOption label="Môn học" checked={showSubject} onChange={setShowSubject} />
                <PrintOption label="Thời lượng" checked={showDuration} onChange={setShowDuration} />
                <PrintOption label="Ngày kiểm tra" checked={config.dateMode !== "HIDDEN"} onChange={v => setConfig(c => ({ ...c, dateMode: v ? "CUSTOM" : "HIDDEN", customDate: c.customDate || fallback?.examDate?.split("/").reverse().join("-") || "" }))} />
                <PrintOption label="Giờ bắt đầu" checked={config.timeMode !== "HIDDEN"} onChange={v => setConfig(c => ({ ...c, timeMode: v ? "CUSTOM" : "HIDDEN", customTime: c.customTime || fallback?.examTime || "08:00" }))} />
                <PrintOption label="Mã đề" checked={config.showCode} onChange={v => update("showCode", v)} />
                <PrintOption label="Thông tin HS" checked={config.showCandidateInfo} onChange={v => update("showCandidateInfo", v)} />
                <PrintOption label="Số câu / điểm" checked={config.showQuestionCount} onChange={v => update("showQuestionCount", v)} />
                <PrintOption label="Lưu ý cuối đề" checked={showFooter} onChange={setShowFooter} />
              </div>
              <div className="space-y-3">
                {config.schoolMode !== "HIDDEN" ? <div className="rounded-lg bg-slate-50 px-3 py-2 text-xs leading-5 text-slate-600">{schoolName || "Chưa có tên trường"}</div> : null}
                {showTitle ? <Input label="Loại kiểm tra / tiêu đề" value={config.title} maxLength={200} placeholder={data.title} onChange={e => update("title", e.target.value)} /> : null}
                {showSubject ? <Input label="Môn học trên đề" value={data.subjectName} readOnly /> : null}
                {showDuration ? <Input label="Thời gian làm bài (phút)" type="number" min={1} max={1440} required value={config.durationMinutes || data.minutes} onChange={e => update("durationMinutes", e.target.value === "" ? -1 : Number(e.target.value))} /> : null}
                {config.dateMode !== "HIDDEN" ? <DateInput label="Ngày kiểm tra trên đề" type="date" required value={config.customDate} onChange={e => update("customDate", e.target.value)} /> : null}
                {config.timeMode !== "HIDDEN" ? <DateInput label="Giờ bắt đầu trên đề" type="time" required value={config.customTime} onChange={e => update("customTime", e.target.value)} /> : null}
                {config.showCode ? <Input label="Mã đề bắt đầu" type="number" min={1} max={10000 - versionCount} required value={firstCode} onChange={e => setFirstCode(Number(e.target.value))} /> : null}
                {showFooter ? <Textarea label="Lưu ý cuối đề" rows={3} maxLength={1000} value={config.footerText} onChange={e => update("footerText", e.target.value)} /> : null}
              </div>
            </section>
            <section className="space-y-3 p-4">
              <h2 className="text-sm font-bold text-slate-900">Bản in và tài liệu kèm theo</h2>
              <CustomSelect label="Số phiên bản đề" value={String(versionCount)} options={[1, 2, 3, 4].map(n => ({ value: String(n), label: n === 1 ? "1 đề · giữ nguyên thứ tự" : `${n} đề · đảo câu và đáp án` }))} onValueChange={v => setVersionCount(Number(v))} />
              <CustomSelect label="Cỡ chữ" value={String(config.fontSize)} options={[12, 13, 14].map(n => ({ value: String(n), label: `Times New Roman · ${n} pt` }))} onValueChange={v => update("fontSize", Number(v))} />
              <div className="grid gap-2"><PrintOption label="Kèm phiếu trả lời" checked={showSheet} onChange={setShowSheet} /><PrintOption label="Kèm đáp án và hướng dẫn giải" checked={showKey} onChange={setShowKey} /></div>
              <p className="text-xs leading-5 text-slate-500">Khổ A4. Tắt đầu trang và chân trang của trình duyệt khi in.</p>
            </section>
          </fieldset>
        </form>
        <div className="min-w-0 space-y-3">
          <div className="flex items-center justify-between text-xs font-medium text-slate-500 print:hidden"><span>Bản xem trước</span><span>{data.questions.length} câu · {versionCount} phiên bản · A4</span></div>
          <ExamPaper versions={versions} meta={meta} showKey={showKey} showSheet={showSheet} />
        </div>
      </div>
    </div>
  </AssessmentShell>;
}
