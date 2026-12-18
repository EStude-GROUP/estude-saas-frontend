import type { AiQuestionJob, ApprovedAiQuestion } from "@/types/assessment";
import type { ExamSetSection, ExamSetUnit } from "@/lib/ai-exam-set-workspace";
import type { ExamSetTemplate } from "@/lib/ai-exam-set-template";

export interface AiExamSetInput {
  template?: ExamSetTemplate;
  title: string;
  subjectId: string;
  materialId: string;
  sourceFocus: string;
  blueprintCode: string;
  minutes: number;
  includeExplanation: boolean;
  preferFigures: boolean;
  sections: ExamSetSection[];
  plan: ExamSetUnit[];
}
export interface AiExamSet {
  id: string;
  input: AiExamSetInput;
  units: (ExamSetUnit & { jobId: string; job?: AiQuestionJob })[];
  status: "QUEUED" | "PROCESSING" | "FAILED" | "READY" | "APPROVED";
  quantity: number;
  completed: number;
  folderId: string | null;
  folderName: string;
  items: { questionId: string; points: number }[];
  approvedAt: string | null;
  createdAt: string;
  updatedAt: string;
}
export interface ApprovedAiExamSet {
  set: AiExamSet;
  questions: ApprovedAiQuestion[];
}
