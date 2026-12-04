"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Copy, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, CustomSelect } from "@/components/ui/form-control";
import { Modal } from "@/components/ui/modal";
import { ApiError } from "@/lib/auth-api";
import { courseOfferingApi, type CourseCopyResult, type CourseIssue } from "@/lib/course-offering-api";
import type { AcademicYear, SchoolClass, Term } from "@/types/assessment";

const termStatusLabels: Record<string, string> = { UPCOMING: "Sắp diễn ra", ACTIVE: "Đang diễn ra", COMPLETED: "Đã kết thúc", LOCKED: "Đã khóa" };

function IssueList({ title, items, className }: { title: string; items: CourseIssue[]; className: string }) {
  if (!items.length) return null;
  return <div className="mt-3 border-t border-slate-100 pt-3 text-xs">
    <p className="font-bold text-slate-700">{title} ({items.length})</p>
    <div className={`mt-1 max-h-40 space-y-1 overflow-y-auto ${className}`}>
      {items.map((item) => <p key={item.courseId}>{item.name}: {item.message}</p>)}
    </div>
  </div>;
}

/** Creates drafts in one term from the courses of another term of the same year. */
export function CourseOfferingCopyModal({ open, years, terms, classes, onClose, onCopied }: {
  open: boolean;
  years: AcademicYear[];
  terms: Term[];
  classes: SchoolClass[];
  onClose: () => void;
  onCopied: (result: CourseCopyResult, targetTerm: Term) => void;
}) {
  const openYears = useMemo(() => years.filter((year) => year.status !== "COMPLETED" && !year.deletedAt), [years]);
  const [yearId, setYearId] = useState("");
  const [sourceId, setSourceId] = useState("");
  const [targetId, setTargetId] = useState("");
  const [classId, setClassId] = useState("");
  const [copyTeachers, setCopyTeachers] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<CourseCopyResult | null>(null);

  const yearTerms = useMemo(() => terms.filter((term) => term.academicYearId === yearId && !term.deletedAt), [terms, yearId]);
  const targets = useMemo(() => yearTerms.filter((term) => term.id !== sourceId && (term.status === "ACTIVE" || term.status === "UPCOMING")), [yearTerms, sourceId]);
  const yearClasses = useMemo(() => classes.filter((row) => row.academicYearId === yearId && row.isActive && !row.deletedAt), [classes, yearId]);

  useEffect(() => {
    if (!open) return;
    setError(""); setResult(null); setClassId(""); setCopyTeachers(true);
    setYearId((current) => openYears.some((year) => year.id === current) ? current : openYears.find((year) => year.status === "ACTIVE")?.id ?? openYears[0]?.id ?? "");
  }, [open, openYears]);
  // Default to the first term as the source and a later one as the target.
  useEffect(() => {
    if (!yearTerms.some((term) => term.id === sourceId)) setSourceId(yearTerms[0]?.id ?? "");
  }, [yearTerms, sourceId]);
  useEffect(() => {
    if (!targets.some((term) => term.id === targetId)) setTargetId(targets[0]?.id ?? "");
  }, [targets, targetId]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const target = targets.find((term) => term.id === targetId);
    if (busy || !sourceId || !target) return;
    setBusy(true); setError(""); setResult(null);
    try {
      const copied = await courseOfferingApi.copy({ sourceTermId: sourceId, targetTermId: target.id, classId: classId || undefined, copyTeachers });
      setResult(copied);
      onCopied(copied, target);
    } catch (cause) { setError(cause instanceof ApiError ? cause.message : "Không thể sao chép môn học"); }
    finally { setBusy(false); }
  }

  const termOption = (term: Term) => ({ value: term.id, label: `${term.name} · ${termStatusLabels[term.status] ?? term.status}` });

  return <Modal open={open} title="Sao chép môn học sang học kỳ khác" description="Tạo bản nháp ở học kỳ đích theo môn học của học kỳ nguồn trong cùng năm học." width="max-w-3xl" bodyClassName="max-h-[72vh] overflow-y-auto" onClose={() => { if (!busy) onClose(); }} footer={<>
    <Button variant="outline" disabled={busy} onClick={onClose}>Đóng</Button>
    <Button permission="course_offerings.create" type="submit" form="course-offering-copy-form" disabled={busy || !sourceId || !targetId}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Copy className="size-4" />}{busy ? "Đang sao chép..." : "Sao chép"}</Button>
  </>}>
    <form id="course-offering-copy-form" className="space-y-4" onSubmit={(event) => void submit(event)}>
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <CustomSelect label="Năm học" value={yearId} disabled={busy} options={openYears.map((year) => ({ value: year.id, label: year.name }))} onValueChange={(value) => { setYearId(value); setClassId(""); setResult(null); }} />
        <CustomSelect label="Lớp" value={classId} disabled={busy} searchable searchPlaceholder="Tìm lớp học..." options={[{ value: "", label: "Tất cả lớp" }, ...yearClasses.map((row) => ({ value: row.id, label: row.name }))]} onValueChange={setClassId} />
        <CustomSelect label="Từ học kỳ" value={sourceId} disabled={busy} options={yearTerms.map(termOption)} onValueChange={(value) => { setSourceId(value); setResult(null); }} />
        <CustomSelect label="Sang học kỳ" value={targetId} disabled={busy} placeholder="Không có học kỳ phù hợp" options={targets.map(termOption)} onValueChange={(value) => { setTargetId(value); setResult(null); }} />
      </fieldset>
      <label className="flex items-center gap-2 text-sm font-semibold text-slate-700">
        <Checkbox checked={copyTeachers} disabled={busy} onChange={(event) => setCopyTeachers(event.target.checked)} />Sao chép cả phân công giáo viên
      </label>
      <ul className="list-disc space-y-1 rounded-xl border border-blue-100 bg-blue-50 p-3 pl-8 text-xs text-blue-800">
        <li>Môn mới ở trạng thái bản nháp, giữ cấu hình sổ điểm của môn nguồn.</li>
        <li>Môn đã có ở học kỳ đích và bản nháp đã hủy được bỏ qua, có thể chạy lại an toàn.</li>
        <li>Không sao chép nội dung bài học, bài tập, bài kiểm tra, điểm và ghi danh thủ công.</li>
      </ul>
      {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {result && <div role="status" className="rounded-xl border border-slate-200 p-4 text-sm">
        <p className="font-bold text-slate-900">Đã tạo {result.createdCount}/{result.sourceCount} môn học{result.skippedCount ? ` · bỏ qua ${result.skippedCount} môn đã có` : ""}</p>
        <IssueList title="Không tạo được" items={result.errors} className="text-rose-600" />
        <IssueList title="Cần phân công lại giáo viên" items={result.warnings} className="text-amber-700" />
      </div>}
    </form>
  </Modal>;
}
