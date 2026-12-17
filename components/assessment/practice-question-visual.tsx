"use client";

import { useEffect, useMemo, useState } from "react";
import { QuestionImageViewer } from "@/components/assessment/question-image-viewer";
import { examAttemptService } from "@/lib/assessment-api";
import { practiceGraph } from "@/lib/practice-graph";
import { drawQuestionFigure } from "@/lib/question-image";
import type { StudyPracticeQuestion } from "@/types/assessment";

export function PracticeQuestionVisual({ question, attemptId, practiceSetId }: {
  question: StudyPracticeQuestion;
  attemptId?: string;
  practiceSetId?: string;
}) {
  const hasImage = Boolean(question.imageEnabled || question.imageUrl);
  const graph = useMemo(() => hasImage ? null : practiceGraph(question.content), [hasImage, question.content]);
  const [rendered, setRendered] = useState<{ graph: typeof graph; src: string } | null>(null);
  useEffect(() => {
    if (!graph) return;
    const canvas = document.createElement("canvas");
    canvas.width = 1000; canvas.height = 520;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    drawQuestionFigure(ctx, graph, 50, 20, 920, 460);
    setRendered({ graph, src: canvas.toDataURL("image/png") });
  }, [graph]);

  async function refreshImage() {
    if (!attemptId) throw new Error("Không xác định được lượt luyện để tải lại ảnh");
    const latest = practiceSetId
      ? await examAttemptService.getStudyPracticeAttempt(practiceSetId, attemptId)
      : await examAttemptService.getStudyPracticeAttemptById(attemptId);
    const url = latest.questions.find((item) => item.id === question.id)?.imageUrl;
    if (!url) throw new Error("Không tải được ảnh câu hỏi");
    return url;
  }

  const src = hasImage ? question.imageUrl : rendered?.graph === graph ? rendered.src : null;
  if (!hasImage && !graph) return null;
  return <div className="mt-4 min-w-0">
    {src ? <QuestionImageViewer key={question.id} src={src}
      alt={graph?.caption || `Ảnh câu ôn tập ${question.order ?? ""}`.trim()}
      onRefresh={hasImage && attemptId ? refreshImage : undefined} />
      : <p role="status" className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">{hasImage ? "Chưa có ảnh câu hỏi. Hãy tải lại bài luyện để lấy ảnh." : "Đang vẽ đồ thị…"}</p>}
    {graph ? <p className="mt-1 text-center text-xs text-slate-500">Đồ thị được vẽ theo hàm số trong câu hỏi.</p> : null}
  </div>;
}
