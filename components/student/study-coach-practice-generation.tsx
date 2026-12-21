"use client";

import { useEffect, useRef, useState } from "react";
import { ChevronDown, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { studyCoachService } from "@/lib/study-coach-api";
import { publicFailureMessage, studentError } from "@/lib/study-coach-view";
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
          setError(studentError(cause, "Chưa tải được thông tin chuẩn bị nội dung. Bạn hãy thử lại."));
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
    catch (cause) { setError(studentError(cause, "Chưa tạo thêm được nội dung. Bạn hãy thử lại.")); }
    finally { locked.current = false; setStarting(false); }
  }
  return <section className="mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white" aria-label="Bổ sung nội dung luyện tập">
    <details className="group">
      <summary className="flex min-h-16 cursor-pointer list-none items-center gap-3 px-4 py-3 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-300 [&::-webkit-details-marker]:hidden">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-slate-100 text-slate-600"><Plus className="size-4" /></span>
        <span className="min-w-0 flex-1"><span className="block font-bold text-slate-800">Thêm nội dung luyện tập</span><span className="mt-0.5 block text-xs text-slate-500">Thẻ ghi nhớ và câu hỏi mới</span></span>
        <ChevronDown className="size-4 shrink-0 text-slate-400 transition group-open:rotate-180" />
      </summary>
      <div className="border-t border-slate-100 p-4">
        <p className="text-xs leading-5 text-slate-500">Số lượng tùy tài liệu và hạn mức AI của trường.</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button variant="outline" className="!h-auto min-h-10 py-2" disabled={!enabled || starting || active} onClick={() => void generate("FLASHCARDS")}>Tạo thêm thẻ ghi nhớ</Button>
          <Button variant="outline" className="!h-auto min-h-10 py-2" disabled={!enabled || starting || active} onClick={() => void generate("QUESTIONS")}>Tạo thêm câu hỏi</Button>
        </div>
      </div>
    </details>
    <div aria-live="polite" className={starting || active || job?.status === "COMPLETED" || job?.status === "FAILED" || error ? "space-y-2 border-t border-slate-100 px-4 py-3 text-xs leading-5" : undefined}>
      {starting || active ? <p className="text-blue-700">{job?.status === "PROCESSING" ? "Đang chuẩn bị nội dung mới…" : "Đang chờ chuẩn bị nội dung…"} Bạn vẫn có thể học bộ hiện có.</p> : null}
      {!starting && job?.status === "COMPLETED" ? <p className="text-emerald-700">Đã bổ sung nội dung. Mở thẻ ghi nhớ hoặc bài luyện để bắt đầu lượt mới.</p> : null}
      {!starting && job?.status === "FAILED" ? <p className="text-amber-700">{publicFailureMessage(job.errorCode)}</p> : null}
      {error ? <p role="alert" className="text-rose-700">{error}</p> : null}
    </div>
  </section>;
}
