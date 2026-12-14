import { Check, CheckCircle2, CircleHelp, X } from "lucide-react";
import { quizExplanation, quizExplanationText, quizOptionState, quizSelectionSummary, type QuizResultQuestion } from "@/lib/study-coach-quiz-result";

export function StudyCoachQuizResultQuestion({ question }: { question: QuizResultQuestion }) {
  const unanswered = question.selectedOptionIndexes.length === 0 && !question.textAnswer;
  const label = unanswered ? "Chưa trả lời" : question.isCorrect ? "Trả lời đúng" : "Chưa đúng";
  const StatusIcon = question.isCorrect ? CheckCircle2 : CircleHelp;
  const summary = quizSelectionSummary(question);
  const sources = (question.sourceReferences ?? []).map((source) => ({ ...source, section: quizExplanationText(source.section ?? "") })).filter((source) =>
    (Number.isInteger(source.pageNumber) && (source.pageNumber ?? 0) > 0) || source.section?.trim() || source.excerpt?.trim(),
  );

  return <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="text-sm font-black text-slate-700">Câu {question.order}</h3>
      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ${question.isCorrect ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}><StatusIcon aria-hidden="true" className="size-3.5 shrink-0" />{label}</span>
    </div>
    <p className="mt-3 whitespace-pre-wrap break-words font-semibold leading-7 text-slate-900">{question.content}</p>
    {question.type === "FILL_BLANK" ? <div className="mt-3 space-y-2 text-sm leading-6">
      <p className="break-words">Bạn trả lời: <strong>{question.textAnswer || "Chưa trả lời"}</strong></p>
      <p className="break-words text-emerald-800">Đáp án đúng: <strong>{question.correctAnswers.join(" / ")}</strong></p>
    </div> : <ul aria-label="Các phương án và kết quả" className="mt-3 space-y-2">
      {question.options.map((option, index) => {
        const { selected, correct, label: optionLabel } = quizOptionState(question, index);
        const Icon = correct ? Check : X;
        return <li key={option.id} className={`min-w-0 rounded-xl border p-3 text-sm ${correct ? "border-emerald-200 bg-emerald-50 text-emerald-900" : selected ? "border-rose-200 bg-rose-50 text-rose-900" : "border-slate-200 text-slate-600"}`}>
          <div className="flex items-start gap-2"><strong className="shrink-0 leading-6">{option.label}.</strong><span className="min-w-0 whitespace-pre-wrap break-words leading-6">{option.text}</span></div>
          {optionLabel ? <span className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-bold"><Icon aria-hidden="true" className="size-3.5 shrink-0" />{optionLabel}</span> : null}
        </li>;
      })}
    </ul>}
    {summary ? <p className="mt-3 text-sm leading-6 text-slate-600">{summary}</p> : null}
    <section aria-label="Giải thích đáp án" className="mt-4 rounded-xl bg-slate-50 p-3 sm:p-4">
      <h4 className="text-sm font-bold text-slate-900">Giải thích đáp án</h4>
      <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-7 text-slate-700">{quizExplanation(question)}</p>
    </section>
    {sources.length ? <section aria-label="Nguồn kiến thức" className="mt-4 border-t border-slate-100 pt-4">
      <h4 className="text-sm font-bold text-slate-800">Nguồn kiến thức</h4>
      <ul className="mt-2 space-y-3">{sources.map((source, index) => {
        const page = Number.isInteger(source.pageNumber) && (source.pageNumber ?? 0) > 0 ? source.pageNumber : null;
        const section = source.section;
        return <li key={index} className="min-w-0 text-sm leading-6 text-slate-600">
          {page || section ? <p className="break-words font-semibold">{[page ? `Trang ${page}` : "", section].filter(Boolean).join(" · ")}</p> : null}
          {source.excerpt?.trim() ? <blockquote className="mt-1 whitespace-pre-wrap break-words border-l-2 border-slate-200 pl-3">{source.excerpt}</blockquote> : null}
        </li>;
      })}</ul>
    </section> : null}
  </article>;
}
