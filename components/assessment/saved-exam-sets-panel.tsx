"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "@/components/ui/portal-link";
import { ClipboardList, FileText, LoaderCircle, Plus, Printer, RefreshCw, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form-control";
import { ExamPaper } from "@/components/assessment/exam-paper";
import { academicDataService, questionBankService } from "@/lib/assessment-api";
import { buildPaper, type PaperQuestion, type PaperVersion } from "@/lib/exam-paper";
import { defaultExamPrintConfig, examPrintMeta } from "@/lib/exam-print-templates";
import { saveExamSetDraft, savePrintDraft } from "@/lib/exam-print-draft";
import { selectSavedExamSet } from "@/lib/exam-set-selection";
import { savedSetPrintDraft } from "@/lib/question-library";
import { useRouter } from "@/lib/portal-navigation";
import { getVietnameseSubjectName } from "@/lib/subject-localization";
import { prepareQuestionForPrint } from "@/lib/print-question-image";
import { formatPoints } from "@/lib/thpt";
import { useTenant } from "@/context/tenant-context";
import { usePermissions } from "@/context/permissions-context";
import type { AiExamSet } from "@/types/ai-exam-set";
import type { Question, Subject } from "@/types/assessment";
import type { PaperMeta } from "@/components/assessment/exam-paper";

function PaperPreview({ versions, meta }: { versions: PaperVersion[]; meta: PaperMeta }) {
  const container = useRef<HTMLDivElement>(null);
  const paper = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ scale: 0.7, height: 700 });
  useEffect(() => {
    if (!container.current || !paper.current || typeof ResizeObserver === "undefined") return;
    const update = () => {
      const scale = Math.min(1, (container.current?.clientWidth ?? 794) / 794);
      setSize({ scale, height: (paper.current?.scrollHeight ?? 1000) * scale });
    };
    const observer = new ResizeObserver(update);
    observer.observe(container.current); observer.observe(paper.current); update();
    return () => observer.disconnect();
  }, []);
  return <div ref={container} className="max-h-[75vh] overflow-y-auto overflow-x-hidden rounded-sm">
    <div className="relative" style={{ height: size.height }}>
      <div ref={paper} className="absolute left-0 top-0" style={{ width: 794, transform: `scale(${size.scale})`, transformOrigin: "top left" }}>
        <ExamPaper versions={versions} meta={meta} showKey={false} showSheet={false} preview />
      </div>
    </div>
  </div>;
}

