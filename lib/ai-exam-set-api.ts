import { authenticatedRequest } from "@/lib/auth-api";
import type { AiExamSet, AiExamSetInput, ApprovedAiExamSet } from "@/types/ai-exam-set";

export const aiExamSetService = {
  saved: () => authenticatedRequest<AiExamSet[]>("/question-bank/exam-sets"),
  list: () => authenticatedRequest<AiExamSet[]>("/ai-exam-sets"),
  get: (id: string) => authenticatedRequest<AiExamSet>(`/ai-exam-sets/${encodeURIComponent(id)}`),
  create: (input: AiExamSetInput, key: string) => authenticatedRequest<AiExamSet>("/ai-exam-sets", {
    method: "POST", body: JSON.stringify(input), headers: { "Idempotency-Key": key },
  }),
  retry: (id: string) => authenticatedRequest<AiExamSet>(`/ai-exam-sets/${encodeURIComponent(id)}/retry`, { method: "POST" }),
  approve: (id: string) => authenticatedRequest<ApprovedAiExamSet>(`/ai-exam-sets/${encodeURIComponent(id)}/approve`, { method: "POST" }),
};
