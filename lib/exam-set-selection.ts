import type { AiExamSet } from "@/types/ai-exam-set";
import type { ExamQuestion, Question } from "@/types/assessment";

export function selectSavedExamSet(set: AiExamSet, subjectId: string, questions: Question[]): ExamQuestion[] {
  if (!set.approvedAt || !set.folderId || set.input.subjectId !== subjectId || !set.items.length)
    throw new Error("Chọn bộ đề đã lưu thuộc môn học của bài kiểm tra.");
  const byId = new Map(questions.map((question) => [question.id, question]));
  const seen = new Set<string>();
  return set.items.map((item, order) => {
    const question = byId.get(item.questionId);
    if (!question || question.disabled || question.subjectId !== subjectId || seen.has(item.questionId) || !Number.isFinite(item.points) || item.points <= 0)
      throw new Error("Bộ đề có câu hỏi đã bị xóa, tắt hoặc không còn phù hợp. Hãy kiểm tra lại trong ngân hàng câu hỏi.");
    seen.add(item.questionId);
    return { questionId: item.questionId, points: item.points, order };
  });
}
