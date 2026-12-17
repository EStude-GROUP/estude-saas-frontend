"use client";

import { useEffect, useRef, useState } from "react";
import { ExamPaper } from "@/components/assessment/exam-paper";
import { templateSampleVersions } from "@/lib/exam-template-sample";
import { formatPoints } from "@/lib/thpt";
import { examPrintMeta, type ExamPrintTemplateConfig } from "@/lib/exam-print-templates";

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
  const sampleVersions = templateSampleVersions(config);
  const questions = sampleVersions[0].parts.flatMap(p=>p.questions);
  const meta = examPrintMeta(config, { title: "KIỂM TRA GIỮA HỌC KỲ I", subjectName: config.subjectName || "Toán học", minutes: 45, startsAt: new Date().toISOString() }, schoolName, timezone);
  return <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-100 p-3 sm:p-4">
    <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-bold text-slate-800">Xem trước bản in</h3><span className="text-xs text-slate-500">A4 · {questions.length} câu · {formatPoints(questions.reduce((sum,q)=>sum+q.points,0))} điểm</span></div>
    <div ref={container} className="max-h-[80vh] overflow-y-auto overflow-x-hidden" style={{ height: size.height }}>
      <div ref={paper} style={{ width: 794, transform: `scale(${size.scale})`, transformOrigin: "top left" }}>
        <ExamPaper versions={sampleVersions} meta={meta} showKey={false} showSheet={false} preview />
      </div>
    </div>
  </div>;
}
