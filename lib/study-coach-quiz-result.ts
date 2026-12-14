import type { StudyCoachQuizResult } from "@/types/study-coach";

export type QuizResultQuestion = StudyCoachQuizResult["questions"][number];

// Only remove explicit internal reference annotations. Keep page citations,
// numbers, quotations and subject-matter uses of words such as “chunk”.
const internalReference = /\b(?:chunk(?:[ _-]*(?:id|index))?|(?:material|document|embedding)[ _-]*id)\s*[:=#]?\s*(?:[0-9a-f]{8}-[0-9a-f-]{27,}|\d+|[a-z]+[_-][a-z0-9_-]+)(?![\w-])/gi;

export function quizExplanationText(value: string): string {
  const trimmed = value.trim();
  // A serialized payload is not an explanation. Never print it as prose.
  try {
    const parsed: unknown = JSON.parse(trimmed.replace(/^```(?:json)?\s*|\s*```$/gi, ""));
    if (parsed !== null && typeof parsed === "object") return "";
  } catch { /* Normal explanation text is not JSON. */ }
  return trimmed.replace(/\([^()]*\)|\[[^\[\]]*\]/g, (annotation) => {
    const body = annotation.slice(1, -1);
    const remaining = body.replace(internalReference, "");
    if (remaining === body) return annotation;
    const retained = remaining.replace(/^[\s,;|/]+|[\s,;|/]+$/g, "");
    return retained ? `${annotation[0]}${retained}${annotation.at(-1)}` : "";
  }).replace(internalReference, "").replace(/[\t ]{2,}/g, " ").replace(/ +([.,;:!?])/g, "$1").trim();
}

export function quizOptionState(question: QuizResultQuestion, index: number) {
  const selected = question.selectedOptionIndexes.includes(index);
  // Older saved results may lack indexes. Match the original text, never the
  // display copy, and do not recompute the server's question score.
  const correct = question.correctOptionIndexes?.includes(index)
    ?? question.correctAnswers.includes(question.options[index].text);
  return { selected, correct, label: correct ? selected ? "Bạn chọn đúng" : "Đáp án đúng" : selected ? "Bạn đã chọn" : "" };
}

export function quizSelectionSummary(question: QuizResultQuestion): string {
  if (question.type !== "MULTIPLE_CHOICE" || question.isCorrect || !question.selectedOptionIndexes.length) return "";
  const states = question.options.map((_, index) => quizOptionState(question, index));
  const missing = states.filter(({ selected, correct }) => correct && !selected).length;
  const extra = states.filter(({ selected, correct }) => selected && !correct).length;
  return [missing ? `Bạn còn thiếu ${missing} đáp án đúng.` : "", extra ? `Có ${extra} phương án bạn chọn chưa đúng.` : ""].filter(Boolean).join(" ");
}

export function quizExplanation(question: QuizResultQuestion): string {
  const explanation = quizExplanationText(question.explanation ?? "");
  const normalize = (text: string) => text.toLocaleLowerCase("vi").replace(/^(?:đáp án(?: đúng)?(?: là)?|câu trả lời(?: đúng)?(?: là)?)\s*:?\s*/u, "").replace(/[\s.!:;“”"'‘’]+/gu, " ").trim();
  const labels = question.type === "FILL_BLANK" ? [] : question.options.filter((_, index) => quizOptionState(question, index).correct).map((option) => option.label);
  const answerForms = [...question.correctAnswers];
  for (const separator of [", ", "; ", " / ", " và "]) {
    answerForms.push(question.correctAnswers.join(separator));
    if (labels.length) answerForms.push(labels.join(separator));
  }
  const answerOnly = answerForms.some((answer) => normalize(answer) === normalize(explanation));
  return explanation && !answerOnly ? explanation : "Cùng ôn lại kiến thức này.";
}
