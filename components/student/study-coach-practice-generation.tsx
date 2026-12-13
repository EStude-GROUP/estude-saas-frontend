"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { studyCoachService } from "@/lib/study-coach-api";
import { publicFailureMessage } from "@/lib/study-coach-view";
import type { StudyCoachGenerationJob } from "@/types/study-coach";

export function StudyCoachPracticeGeneration({ materialId, enabled }: { materialId: string; enabled: boolean }) {
  const [job, setJob] = useState<StudyCoachGenerationJob | null>(null);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState("");
  const locked = useRef(false);
  const active = job?.status === "PENDING" || job?.status === "PROCESSING";
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    async function read() {
      try {
        const next = await studyCoachService.getPracticeGeneration(materialId);
        if (cancelled) return;
        setJob(next); setError("");
        if (next?.status === "PENDING" || next?.status === "PROCESSING") timer = setTimeout(() => void read(), 4000);
      } catch (cause) {
        if (!cancelled) {
          setError(cause instanceof Error ? cause.message : "Chưa tải được trạng thái tạo nội dung.");
          timer = setTimeout(() => void read(), 8000);
        }
      }
    }
    void read();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [materialId, job?.jobId]);
  async function generate(kind: "FLASHCARDS" | "QUESTIONS") {
    if (locked.current || active) return;
    locked.current = true; setStarting(true); setError("");
    try { setJob(await studyCoachService.generatePractice(materialId, kind)); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Không thể tạo thêm nội dung."); }
    finally { locked.current = false; setStarting(false); }
  }
  return <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5" aria-label="Bổ sung nội dung luyện tập">
    <h2 className="font-black text-slate-900">Học thêm từ tài liệu</h2>
    <p className="mt-2 text-sm text-slate-600">Tạo thêm nội dung với các góc hỏi mới. Thẻ cũ và tiến độ học được giữ lại. Số lượng tùy nội dung tài liệu và hạn mức AI của trường.</p>
    <div className="mt-4 flex flex-wrap gap-3">
      <Button variant="outline" disabled={!enabled || starting || active} onClick={() => void generate("FLASHCARDS")}>Tạo thêm flashcard</Button>
      <Button variant="outline" disabled={!enabled || starting || active} onClick={() => void generate("QUESTIONS")}>Tạo thêm câu hỏi</Button>
    </div>
    <div aria-live="polite" className="mt-3 text-sm">
      {starting || active ? <p className="text-blue-700">{job?.status === "PROCESSING" ? "AI đang tạo nội dung mới…" : "Đang chờ AI tạo nội dung…"} Bạn vẫn có thể học bộ hiện có.</p> : null}
      {!starting && job?.status === "COMPLETED" ? <p className="text-emerald-700">Đã bổ sung nội dung. Mở flashcard hoặc bài luyện để bắt đầu lượt mới.</p> : null}
      {!starting && job?.status === "FAILED" ? <p className="text-amber-700">{publicFailureMessage(job.errorCode)}</p> : null}
      {error ? <p role="alert" className="text-rose-700">{error}</p> : null}
    </div>
  </section>;
}
