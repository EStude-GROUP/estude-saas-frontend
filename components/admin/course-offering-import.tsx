"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { Download, FileSpreadsheet, LoaderCircle, Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { FileInput } from "@/components/ui/file-input";
import { CustomSelect } from "@/components/ui/form-control";
import { Modal } from "@/components/ui/modal";
import { ApiError, authenticatedUploadRequest } from "@/lib/auth-api";
import { courseOfferingApi, type CourseImportResult } from "@/lib/course-offering-api";
import type { AcademicYear, Term } from "@/types/assessment";
import type { GradePolicy } from "@/types/gradebook";
import { defaultGradePolicy, GradebookPolicyFields, validGradePolicy } from "./gradebook-policy-fields";

const termStatusLabels: Record<string, string> = { UPCOMING: "Sắp diễn ra", ACTIVE: "Đang diễn ra" };

function errorText(error: unknown, fallback: string) {
  if (!(error instanceof ApiError)) return fallback;
  return error.details.length ? error.details.join(" · ") : error.message;
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
}

/** Bulk creation of draft courses for one term from an Excel workbook. */
export function CourseOfferingImportModal({ open, years, terms, onClose, onImported }: {
  open: boolean;
  years: AcademicYear[];
  terms: Term[];
  onClose: () => void;
  onImported: (result: CourseImportResult) => void;
}) {
  const openYears = useMemo(() => years.filter((year) => year.status !== "COMPLETED" && !year.deletedAt), [years]);
  const [yearId, setYearId] = useState("");
  const [termId, setTermId] = useState("");
  const [policy, setPolicy] = useState<GradePolicy>(defaultGradePolicy);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState("");
  const [error, setError] = useState("");
  const [result, setResult] = useState<CourseImportResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const yearTerms = useMemo(() => terms.filter((term) => term.academicYearId === yearId && !term.deletedAt && (term.status === "ACTIVE" || term.status === "UPCOMING")), [terms, yearId]);

  useEffect(() => {
    if (!open) return;
    setError(""); setResult(null); setFile(null); setPolicy(defaultGradePolicy);
    if (fileRef.current) fileRef.current.value = "";
    setYearId((current) => openYears.some((year) => year.id === current) ? current : openYears.find((year) => year.status === "ACTIVE")?.id ?? openYears[0]?.id ?? "");
  }, [open, openYears]);

  useEffect(() => {
    if (!yearTerms.some((term) => term.id === termId)) setTermId(yearTerms.find((term) => term.status === "ACTIVE")?.id ?? yearTerms[0]?.id ?? "");
  }, [yearTerms, termId]);

  const policyValid = validGradePolicy(policy) && Number.isInteger(policy.annualPeriods) && policy.annualPeriods >= 35 && policy.annualPeriods <= 1000;

  async function downloadTemplate() {
    setDownloading(true); setError("");
    try { downloadBlob(await courseOfferingApi.importTemplate(), "mau-import-mon-hoc-theo-lop.xlsx"); }
    catch (cause) { setError(errorText(cause, "Không thể tải tệp mẫu")); }
    finally { setDownloading(false); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError(""); setResult(null);
    if (!termId) { setError("Chọn học kỳ đang diễn ra hoặc sắp diễn ra"); return; }
    if (!file) { setError("Vui lòng chọn tệp Excel .xlsx"); return; }
    const form = new FormData();
    form.append("file", file);
    form.append("termId", termId);
    form.append("gradebook", JSON.stringify(policy));
    setBusy(true); setProgress("Đang tải tệp lên...");
    try {
      const imported = await authenticatedUploadRequest<CourseImportResult>("/course-offerings/import", form, (_percent, phase) => {
        setProgress(phase === "uploading" ? "Đang tải tệp lên..." : "Đang kiểm tra và tạo môn học...");
      });
      setResult(imported);
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      onImported(imported);
    } catch (cause) { setError(errorText(cause, "Không thể import tệp Excel")); }
    finally { setBusy(false); setProgress(""); }
  }

  return <Modal open={open} title="Import môn học theo lớp" description="Tạo hàng loạt môn học ở trạng thái bản nháp cho một học kỳ từ tệp Excel." width="max-w-4xl" bodyClassName="max-h-[72vh] overflow-y-auto" onClose={() => { if (!busy) onClose(); }} footer={<>
    <Button variant="outline" disabled={busy} onClick={onClose}>Đóng</Button>
    <Button permission="course_offerings.create" type="submit" form="course-offering-import-form" disabled={busy || !termId || !file || !policyValid}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Upload className="size-4" />}{busy ? progress || "Đang import..." : "Import môn học"}</Button>
  </>}>
    <form id="course-offering-import-form" className="space-y-4" onSubmit={(event) => void submit(event)}>
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <CustomSelect label="Năm học" value={yearId} options={openYears.map((year) => ({ value: year.id, label: year.name }))} onValueChange={setYearId} />
        <CustomSelect label="Học kỳ" value={termId} placeholder="Chưa có học kỳ phù hợp" options={yearTerms.map((term) => ({ value: term.id, label: `${term.name} · ${termStatusLabels[term.status] ?? term.status}` }))} onValueChange={setTermId} />
      </fieldset>
      <div className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-sm text-blue-800">
        <p className="font-semibold">Cột trong tệp mẫu</p>
        <ul className="mt-1 list-disc space-y-0.5 pl-5 text-xs leading-5">
          <li><b>CLASS_CODE</b>, <b>SUBJECT_CODE</b> (bắt buộc): mã lớp thuộc năm học đã chọn và mã môn học.</li>
          <li><b>PRIMARY_TEACHER</b>, <b>CO_TEACHERS</b>: tên tài khoản giáo viên chính và đồng giảng (cách nhau bằng dấu phẩy). Có thể để trống.</li>
          <li><b>DISPLAY_NAME</b>, <b>ANNUAL_PERIODS</b>, <b>REGULAR_COLUMNS</b>: tùy chọn, để trống sẽ dùng tên tự động và cấu hình sổ điểm bên dưới.</li>
        </ul>
        <p className="mt-2 text-xs">Dòng lỗi được bỏ qua và báo lại; các dòng hợp lệ vẫn được tạo. Có thể import lại cùng tệp, dòng đã có sẽ được báo trùng.</p>
      </div>
      <Button permission="course_offerings.create" variant="secondary" className="w-full" disabled={downloading || busy} onClick={() => void downloadTemplate()}>
        {downloading ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />}Tải file Excel mẫu
      </Button>
      <label className="block">
        <span className="mb-2 block text-sm font-bold text-slate-700">Danh sách Excel</span>
        <span className="flex min-h-24 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 text-center hover:border-brand-400 hover:bg-blue-50">
          <FileSpreadsheet className="size-5 text-brand-600" />
          <span className="mt-2 max-w-full truncate text-sm font-semibold text-slate-700">{file?.name ?? "Chọn tệp .xlsx"}</span>
          <span className="mt-1 text-xs text-slate-400">Tối đa 10 MB, 1.000 dòng</span>
        </span>
        <FileInput ref={fileRef} disabled={busy} accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" aria-label="Chọn tệp Excel môn học theo lớp" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
      </label>
      <section className="border-t border-slate-100 pt-4" aria-label="Cấu hình sổ điểm mặc định">
        <h3 className="font-bold text-slate-900">Cấu hình sổ điểm mặc định</h3>
        <div className="mt-3 flex flex-wrap items-end gap-3 rounded-xl border border-blue-100 bg-blue-50/40 p-4"><GradebookPolicyFields policy={policy} onChange={setPolicy} disabled={busy} /></div>
        <p className="mt-2 text-xs text-slate-500">Áp dụng cho mọi dòng; cột ANNUAL_PERIODS và REGULAR_COLUMNS trong tệp sẽ ghi đè cho từng dòng.</p>
      </section>
      {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {result && <div role="status" className="rounded-xl border border-slate-200 p-4 text-sm">
        <p className={`font-bold ${result.createdCount ? "text-emerald-700" : "text-slate-700"}`}>Đã tạo {result.createdCount}/{result.totalRows} môn học</p>
        {result.errors.length > 0 && <div className="mt-3 max-h-48 space-y-1 overflow-y-auto border-t border-slate-100 pt-3 text-xs text-rose-600">
          {result.errors.map((item) => <p key={`${item.row}-${item.code ?? ""}`}>Dòng {item.row}{item.code ? ` · ${item.code}` : ""}: {item.message}</p>)}
        </div>}
      </div>}
    </form>
  </Modal>;
}
