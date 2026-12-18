import type { AiExamSet } from "@/types/ai-exam-set";
import type { Question, QuestionFolder } from "@/types/assessment";
import type { PrintDraft } from "@/lib/exam-print-draft";

/** Membership is stored on the approved set, independent of folder names or moves. */
export function standaloneQuestions(questions: Question[], sets: AiExamSet[]): Question[] {
  const members = new Set(sets.flatMap((set) => set.items.map((item) => item.questionId)));
  return questions.filter((question) => !members.has(question.id));
}

export function standaloneFolders(folders: QuestionFolder[], questions: Question[], sets: AiExamSet[]): QuestionFolder[] {
  const setFolders = new Set(sets.map((set) => set.folderId).filter(Boolean));
  const occupied = new Set(questions.map((question) => question.folderId).filter(Boolean));
  // Keep folders containing independent questions or ordinary subfolders, even if
  // a teacher has moved a question there since the set was approved.
  for (const folder of folders) if (!setFolders.has(folder.id) || occupied.has(folder.id)) {
    let parent = folder.parentId;
    const visited = new Set<string>();
    while (parent && !visited.has(parent)) {
      visited.add(parent); occupied.add(parent);
      parent = folders.find((item) => item.id === parent)?.parentId ?? null;
    }
  }
  return folders.filter((folder) => !setFolders.has(folder.id) || occupied.has(folder.id));
}

export function savedSetPrintDraft(set: AiExamSet, subjectName: string): PrintDraft {
  if (!set.approvedAt || !set.folderId || !set.items.length) throw new Error("Bộ đề chưa được duyệt và lưu.");
  return { title: set.input.title, subjectId: set.input.subjectId, subjectName, minutes: set.input.minutes, items: set.items, templateConfig: set.input.template?.config };
}
