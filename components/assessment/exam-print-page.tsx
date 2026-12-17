"use client";

import { useEffect, useMemo, useState } from "react";
import { Printer } from "lucide-react";
import { AssessmentShell, ErrorPanel, LoadingPanel } from "@/components/assessment/assessment-shell";
import { ExamPaper } from "@/components/assessment/exam-paper";
import { Button } from "@/components/ui/button";
import { DateInput } from "@/components/ui/date-input";
import { Checkbox, CustomSelect, Input } from "@/components/ui/form-control";
import { examService, questionBankService } from "@/lib/assessment-api";
import { buildPaper, paperQuestionsFromExam, type PaperQuestion } from "@/lib/exam-paper";
import { loadPrintDraft } from "@/lib/exam-print-draft";
import { toVietnameseSubjectName } from "@/lib/subject-localization";
import { useTenant } from "@/context/tenant-context";
import { prepareQuestionImageForPrint } from "@/lib/print-question-image";
import { defaultExamPrintConfig, examPrintMeta, examPrintTemplateService, validExamPrintConfig, type ExamPrintTemplate, type ExamPrintTemplateConfig, type SchoolNameMode } from "@/lib/exam-print-templates";

type Loaded = { title: string; subjectName: string; minutes: number; startsAt?: string; questions: PaperQuestion[] };

