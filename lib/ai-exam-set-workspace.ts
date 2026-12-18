import type { AiQuestionJob, Difficulty, GeneratedQuestion } from "@/types/assessment";
import type { PrintDraft } from "@/lib/exam-print-draft";
import type { ThptSection } from "@/lib/thpt-blueprints";
import type { ExamSetTemplate } from "@/lib/ai-exam-set-template";

export type ExamSetPhase = "setup" | "generating" | "review" | "done";
export type ExamSetSection = ThptSection & { enabled: boolean };
export type ExamSetUnit = { key: string; sectionKey: string; difficulty: Difficulty; count: number };
export type ExamSetProgress = { job: AiQuestionJob | null; error: string };
export interface ExamSetWorkspace {
  version: 1;
  title: string;
  subjectId: string;
  materialId: string;
  focus: string;
  blueprintCode: string;
  minutes?: number;
  template?: ExamSetTemplate;
  sections: ExamSetSection[];
  explain: boolean;
  preferFigures?: boolean;
  phase: ExamSetPhase;
  progress: Record<string, ExamSetProgress>;
  questions: Record<string, GeneratedQuestion[]>;
  plan: ExamSetUnit[];
  jobKeys: Record<string, string>;
  jobIds: Record<string, string>;
  createFailures: Record<string, number>;
  folder: { id: string; name: string } | null;
  done: { draft: PrintDraft; folderName: string; figureFailures: number } | null;
}

// Session storage keeps one teacher's work across navigation/reloads in this
// browser tab. The server remains the source of truth for generation jobs.
export const examSetWorkspaceKey = (userId: string) => `estude:ai-exam-set:v1:${userId}`;

export function loadExamSetWorkspace(key: string): ExamSetWorkspace | null {
  try {
    const value = JSON.parse(window.sessionStorage.getItem(key) || "null") as ExamSetWorkspace | null;
    if (!value || value.version !== 1 || !["setup", "generating", "review", "done"].includes(value.phase)) return null;
    if (![value.title, value.subjectId, value.materialId, value.focus, value.blueprintCode].every((item) => typeof item === "string")) return null;
    if (value.preferFigures !== undefined && typeof value.preferFigures !== "boolean") return null;
    if (value.minutes !== undefined && (!Number.isInteger(value.minutes) || value.minutes < 1 || value.minutes > 600)) return null;
    if (value.template !== undefined && (!value.template || typeof value.template.id !== "string" || typeof value.template.name !== "string" || !Number.isInteger(value.template.revision) || !value.template.config)) return null;
    if (!Array.isArray(value.sections) || !value.sections.length || !value.sections.every((item) => item && typeof item.key === "string" && Number.isInteger(item.count) && item.count >= 0 && Number.isFinite(item.pointsEach))) return null;
    if (!Array.isArray(value.plan) || !value.plan.every((item) => item && typeof item.key === "string" && value.sections.some((section) => section.key === item.sectionKey) && Number.isInteger(item.count) && item.count > 0)) return null;
    if (![value.progress, value.questions, value.jobKeys, value.jobIds, value.createFailures].every((item) => item && typeof item === "object" && !Array.isArray(item))) return null;
    if (!Object.values(value.questions).every((items) => Array.isArray(items) && items.every((item) => item && typeof item.id === "string" && typeof item.content === "string" && Array.isArray(item.options) && Array.isArray(item.correctOptionIds))) || value.phase !== "setup" && !value.plan.length || value.phase === "done" && !value.done?.draft?.items?.length) return null;
    return value;
  } catch {
    return null;
  }
}

export function saveExamSetWorkspace(key: string, value: ExamSetWorkspace): boolean {
  try {
    window.sessionStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}