export function SavedExamSetsPanel({ sets, loading, error, onReload, initialId }: {
  sets: AiExamSet[]; loading: boolean; error: string; onReload: () => void; initialId?: string;
}) {
  const router = useRouter();
  const tenant = useTenant();
  const { can } = usePermissions();
  const [search, setSearch] = useState("");
  const [selectedId, setSelectedId] = useState(initialId ?? "");
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [loaded, setLoaded] = useState<{ id: string; questions: PaperQuestion[]; bank: Question[] } | null>(null);
  const [previewError, setPreviewError] = useState("");
  const [revision, setRevision] = useState(0);
  const [actionError, setActionError] = useState("");
  useEffect(() => { if (initialId) setSelectedId(initialId); }, [initialId]);
  useEffect(() => {
    let active = true;
    academicDataService.getSubjects().then((items) => { if (active) setSubjects(items); }).catch(() => { /* Question rows also carry the subject name. */ });
    return () => { active = false; };
  }, []);
  const nameOf = (set: AiExamSet) => {
    const subject = subjects.find((item) => item.id === set.input.subjectId);
    return subject ? getVietnameseSubjectName(subject) : "";
  };
  const filtered = sets.filter((set) => `${set.input.title} ${nameOf(set)} ${set.input.template?.name ?? ""}`.toLocaleLowerCase("vi").includes(search.trim().toLocaleLowerCase("vi")));
  const selected = filtered.find((set) => set.id === selectedId) ?? filtered[0];
  useEffect(() => {
    setLoaded(null); setPreviewError(""); setActionError("");
    if (!selected) return;
    const set = selected;
    let active = true;
    async function load() {
      const bank = await questionBankService.getQuestions({ subjectId: set.input.subjectId });
      const byId = new Map(bank.map((question) => [question.id, question]));
      const questions = await Promise.all(set.items.map(async (item) => {
        const question = byId.get(item.questionId);
        if (!question) throw new Error("Bộ đề có câu hỏi đã bị xóa hoặc đổi môn. Hãy kiểm tra lại câu hỏi trước khi sử dụng.");
        const imageUrl = question.imageEnabled ? (await questionBankService.getQuestionImage(question.id)).url : null;
        if (question.imageEnabled && !imageUrl) throw new Error("Chưa tải được ảnh câu hỏi. Vui lòng thử lại trước khi in.");
        return prepareQuestionForPrint({ id: question.id, type: question.type, content: question.content, options: question.options, correctOptionIds: question.correctOptionIds, explanation: question.explanation, imageEnabled: question.imageEnabled, imageLayout: question.imageLayout, imageUrl, points: item.points } satisfies PaperQuestion);
      }));
      if (active) setLoaded({ id: set.id, questions, bank });
    }
    void load().catch((cause) => { if (active) setPreviewError(cause instanceof Error ? cause.message : "Không tải được nội dung bộ đề."); });
    return () => { active = false; };
  }, [selected, revision]);
  const ready = Boolean(selected && loaded?.id === selected.id);
  const subjectName = selected ? nameOf(selected) || loaded?.bank[0]?.subjectName || "" : "";
  const config = selected?.input.template?.config ?? { ...defaultExamPrintConfig, dateMode: "HIDDEN" as const };
  const meta = selected ? examPrintMeta(config, { title: selected.input.title, subjectName, minutes: selected.input.minutes }, tenant?.branding.displayName || tenant?.name || "", tenant?.branding.timezone) : null;
  const versions = useMemo(() => loaded ? buildPaper(loaded.questions, 1) : [], [loaded]);
  function handleUseSet(print: boolean) {
    if (!selected || !loaded || loaded.id !== selected.id) return;
    setActionError("");
    try {
      const draft = savedSetPrintDraft(selected, subjectName);
      if (print) { savePrintDraft(draft); router.push("/teacher/question-bank/print"); }
      else {
        selectSavedExamSet(selected, selected.input.subjectId, loaded.bank);
        saveExamSetDraft(draft); router.push("/teacher/exams/new?fromSet=1");
      }
    } catch (cause) { setActionError(cause instanceof Error ? cause.message : "Không thể sử dụng bộ đề."); }
  }
  return <section className="space-y-4" aria-label="Bộ đề đã lưu">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4">
      <div><h2 className="font-bold text-slate-900">Bộ đề của bạn</h2><p className="mt-1 text-xs text-slate-500">{sets.length} bộ đề đã lưu · Xem nội dung, in PDF hoặc dùng để tạo bài kiểm tra.</p></div>
      <div className="flex gap-2"><Button variant="outline" size="sm" disabled={loading} onClick={onReload} aria-label="Tải lại bộ đề"><RefreshCw className={`size-3.5 ${loading ? "animate-spin" : ""}`} /></Button>{can("ai_questions.create") ? <Link href="/teacher/question-bank/exam-set?new=1"><Button size="sm"><Plus className="size-3.5" />Tạo bộ đề AI</Button></Link> : null}</div>
    </div>
    {error ? <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p> : null}
    {loading ? <p role="status" className="flex items-center justify-center gap-2 py-12 text-sm text-slate-500"><LoaderCircle className="size-4 animate-spin" />Đang tải bộ đề...</p> : <div className="grid items-start gap-4 xl:grid-cols-[230px_minmax(0,1fr)]">
      <aside className="rounded-xl border border-slate-200 bg-white p-2 shadow-card" aria-label="Danh sách bộ đề">
        <Input aria-label="Tìm bộ đề" icon={Search} placeholder="Tìm tên, môn, mẫu đề..." value={search} onChange={(event) => setSearch(event.target.value)} />
        <div className="mt-2 max-h-[65vh] space-y-1 overflow-y-auto">
          {filtered.map((set) => <Button variant="plain" key={set.id} type="button" aria-pressed={selected?.id === set.id} onClick={() => setSelectedId(set.id)} className={`flex w-full items-start gap-2 rounded-lg p-3 text-left transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300 ${selected?.id === set.id ? "bg-brand-50 text-brand-700" : "text-slate-700 hover:bg-slate-50"}`}>
            <FileText className="mt-0.5 size-4 shrink-0" /><span className="min-w-0"><span className="block break-words text-sm font-bold">{set.input.title}</span><span className="mt-1 block text-xs text-slate-500">{nameOf(set) || "Bộ đề AI"}</span><span className="mt-1 block text-xs text-slate-500">{set.items.length} câu · {set.input.minutes} phút · {formatPoints(set.items.reduce((sum, item) => sum + item.points, 0))} điểm</span></span>
          </Button>)}
          {!filtered.length ? <p className="px-3 py-8 text-center text-sm text-slate-500">{search ? "Không tìm thấy bộ đề phù hợp." : "Chưa có bộ đề đã lưu. Tạo và duyệt bộ đề AI để bắt đầu."}</p> : null}
        </div>
      </aside>
      {selected ? <div className="grid min-w-0 items-start gap-4 lg:grid-cols-[minmax(240px,0.8fr)_minmax(0,1.2fr)]">
        <div className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3"><h3 className="text-sm font-bold text-slate-800">Thông tin bộ đề</h3><span className="shrink-0 rounded-md bg-emerald-50 px-2 py-1 text-[11px] font-semibold text-emerald-700">Đã lưu</span></div>
          <div><h2 className="break-words text-lg font-bold text-slate-900">{selected.input.title}</h2><p className="mt-1 text-sm text-slate-500">{subjectName || "—"}</p></div>
          <dl className="grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-3 text-center"><div><dt className="text-xs text-slate-500">Số câu</dt><dd className="mt-1 text-sm font-bold text-slate-800">{selected.items.length}</dd></div><div><dt className="text-xs text-slate-500">Tổng điểm</dt><dd className="mt-1 text-sm font-bold text-slate-800">{formatPoints(selected.items.reduce((sum, item) => sum + item.points, 0))}</dd></div><div><dt className="text-xs text-slate-500">Thời lượng</dt><dd className="mt-1 text-sm font-bold text-slate-800">{selected.input.minutes} phút</dd></div></dl>
          <dl className="space-y-3 text-xs"><div><dt className="text-slate-500">Mẫu trình bày</dt><dd className="mt-1 font-medium text-slate-700">{selected.input.template?.name ?? "Mẫu đề tiêu chuẩn"}</dd></div><div><dt className="text-slate-500">Ngày lưu</dt><dd className="mt-1 font-medium text-slate-700">{selected.approvedAt ? new Date(selected.approvedAt).toLocaleString("vi-VN") : "—"}</dd></div></dl>
          <div className="space-y-2 border-t border-slate-100 pt-3"><h3 className="text-xs font-bold text-slate-700">Cấu trúc đề</h3>{selected.input.sections.filter((section) => section.enabled).map((section) => {
            const count = loaded?.id === selected.id ? loaded.questions.filter((question) => question.type === section.type).length : null;
            const duplicateType = selected.input.sections.filter((item) => item.enabled && item.type === section.type).length > 1;
            return <p key={section.key} className="rounded-lg border border-slate-100 px-3 py-2 text-xs leading-5"><span className="block font-semibold text-slate-700">{section.title}</span><span className="text-slate-500">{count !== null && !duplicateType ? `${count} câu` : `Thiết lập: ${section.count} câu`} · {formatPoints(section.pointsEach)} điểm/câu</span></p>;
          })}</div>
          <div className="space-y-2 border-t border-slate-100 pt-4"><Button className="w-full" disabled={!ready} onClick={() => handleUseSet(true)}><Printer className="size-4" />In đề / xuất PDF</Button><Button permission="exams.create" variant="outline" className="w-full" disabled={!ready} onClick={() => handleUseSet(false)}><ClipboardList className="size-4" />Tạo bài kiểm tra</Button>{can("ai_questions.create") ? <Link className="block py-1 text-center text-xs font-semibold text-brand-700 hover:underline" href={`/teacher/question-bank/exam-set?setId=${encodeURIComponent(selected.id)}`}>Xem lại câu hỏi</Link> : null}</div>
          {actionError ? <p role="alert" className="text-xs text-rose-700">{actionError}</p> : null}
        </div>
        <div className="min-w-0 rounded-xl border border-slate-200 bg-slate-100 p-3 sm:p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-bold text-slate-800">Xem trước bản in</h3><span className="text-xs text-slate-500">A4 · {selected.items.length} câu</span></div>
          {previewError ? <div role="alert" className="rounded-lg bg-white p-4 text-sm text-rose-700"><p>{previewError}</p><Button className="mt-3" variant="outline" size="sm" onClick={() => setRevision((value) => value + 1)}>Thử lại</Button></div> : ready && meta ? <PaperPreview versions={versions} meta={meta} /> : <p role="status" className="flex items-center justify-center gap-2 py-20 text-sm text-slate-500"><LoaderCircle className="size-4 animate-spin" />Đang tải nội dung đề...</p>}
        </div>
      </div> : <div className="grid min-h-64 place-items-center rounded-xl border border-dashed border-slate-200 bg-slate-50 p-8 text-center"><div><ClipboardList className="mx-auto mb-3 size-8 text-slate-300" /><p className="text-sm text-slate-500">Chọn một bộ đề để xem thông tin và bản in.</p></div></div>}
    </div>}
  </section>;
}