/** Print preview of a THPT-format paper from an exam (examId) or from a fresh AI set (session hand-off). */
export function ExamPrintPage({ examId }: { examId?: string }) {
  const tenant = useTenant();
  const [data, setData] = useState<Loaded | null>(null);
  const [error, setError] = useState("");
  const [printing, setPrinting] = useState(false);
  const [printError, setPrintError] = useState("");
  const [versionCount, setVersionCount] = useState(1);
  const [showSheet, setShowSheet] = useState(true);
  const [showKey, setShowKey] = useState(true);
  const [templates, setTemplates] = useState<ExamPrintTemplate[]>([]);
  const [templateId, setTemplateId] = useState("");
  const [config, setConfig] = useState<ExamPrintTemplateConfig>(defaultExamPrintConfig);
  const [adjusting, setAdjusting] = useState(false);

  useEffect(() => {
    let active = true;
    setData(null); setError(""); setPrintError("");
    async function load(): Promise<Loaded> {
      if (examId) {
        const exam = await examService.getExamById(examId);
        const questions = paperQuestionsFromExam(exam.questions);
        return { title: exam.title, subjectName: toVietnameseSubjectName(exam.subjectName), minutes: exam.settings.durationMinutes, startsAt: exam.settings.startsAt, questions };
      }
      const draft = loadPrintDraft();
      if (!draft) throw new Error("Không còn dữ liệu bộ đề để in. Hãy mở lại từ trang tạo bộ đề AI.");
      const questions = await Promise.all(
        draft.items.map(async (item) => {
          const q = await questionBankService.getQuestionById(item.questionId);
          const imageUrl = q.imageEnabled ? (await questionBankService.getQuestionImage(q.id)).url : null;
          if (q.imageEnabled && !imageUrl) throw new Error("Không tải được ảnh câu hỏi. Vui lòng tải lại trước khi in.");
          return { id: q.id, type: q.type, content: q.content, options: q.options, correctOptionIds: q.correctOptionIds, explanation: q.explanation, imageEnabled: q.imageEnabled, imageUrl, points: item.points } satisfies PaperQuestion;
        }),
      );
      if (!questions.length) throw new Error("Bộ đề chưa có câu hỏi để in.");
      return { title: draft.title, subjectName: draft.subjectName, minutes: draft.minutes, questions };
    }
    Promise.all([load(), examPrintTemplateService.list()])
      .then(async ([value, templateItems]) => {
        const images = new Map<string, Promise<string>>();
        const questions = await Promise.all(value.questions.map(async (question) => {
          if (!question.imageEnabled || !question.imageUrl) return question;
          if (!images.has(question.imageUrl)) images.set(question.imageUrl, prepareQuestionImageForPrint(question.imageUrl));
          return { ...question, imageUrl: await images.get(question.imageUrl) };
        }));
        if (active) {
          setData({ ...value, questions }); setTemplates(templateItems);
          const selected = templateItems.find(item => item.isDefault) ?? templateItems[0];
          setTemplateId(selected?.id ?? ""); setConfig(selected?.config ?? defaultExamPrintConfig);
          setShowSheet(selected?.config.showAnswerSheet ?? true); setShowKey(selected?.config.showAnswerKey ?? true);
        }
      })
      .catch((cause) => active && setError(cause instanceof Error ? cause.message : "Không tải được đề để in"));
    return () => {
      active = false;
    };
  }, [examId]);

  async function print() {
    if (printing || !validExamPrintConfig(config)) return;
    setPrinting(true); setPrintError("");
    try {
      await document.fonts.ready;
      await Promise.all(Array.from(document.querySelectorAll<HTMLImageElement>(".print-paper img")).map((image) => image.decode()));
      window.print();
    } catch {
      setPrintError("Chưa tải được đầy đủ ảnh hoặc phông chữ. Vui lòng tải lại trang trước khi in.");
    } finally { setPrinting(false); }
  }

  const versions = useMemo(() => (data ? buildPaper(data.questions, versionCount) : []), [data, versionCount]);
  function selectTemplate(id: string) {
    const template = templates.find(item => item.id === id);
    const next = template?.config ?? defaultExamPrintConfig;
    setTemplateId(id); setConfig(next); setShowSheet(next.showAnswerSheet); setShowKey(next.showAnswerKey);
  }
  function update<K extends keyof ExamPrintTemplateConfig>(key: K, value: ExamPrintTemplateConfig[K]) { setConfig(current => ({ ...current, [key]: value })); }
  const meta = data ? examPrintMeta(config, data, tenant?.branding.displayName || tenant?.name || "", tenant?.branding.timezone) : null;

  if (error) return <AssessmentShell><ErrorPanel message={error} /></AssessmentShell>;
  if (!data) return <AssessmentShell><LoadingPanel /></AssessmentShell>;
  return (
    <AssessmentShell>
      <div className="space-y-5">
        <form onSubmit={event => { event.preventDefault(); void print(); }} className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 print:hidden">
          <div className="flex flex-wrap items-end gap-4">
          <div className="min-w-56 flex-1">
            <CustomSelect label="Mẫu đề của trường" value={templateId} options={templates.length ? templates.map(item => ({ value: item.id, label: `${item.name}${item.isDefault ? " · Mặc định" : ""}` })) : [{ value: "", label: "Mẫu đề chung" }]} onValueChange={selectTemplate} />
          </div>
          <div className="min-w-48">
            <CustomSelect
              label="Số mã đề"
              value={String(versionCount)}
              options={[1, 2, 3, 4].map((n) => ({ value: String(n), label: n === 1 ? "1 mã đề (giữ nguyên thứ tự)" : `${n} mã đề (đảo câu và đáp án)` }))}
              onValueChange={(value) => setVersionCount(Number(value))}
            />
          </div>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-700"><Checkbox checked={showSheet} onChange={(event) => setShowSheet(event.target.checked)} /> Kèm phiếu trả lời</label>
          <label className="flex items-center gap-2 text-sm font-semibold text-slate-700"><Checkbox checked={showKey} onChange={(event) => setShowKey(event.target.checked)} /> Kèm đáp án và hướng dẫn giải</label>
          <Button variant="outline" onClick={() => setAdjusting(value => !value)} aria-expanded={adjusting}>{adjusting ? "Thu gọn" : "Chỉnh thông tin bản in"}</Button>
          <Button type="submit" className="ml-auto" disabled={printing || !validExamPrintConfig(config)}><Printer className="size-4" /> {printing ? "Đang chuẩn bị bản in…" : "In đề / Lưu PDF"}</Button>
          </div>
          {adjusting && meta ? <fieldset disabled={printing} className="grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 xl:grid-cols-3">
            <Input label="Tiêu đề bản in" value={config.title} maxLength={200} placeholder={data.title} onChange={e => update("title", e.target.value)} />
            <CustomSelect label="Tên trường" value={config.schoolMode} options={[{ value: "CURRENT", label: "Tên trường hiện tại" }, { value: "HIDDEN", label: "Không hiển thị tên trường" }, { value: "CUSTOM", label: "Tên tùy chỉnh" }]} onValueChange={value => update("schoolMode", value as SchoolNameMode)} />
            {config.schoolMode === "CUSTOM" ? <Input label="Tên trường tùy chỉnh" required maxLength={200} value={config.customSchoolName} onChange={e => update("customSchoolName", e.target.value)} /> : null}
            <DateInput label="Ngày kiểm tra trên bản in" type="date" value={config.dateMode === "HIDDEN" ? "" : config.dateMode === "CUSTOM" ? config.customDate : meta.examDate?.split("/").reverse().join("-") || ""} onChange={e => setConfig(current => ({ ...current, dateMode: e.target.value ? "CUSTOM" : "HIDDEN", customDate: e.target.value }))} />
            <DateInput label="Giờ bắt đầu trên bản in" type="time" value={meta.examTime ?? ""} onChange={e => setConfig(current => ({ ...current, timeMode: e.target.value ? "CUSTOM" : "HIDDEN", customTime: e.target.value }))} />
            <Input label="Thời lượng trên bản in (phút)" type="number" min={1} max={1440} required value={config.durationMinutes || data.minutes} onChange={e => update("durationMinutes", Number(e.target.value))} />
            <p className="text-xs text-slate-500 sm:col-span-2 xl:col-span-3">Chỉ thay đổi bản in hiện tại; lịch làm bài online và mẫu dùng chung không thay đổi. Xóa ngày hoặc giờ để ẩn thông tin đó.</p>
          </fieldset> : null}
          {printError ? <p role="alert" className="w-full text-sm text-rose-700">{printError}</p> : null}
          <p className="w-full text-xs text-slate-500">Mẹo: khi in, bỏ chọn &ldquo;Đầu trang và chân trang&rdquo; và chọn khổ A4. Trang đáp án nên chỉ giáo viên giữ.</p>
        </form>
        {meta ? <ExamPaper versions={versions} meta={meta} showKey={showKey} showSheet={showSheet} /> : null}
      </div>
    </AssessmentShell>
  );
}
