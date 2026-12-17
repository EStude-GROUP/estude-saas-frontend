"use client";

import { useEffect, useMemo, useState } from "react";
import { Printer } from "lucide-react";
import { AssessmentShell, ErrorPanel, LoadingPanel } from "@/components/assessment/assessment-shell";
import { ExamPaper } from "@/components/assessment/exam-paper";
import { Button } from "@/components/ui/button";
import { Checkbox, CustomSelect } from "@/components/ui/form-control";
import { examService, questionBankService } from "@/lib/assessment-api";
import { buildPaper, paperQuestionsFromExam, type PaperQuestion } from "@/lib/exam-paper";
import { loadPrintDraft } from "@/lib/exam-print-draft";
import { toVietnameseSubjectName } from "@/lib/subject-localization";
import { useTenant } from "@/context/tenant-context";
import { prepareQuestionImageForPrint } from "@/lib/print-question-image";

type Loaded = { title: string; subjectName: string; minutes: number; questions: PaperQuestion[] };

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

  useEffect(() => {
    let active = true;
    setData(null); setError(""); setPrintError("");
    async function load(): Promise<Loaded> {
      if (examId) {
        const exam = await examService.getExamById(examId);
        const questions = paperQuestionsFromExam(exam.questions);
        return { title: exam.title, subjectName: toVietnameseSubjectName(exam.subjectName), minutes: exam.settings.durationMinutes, questions };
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
    load()
      .then(async (value) => {
        const images = new Map<string, Promise<string>>();
        const questions = await Promise.all(value.questions.map(async (question) => {
          if (!question.imageEnabled || !question.imageUrl) return question;
          if (!images.has(question.imageUrl)) images.set(question.imageUrl, prepareQuestionImageForPrint(question.imageUrl));
          return { ...question, imageUrl: await images.get(question.imageUrl) };
        }));
        if (active) setData({ ...value, questions });
      })
      .catch((cause) => active && setError(cause instanceof Error ? cause.message : "Không tải được đề để in"));
    return () => {
      active = false;
    };
  }, [examId]);

  async function print() {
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

  if (error) return <AssessmentShell><ErrorPanel message={error} /></AssessmentShell>;
  if (!data) return <AssessmentShell><LoadingPanel /></AssessmentShell>;
  return (
    <AssessmentShell>
      <div className="space-y-5">
        <div className="flex flex-wrap items-end gap-4 rounded-2xl border border-slate-200 bg-white p-4 print:hidden">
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
          <Button className="ml-auto" disabled={printing} onClick={() => void print()}><Printer className="size-4" /> {printing ? "Đang chuẩn bị bản in…" : "In đề / Lưu PDF"}</Button>
          {printError ? <p role="alert" className="w-full text-sm text-rose-700">{printError}</p> : null}
          <p className="w-full text-xs text-slate-500">Mẹo: khi in, bỏ chọn &ldquo;Đầu trang và chân trang&rdquo; và chọn khổ A4. Trang đáp án nên chỉ giáo viên giữ.</p>
        </div>
        <ExamPaper versions={versions} meta={{ title: data.title, subjectName: data.subjectName, minutes: data.minutes, schoolName: tenant?.branding.displayName || tenant?.name }} showKey={showKey} showSheet={showSheet} />
      </div>
    </AssessmentShell>
  );
}
