"use client";

import { useEffect, useRef, useState } from "react";
import { ExamPaper } from "@/components/assessment/exam-paper";
import { buildPaper } from "@/lib/exam-paper";
import { examPrintMeta, type ExamPrintTemplateConfig } from "@/lib/exam-print-templates";

const sampleVersions = buildPaper([
  { id: "sample-choice", type: "SINGLE_CHOICE", content: "Giá trị của biểu thức 2 + 3 × 4 bằng bao nhiêu?", options: [{ id: "a", text: "14" }, { id: "b", text: "20" }, { id: "c", text: "24" }, { id: "d", text: "10" }], correctOptionIds: ["a"], points: 2, explanation: "Thực hiện phép nhân trước: 2 + 12 = 14." },
  { id: "sample-essay", type: "ESSAY", content: "Trình bày cách giải và giải thích kết quả của bài toán.", options: [], correctOptionIds: [], points: 8, explanation: "Chấm theo các bước trình bày và kết quả." },
], 1);

export function ExamPrintTemplatePreview({ config, schoolName, timezone }: { config: ExamPrintTemplateConfig; schoolName: string; timezone?: string }) {
  const container = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ scale: 0.7, height: 600 });
  useEffect(() => {
    if (!container.current || !paper.current || typeof ResizeObserver === "undefined") return;
    const update = () => {
      const scale = Math.min(1, (container.current?.clientWidth ?? 794) / 794);
      setSize({ scale, height: (paper.current?.scrollHeight ?? 850) * scale });
    };
    const observer = new ResizeObserver(update);
    observer.observe(container.current); observer.observe(paper.current); update();
    return () => observer.disconnect();
  }, []);
  const meta = examPrintMeta(config, { title: "KIỂM TRA GIỮA HỌC KỲ I", subjectName: "Toán học", minutes: 45 }, schoolName, timezone);
  if (config.dateMode === "EXAM") meta.examDate = "Ngày bài kiểm tra";
  if (config.timeMode === "EXAM") meta.examTime = "Giờ bài kiểm tra";
  return <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-100 p-3 sm:p-4">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-bold text-slate-800">Xem trước bản in</h3><span className="text-xs text-slate-500">A4 · Nội dung minh họa</span></div>
    <div ref={container} className="overflow-hidden" style={{ height: size.height }}>
      <div ref={paper} style={{ width: 794, transform: `scale(${size.scale})`, transformOrigin: "top left" }}>
        <ExamPaper versions={sampleVersions} meta={meta} showKey={false} showSheet={false} preview />
      </div>
    </div>
  </div>;
}
