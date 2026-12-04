"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { Download, FileSpreadsheet, LoaderCircle, Upload } from "lucide-react";
import { useActionNotification } from "@/components/ui/action-notification";
import { Button } from "@/components/ui/button";
import { FileInput } from "@/components/ui/file-input";
import { CustomSelect } from "@/components/ui/form-control";
import { Modal } from "@/components/ui/modal";
import { ApiError, authenticatedBlobRequest, authenticatedUploadRequest } from "@/lib/auth-api";

const errorText = (error: unknown, fallback: string) =>
  error instanceof ApiError ? (error.details.length ? error.details.join(" · ") : error.message) : fallback;

async function saveFile(path: string, filename: string) {
  const url = URL.createObjectURL(await authenticatedBlobRequest(path));
  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Downloads the workbook the server builds for the current filter. */
export function ExportExcelButton({ permission, path, filename }: { permission: string; path: () => string; filename: string }) {
  const { notify } = useActionNotification();
  const [busy, setBusy] = useState(false);
  async function run() {
    setBusy(true);
    try { await saveFile(path(), filename); }
    catch (cause) { notify(errorText(cause, "Không thể xuất Excel"), { key: "export-failed" }); }
    finally { setBusy(false); }
  }
  return <Button permission={permission} variant="outline" className="!h-[42px] !rounded-lg" disabled={busy} onClick={() => void run()}>
    {busy ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />}Xuất Excel
  </Button>;
}

export interface WorkbookImportResult {
  totalRows: number;
  errors: { row: number; code?: string; message: string }[];
  createdCount?: number;
  failedCount?: number;
  existingCount?: number;
  studentsAddedCount?: number;
  studentsSkippedCount?: number;
  assignedCount?: number;
  skippedCount?: number;
}

/** An Excel upload bound to one year or term, with its template and a row-by-row report. */
export function WorkbookImportModal({ open, title, description, permission, notes, scope, templatePath, templateName, uploadPath, summary, onClose, onImported }: {
  open: boolean;
  title: string;
  description: string;
  permission: string;
  notes: ReactNode;
  scope: { field: "academicYearId" | "termId"; label: string; options: { value: string; label: string }[]; initial: string };
  templatePath: string;
  templateName: string;
  uploadPath: string;
  summary: (result: WorkbookImportResult) => string;
  onClose: () => void;
  onImported: () => void;
}) {
  const [target, setTarget] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<WorkbookImportResult | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setTarget(""); setFile(null); setError(""); setResult(null);
  }, [open]);
  const selected = target || scope.initial;

  async function downloadTemplate() {
    setError("");
    try { await saveFile(templatePath, templateName); }
    catch (cause) { setError(errorText(cause, "Không thể tải tệp mẫu")); }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !selected || !file) return;
    const form = new FormData();
    form.append("file", file);
    form.append(scope.field, selected);
    setBusy(true); setError(""); setResult(null);
    try {
      setResult(await authenticatedUploadRequest<WorkbookImportResult>(uploadPath, form, () => {}));
      setFile(null);
      if (fileRef.current) fileRef.current.value = "";
      onImported();
    } catch (cause) { setError(errorText(cause, "Không thể import tệp Excel")); }
    finally { setBusy(false); }
  }

  return <Modal open={open} title={title} description={description} width="max-w-2xl" bodyClassName="max-h-[72vh] overflow-y-auto" onClose={() => { if (!busy) onClose(); }} footer={<>
    <Button variant="outline" disabled={busy} onClick={onClose}>Đóng</Button>
    <Button permission={permission} type="submit" form="workbook-import-form" disabled={busy || !selected || !file}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Upload className="size-4" />}{busy ? "Đang import..." : "Import"}</Button>
  </>}>
    <form id="workbook-import-form" className="space-y-4" onSubmit={(event) => void submit(event)}>
      <CustomSelect label={scope.label} value={selected} placeholder="Chưa có lựa chọn phù hợp" options={scope.options} onValueChange={setTarget} />
      <div className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs leading-5 text-blue-800">{notes}</div>
      <Button variant="secondary" className="w-full" disabled={busy} onClick={() => void downloadTemplate()}><Download className="size-4" />Tải file Excel mẫu</Button>
      <label className="flex min-h-24 cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 px-4 text-center hover:border-brand-400 hover:bg-blue-50">
        <FileSpreadsheet className="size-5 text-brand-600" />
        <span className="mt-2 max-w-full truncate text-sm font-semibold text-slate-700">{file?.name ?? "Chọn tệp .xlsx"}</span>
        <span className="mt-1 text-xs text-slate-400">Tối đa 10 MB, 1.000 dòng</span>
        <FileInput ref={fileRef} disabled={busy} accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" className="sr-only" aria-label="Chọn tệp Excel" onChange={(event) => setFile(event.target.files?.[0] ?? null)} />
      </label>
      {error && <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {result && <div role="status" className="rounded-xl border border-slate-200 p-4 text-sm">
        <p className="font-bold text-slate-800">{summary(result)}</p>
        {result.errors.length > 0 && <div className="mt-3 max-h-48 space-y-1 overflow-y-auto border-t border-slate-100 pt-3 text-xs text-rose-600">
          {result.errors.map((item, index) => <p key={index}>Dòng {item.row}{item.code ? ` · ${item.code}` : ""}: {item.message}</p>)}
        </div>}
      </div>}
    </form>
  </Modal>;
}
