import type { ConceptMasteryState, ConceptMasteryView, LearningInsight, StudyCoachCapabilities, StudyCoachMaterial, StudyCoachMaterialPage, StudyCoachQuizHistoryItem } from "@/types/study-coach";
import { studentInsightText } from "@/lib/study-coach-copy";
import { actionHref, actionLabels } from "@/lib/study-coach-view";

export const masteryStates: ConceptMasteryState[] = ["STRONG", "PROFICIENT", "DEVELOPING", "NEEDS_SUPPORT", "NEW"];
export const progressLabels: Record<ConceptMasteryState, string> = { STRONG: "Nắm rất vững", PROFICIENT: "Nắm vững", DEVELOPING: "Đang củng cố", NEEDS_SUPPORT: "Cần ôn lại", NEW: "Chưa đủ thông tin đánh giá" };
export type LearningStatus = "NOT_STARTED" | "LEARNING" | "REVIEW" | "INSUFFICIENT" | "MASTERED";
export const learningLabels: Record<LearningStatus, string> = { NOT_STARTED: "Chưa luyện câu hỏi", LEARNING: "Đang học", REVIEW: "Cần ôn lại", INSUFFICIENT: "Chưa đủ thông tin đánh giá", MASTERED: "Đã nắm vững" };
export function summarizeConcepts(items: ConceptMasteryView[]) {
  const counts = Object.fromEntries(masteryStates.map((state) => [state, items.filter((item) => item.state === state).length])) as Record<ConceptMasteryState, number>;
  return { counts, total: items.length, practiced: items.filter((item) => item.evidenceCount > 0).length, evaluated: items.filter((item) => item.state !== "NEW").length, mastered: counts.STRONG + counts.PROFICIENT, support: counts.NEEDS_SUPPORT };
}
export function learningStatus(items: ConceptMasteryView[]): LearningStatus {
  const s = summarizeConcepts(items);
  if (s.support) return "REVIEW";
  if (!s.practiced) return "NOT_STARTED";
  if (s.total > 0 && s.mastered === s.total) return "MASTERED";
  if (!s.evaluated) return "INSUFFICIENT";
  return "LEARNING";
}
export function practiceAccuracy(history: StudyCoachQuizHistoryItem[]): number | null {
  const answered = history.reduce((sum, item) => sum + item.answeredCount, 0);
  return answered > 0 ? Math.round(history.reduce((sum, item) => sum + item.correctCount, 0) / answered * 100) : null;
}
export function learningSummary(items: ConceptMasteryView[]): string {
  const s = summarizeConcepts(items);
  if (!s.total) return "Khi tài liệu được xử lý xong, bạn có thể bắt đầu khám phá nội dung và luyện tập.";
  if (!s.practiced) return `Có ${s.total} nội dung kiến thức sẵn sàng. Hãy bắt đầu bài luyện đầu tiên để Study Coach hiểu mức độ nắm bài của bạn.`;
  const intro = `Bạn đã luyện tập ${s.practiced}/${s.total} nội dung và nắm vững ${s.mastered} nội dung.`;
  if (s.support) return `${intro} Hãy ưu tiên củng cố ${s.support} nội dung cần ôn lại.`;
  if (s.evaluated < s.total) return `${intro} Tiếp tục luyện tập để có thêm thông tin đánh giá các nội dung còn lại.`;
  return `${intro} Hãy ôn lại để nhớ lâu hơn hoặc chọn nội dung tiếp theo.`;
}
export function conceptAdvice(item: ConceptMasteryView) {
  if (item.state === "NEW") return "Hãy luyện tập thêm để biết bạn đã hiểu bài đến đâu.";
  if (item.state === "NEEDS_SUPPORT") return "Bạn nên xem lại kiến thức cơ bản rồi luyện tập thêm.";
  if (item.state === "STRONG") return "Bạn đang hiểu rất tốt. Hãy ôn lại để nhớ lâu hơn.";
  return `Hãy luyện tập thêm với câu hỏi ${item.targetDifficulty === "HARD" ? "nâng cao" : item.targetDifficulty === "MEDIUM" ? "vừa sức" : "cơ bản"} để nắm bài chắc hơn.`;
}
export function sortConcepts(items: ConceptMasteryView[]) {
  const priority: Record<ConceptMasteryState, number> = { NEEDS_SUPPORT: 0, NEW: 1, DEVELOPING: 2, PROFICIENT: 3, STRONG: 4 };
  return [...items].sort((a, b) => priority[a.state] - priority[b.state] || a.conceptName.localeCompare(b.conceptName, "vi"));
}
// Fetch the entire paginated library before global search/filter/statistics.
// Never silently present a partial page as an account-wide total.
export async function loadMaterialLibrary(getPage: (page: number, limit: number) => Promise<StudyCoachMaterialPage>): Promise<StudyCoachMaterial[]> {
  const first = await getPage(1, 100);
  const items = [...first.items];
  if (first.meta.totalPages > 100) throw new Error("Thư viện quá lớn để tải đầy đủ. Vui lòng thử lại sau.");
  for (let page = 2; page <= first.meta.totalPages; page++) {
    const next = await getPage(page, 100);
    if (next.meta.total !== first.meta.total) throw new Error("Thư viện vừa thay đổi. Hãy tải lại để xem số liệu đầy đủ.");
    items.push(...next.items);
  }
  const unique = [...new Map(items.map((item) => [item.id, item])).values()];
  if (unique.length !== first.meta.total) throw new Error("Chưa tải đủ tài liệu. Hãy thử lại.");
  return unique;
}
export interface LearningAction { id: string; documentId: string; title: string; reason: string; label: string; href: string; source: "recommendation" | "shortcut" }
export function nextLearningActions(materials: Array<Pick<StudyCoachMaterial, "id" | "title" | "readyForStudy">>, items: ConceptMasteryView[] | null, insight: LearningInsight | null, caps: StudyCoachCapabilities, dueCount: number | null): LearningAction[] {
  const ready = new Map(materials.filter((m) => m.readyForStudy).map((m) => [m.id, m]));
  const allowed = (type: string) => type === "REVIEW" ? caps.flashcards.enabled : type === "LEARN" ? caps.knowledgeMap.enabled : caps.quiz.enabled;
  const actions: LearningAction[] = [];
  if (caps.insights.enabled && insight?.isFresh) {
    for (const action of [...insight.nextActions].sort((a, b) => a.priority - b.priority)) {
      if (!ready.has(action.documentId) || !allowed(action.actionType)) continue;
      if (actions.some((item) => item.documentId === action.documentId)) continue;
      actions.push({ id: action.conceptId, documentId: action.documentId, title: ready.get(action.documentId)!.title, reason: `${action.conceptName}: ${studentInsightText(action.reason)}`, label: actionLabels[action.actionType], href: actionHref(action.actionType, action.documentId), source: "recommendation" });
      if (actions.length === 3) return actions;
    }
  }
  if (dueCount && caps.flashcards.enabled && actions.length < 3) actions.push({ id: "due", documentId: "", title: `${dueCount} thẻ đến hạn ôn`, reason: "Ôn lại các thẻ đã học theo lịch hiện tại.", label: "Ôn thẻ đến hạn", href: "/student/review/flashcards", source: "shortcut" });
  const priority: Record<LearningStatus, number> = { REVIEW: 0, INSUFFICIENT: 1, NOT_STARTED: 2, LEARNING: 3, MASTERED: 4 };
  const ordered = [...ready.values()].sort((a, b) => priority[learningStatus(items?.filter((c) => c.documentId === a.id) ?? [])] - priority[learningStatus(items?.filter((c) => c.documentId === b.id) ?? [])]);
  for (const material of ordered) {
    if (actions.length >= 3) break;
    if (actions.some((item) => item.documentId === material.id)) continue;
    const concepts = items?.filter((item) => item.documentId === material.id) ?? null;
    const summary = concepts ? summarizeConcepts(concepts) : null;
    const path = `/student/study-coach/materials/${encodeURIComponent(material.id)}`;
    const href = caps.quiz.enabled ? `${path}/quiz` : caps.flashcards.enabled ? `${path}/flashcards` : caps.knowledgeMap.enabled ? `${path}/knowledge-map` : null;
    if (!href) continue;
    const reason = summary?.support ? `${summary.support} nội dung cần ôn lại. Hãy xem lại rồi làm thêm bài luyện.` : summary && !summary.practiced ? "Bắt đầu bài luyện để có kết quả đầu tiên." : "Tiếp tục luyện tập với câu hỏi phù hợp với bạn.";
    actions.push({ id: material.id, documentId: material.id, title: material.title, reason, label: caps.quiz.enabled ? "Luyện tập ngay" : caps.flashcards.enabled ? "Ôn thẻ ghi nhớ" : "Khám phá kiến thức", href, source: "shortcut" });
    if (actions.length === 3) break;
  }

  return actions;
}
