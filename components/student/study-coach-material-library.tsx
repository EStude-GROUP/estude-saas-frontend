"use client";

import { FileText, LoaderCircle, Plus, RotateCcw, Trash2, UploadCloud, XCircle } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "@/lib/portal-navigation";
import { Button } from "@/components/ui/button";
import { Select, FileInput, Input } from "@/components/ui/form-control";
import { useActionNotification } from "@/components/ui/action-notification";
import { academicDataService } from "@/lib/assessment-api";
import { studyCoachService } from "@/lib/study-coach-api";
import {
  formatFileSize,
  materialError,
  materialLifecycleLabels,
  materialLifecycleTones,
  publicFailureMessage,
} from "@/lib/study-coach-view";
import type { Subject } from "@/types/assessment";
import type { StudyCoachCapabilities, StudyCoachMaterial, StudyCoachMaterialPage } from "@/types/study-coach";
import { MasteryDistribution } from "@/components/student/study-coach-progress-ui";
import { learningLabels, learningStatus, loadMaterialLibrary, practiceAccuracy, summarizeConcepts, type LearningStatus } from "@/lib/study-coach-progress";
import type { ConceptMasteryView, StudyCoachQuizHistoryItem } from "@/types/study-coach";
import { useConfirmation } from "@/components/ui/use-confirmation";

const PAGE_SIZE = 6;
const MAX_PDF_SIZE = 10 * 1024 * 1024;

export function StudyCoachMaterialLibrary({ capabilities, mastery = null, history = null, onLibraryChange }: {
  capabilities: StudyCoachCapabilities;
  mastery?: ConceptMasteryView[] | null;
  history?: StudyCoachQuizHistoryItem[] | null;
  onLibraryChange?: (materials: StudyCoachMaterial[] | null) => void;
}) {
  const { confirm, confirmDialog } = useConfirmation();
  const processingEnabled = capabilities.processing.enabled;
  const router = useRouter();
  const { notify } = useActionNotification();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [search, setSearch] = useState("");
  const [learningFilter, setLearningFilter] = useState<LearningStatus | "ALL">("ALL");
  const [sort, setSort] = useState("priority");
  const [allMaterials, setAllMaterials] = useState<StudyCoachMaterial[]>([]);
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<StudyCoachMaterialPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [loadFailed, setLoadFailed] = useState(false);
  const [uploadOpen, setUploadOpen] = useState(false);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [subjectsLoaded, setSubjectsLoaded] = useState(false);
  const [subjectsLoading, setSubjectsLoading] = useState(false);
  const [subjectId, setSubjectId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [fileError, setFileError] = useState("");
  const [uploadError, setUploadError] = useState("");
  const [uploadPhase, setUploadPhase] = useState<"idle" | "authorizing" | "uploading" | "confirming" | "processing">("idle");
  const [uploadPercent, setUploadPercent] = useState(0);
  const [processingId, setProcessingId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = useCallback(async (targetPage = 1, quiet = false) => {
    if (!quiet) setLoading(true);
    setError("");
    try {
      const items = await loadMaterialLibrary(studyCoachService.getMaterials);
      setLoadFailed(false);
      setAllMaterials(items);
      onLibraryChange?.(items);
      if (targetPage < 1) setPage(1);
    } catch (cause) {
      setLoadFailed(true);
      setError(materialError(cause, "Không thể tải danh sách tài liệu."));
      onLibraryChange?.(null);
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [onLibraryChange]);

  useEffect(() => { void load(1); }, [load]);
  const filtered = useMemo(() => {
    const priority: Record<LearningStatus, number> = { REVIEW: 0, INSUFFICIENT: 1, NOT_STARTED: 2, LEARNING: 3, MASTERED: 4 };
    const status = (m: StudyCoachMaterial) => learningStatus(mastery?.filter((c) => c.documentId === m.id) ?? []);
    return allMaterials.filter((m) => m.title.toLocaleLowerCase("vi").includes(search.trim().toLocaleLowerCase("vi")) && (learningFilter === "ALL" || m.readyForStudy && mastery !== null && status(m) === learningFilter)).sort((a, b) => sort === "name" ? a.title.localeCompare(b.title, "vi") : sort === "newest" ? Date.parse(b.createdAt) - Date.parse(a.createdAt) : Number(b.readyForStudy) - Number(a.readyForStudy) || priority[status(a)] - priority[status(b)] || Date.parse(b.createdAt) - Date.parse(a.createdAt));
  }, [allMaterials, mastery, search, learningFilter, sort]);
  useEffect(() => { setPage(1); }, [search, learningFilter, sort]);
  useEffect(() => {
    const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
    const current = Math.max(1, Math.min(page, totalPages || 1));
    if (current !== page) setPage(current);
    setResult({ items: filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE), meta: { page: current, limit: PAGE_SIZE, total: filtered.length, totalPages } });
  }, [filtered, page]);

  useEffect(() => {
    const hasProcessing = allMaterials.some((item) => item.lifecycle === "PROCESSING") ?? false;
    if (!hasProcessing) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(page, true);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [load, page, allMaterials]);

  useEffect(() => {
    if (!uploadOpen || subjectsLoaded || subjectsLoading) return;
    setSubjectsLoading(true);
    academicDataService.getSubjects(false, undefined, 100)
      .then((items) => {
        setSubjects(items.filter((item) => item.isActive));
        if (items.length === 1) setSubjectId(items[0].id);
      })
      .catch((cause) => setUploadError(materialError(cause, "Không thể tải danh sách môn học.")))
      .finally(() => { setSubjectsLoading(false); setSubjectsLoaded(true); });
  }, [subjectsLoaded, subjectsLoading, uploadOpen]);

  function selectFile(next: File | null) {
    setFile(null);
    setFileError("");
    if (!next) return;
    if ((next.type && next.type !== "application/pdf") || !next.name.toLowerCase().endsWith(".pdf")) {
      setFileError("Study Coach hiện chỉ hỗ trợ tệp PDF.");
      return;
    }
    if (next.size < 1 || next.size > MAX_PDF_SIZE) {
      setFileError("Tệp PDF phải có kích thước từ 1 byte đến 10 MB.");
      return;
    }
    setFile(next);
  }

  async function submitUpload() {
    if (!file || !subjectId || uploadPhase !== "idle") return;
    setUploadError("");
    setUploadPercent(0);
    try {
      setUploadPhase("authorizing");
      const session = await studyCoachService.createMaterialUpload({
        fileName: file.name,
        contentType: file.type || "application/pdf",
        fileSize: file.size,
        subjectId,
      });
      setUploadPhase("uploading");
      await studyCoachService.uploadAuthorizedFile(session, file, setUploadPercent);
      setUploadPhase("confirming");
      await studyCoachService.confirmMaterialUpload(session.material.id);
      setPage(1);
      await load(1, true);
      setUploadPhase("processing");
      await studyCoachService.processMaterial(session.material.id);
      await load(1, true);
      notify("Tài liệu đã được xếp hàng. AI đang xử lý trong nền.", { key: "study-coach-upload" });
      setFile(null);
      setSubjectId("");
      setUploadOpen(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    } catch (cause) {
      const message = materialError(cause, "Không thể hoàn tất tải tài liệu.");
      setUploadError(message);
      notify(message, { key: "study-coach-upload-error", variant: "error" });
      await load(1, true);
    } finally {
      setUploadPhase("idle");
    }
  }

  async function processMaterial(materialId: string) {
    if (processingId) return;
    setProcessingId(materialId);
    setError("");
    try {
      if (result?.items.find((item) => item.id === materialId)?.uploadStatus === "PENDING") {
        await studyCoachService.confirmMaterialUpload(materialId);
      }
      await studyCoachService.processMaterial(materialId);
      await load(page, true);
      notify("Tài liệu đã được xếp hàng xử lý.", { key: `process-${materialId}` });
    } catch (cause) {
      const message = materialError(cause, "Không thể xử lý tài liệu lúc này.");
      notify(message, { key: `process-${materialId}`, variant: "error" });
      await load(page, true);
      setError(message);
    } finally {
      setProcessingId(null);
    }
  }

  async function cancelMaterial(materialId: string) {
    if (cancellingId) return;
    if (!(await confirm({ title: "Hủy xử lý tài liệu", message: "Hủy xử lý tài liệu này? Bạn có thể bắt đầu xử lý lại sau.", confirmLabel: "Hủy xử lý", cancelLabel: "Giữ lại" }))) return;
    setCancellingId(materialId);
    setError("");
    try {
      await studyCoachService.cancelMaterial(materialId);
      await load(page, true);
      notify("Đã hủy xử lý tài liệu.", { key: `cancel-${materialId}` });
    } catch (cause) {
      const message = materialError(cause, "Không thể hủy xử lý tài liệu lúc này.");
      await load(page, true);
      setError(message);
      notify(message, { key: `cancel-${materialId}`, variant: "error" });
    } finally {
      setCancellingId(null);
    }
  }

  async function deleteMaterial(materialId: string) {
    if (deletingId) return;
    if (!(await confirm({ title: "Xóa tài liệu", message: "Xóa tài liệu này? Tệp đã tải lên và dữ liệu xử lý liên quan sẽ bị xóa vĩnh viễn.", confirmLabel: "Xóa", tone: "danger" }))) return;
    setDeletingId(materialId);
    setError("");
    try {
      await studyCoachService.deleteMaterial(materialId);
      if ((result?.items.length ?? 0) === 1 && page > 1) {
        setPage((value) => value - 1);
      } else {
        await load(page, true);
      }
      notify("Đã xóa tài liệu khỏi Study Coach.", { key: `delete-${materialId}` });
    } catch (cause) {
      const message = materialError(cause, "Không thể xóa tài liệu lúc này.");
      await load(page, true);
      setError(message);
      notify(message, { key: `delete-${materialId}`, variant: "error" });
    } finally {
      setDeletingId(null);
    }
  }

  const busy = uploadPhase !== "idle";
  return (
    <section id="study-coach-materials" className="mt-6 scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-card" data-testid="material-library" aria-busy={loading || busy}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div><p className="text-xs font-black uppercase tracking-wider text-brand-600">Tài liệu học tập</p><h2 className="mt-1 text-xl font-black">Tài liệu học tập của bạn</h2></div>
        <Button disabled={!processingEnabled} onClick={() => setUploadOpen((open) => !open)} aria-expanded={uploadOpen} aria-controls="study-coach-upload-form"><Plus className="size-4" /> Tải tài liệu</Button>
      </div>

      {!processingEnabled ? <p className="mt-4 rounded-2xl bg-amber-50 p-4 text-sm font-semibold text-amber-800">Dịch vụ xử lý tài liệu chưa được cấu hình đầy đủ. Bạn vẫn có thể sử dụng nội dung đã xử lý trước đó.</p> : null}

      {uploadOpen ? (
        <div id="study-coach-upload-form" className="mt-5 rounded-2xl border border-blue-100 bg-blue-50/60 p-4 sm:p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block text-sm font-bold text-slate-700" htmlFor="study-material-file">
              Tệp PDF (tối đa 10 MB)
              <FileInput ref={fileInputRef} id="study-material-file" type="file" accept="application/pdf,.pdf" disabled={busy} aria-describedby="study-material-file-help study-material-file-error" onChange={(event) => selectFile(event.target.files?.[0] ?? null)} className="mt-2 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm file:mr-3 file:rounded-lg file:border-0 file:bg-brand-50 file:px-3 file:py-2 file:font-bold file:text-brand-700" />
              <span id="study-material-file-help" className="mt-1 block text-xs font-normal text-slate-500">Hiện hỗ trợ tài liệu PDF.</span>
              {fileError ? <span id="study-material-file-error" role="alert" className="mt-1 block text-xs font-semibold text-rose-700">{fileError}</span> : null}
            </label>
            <Select label="Môn học" value={subjectId} disabled={busy || subjectsLoading} onChange={(event) => setSubjectId(event.target.value)}>
              <option value="">{subjectsLoading ? "Đang tải môn học..." : "Chọn môn học"}</option>
              {subjects.map((subject) => <option key={subject.id} value={subject.id}>{subject.vietnameseName || subject.name}</option>)}
            </Select>
          </div>
          {busy ? <div className="mt-4" aria-live="polite"><p className="text-sm font-bold text-brand-700">{uploadPhase === "authorizing" ? "Đang chuẩn bị tải lên..." : uploadPhase === "uploading" ? `Đang tải lên... ${uploadPercent}%` : uploadPhase === "confirming" ? "Đang xác nhận tệp..." : "AI đang phân tích tài liệu..."}</p>{uploadPhase === "uploading" ? <progress className="mt-2 h-2 w-full accent-blue-600" max={100} value={uploadPercent}>{uploadPercent}%</progress> : null}</div> : null}
          {uploadError ? <p role="alert" className="mt-4 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{uploadError}</p> : null}
          <div className="mt-4 flex flex-wrap gap-2"><Button disabled={!file || !subjectId || busy || Boolean(fileError)} onClick={() => void submitUpload()}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <UploadCloud className="size-4" />} Tải lên và xử lý</Button><Button variant="ghost" disabled={busy} onClick={() => setUploadOpen(false)}>Hủy</Button></div>
        </div>
      ) : null}

      <div className="mt-5 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto_auto]">
        <Input label="Tìm tài liệu" type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm theo tên tài liệu" className="h-11" />
        <Select label="Trạng thái học" value={learningFilter} disabled={mastery === null} onChange={(event) => setLearningFilter(event.target.value as LearningStatus | "ALL")}><option value="ALL">Tất cả</option>{Object.entries(learningLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</Select>
        <Select label="Sắp xếp" value={sort} onChange={(event) => setSort(event.target.value)}><option value="priority">Ưu tiên học tiếp</option><option value="newest">Tài liệu mới nhất</option><option value="name">Tên tài liệu</option></Select>
      </div>
      <p className="mt-2 text-xs text-slate-500">Tìm kiếm và lọc trên toàn bộ thư viện đã tải. {mastery === null ? "Tiến độ chưa khả dụng; bộ lọc trạng thái học tạm tắt." : "Mỗi tài liệu có kết quả riêng, kể cả khi trùng tên."}</p>
      {loading ? <MaterialSkeleton /> : null}
      {!loading && error ? <div className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 p-5" role="alert"><p className="font-bold text-rose-800">{error}</p><Button variant="outline" className="mt-3" onClick={() => void load(page)}><RotateCcw className="size-4" /> Thử lại</Button></div> : null}
      {!loading && !loadFailed && result?.items.length === 0 ? <div className="mt-5 rounded-2xl bg-slate-50 p-6 text-center"><FileText className="mx-auto size-8 text-slate-400" /><p className="mt-3 font-black text-slate-800">{allMaterials.length ? "Không tìm thấy tài liệu phù hợp" : "Bạn chưa có tài liệu học tập"}</p><p className="mt-1 text-sm text-slate-500">{allMaterials.length ? "Thử tên khác hoặc bỏ bộ lọc." : "Tải lên tài liệu đầu tiên để bắt đầu học cùng Study Coach."}</p></div> : null}
      {!loading && !loadFailed && result?.items.length ? <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{result.items.map((material) => <MaterialCard key={material.id} material={material} concepts={mastery?.filter((item) => item.documentId === material.id) ?? null} attempts={history?.filter((item) => item.document.id === material.id) ?? null} capabilities={capabilities} processing={processingId === material.id} cancelling={cancellingId === material.id} deleting={deletingId === material.id} onOpen={() => router.push(`/student/study-coach/materials/${material.id}`)} onProcess={() => void processMaterial(material.id)} onCancel={() => void cancelMaterial(material.id)} onDelete={() => void deleteMaterial(material.id)} onFlashcards={() => router.push(`/student/study-coach/materials/${encodeURIComponent(material.id)}/flashcards`)} onMastery={() => router.push(`/student/study-coach/materials/${encodeURIComponent(material.id)}/mastery`)} />)}</div> : null}
      {!loading && !loadFailed && result && result.meta.totalPages > 1 ? <nav className="mt-5 flex items-center justify-between gap-3" aria-label="Phân trang tài liệu"><Button variant="outline" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Trang trước</Button><span className="text-sm font-bold text-slate-600">Trang {result.meta.page}/{result.meta.totalPages} · {result.meta.total} tài liệu</span><Button variant="outline" disabled={page >= result.meta.totalPages} onClick={() => setPage((value) => value + 1)}>Trang sau</Button></nav> : null}
      {confirmDialog}
    </section>
  );
}

function MaterialCard({ material, concepts, attempts, capabilities, processing, cancelling, deleting, onOpen, onProcess, onCancel, onDelete, onFlashcards, onMastery }: { material: StudyCoachMaterial; concepts: ConceptMasteryView[] | null; attempts: StudyCoachQuizHistoryItem[] | null; capabilities: StudyCoachCapabilities; processing: boolean; cancelling: boolean; deleting: boolean; onOpen: () => void; onProcess: () => void; onCancel: () => void; onDelete: () => void; onFlashcards: () => void; onMastery: () => void }) {
  const failure = publicFailureMessage(material.failureCode);
  const canProcess = material.lifecycle === "UPLOAD_PENDING" || material.lifecycle === "READY_TO_PROCESS" || material.lifecycle === "FAILED" || material.lifecycle === "CANCELLED";
  const canDelete = material.lifecycle === "UPLOAD_PENDING" || material.lifecycle === "FAILED" || material.lifecycle === "CANCELLED";
  const busy = processing || cancelling || deleting;
  return <article className="flex min-h-64 flex-col rounded-2xl border border-slate-200 p-4" data-testid={`material-${material.lifecycle.toLowerCase()}`}>
    <span className={`w-fit rounded-full border px-2.5 py-1 text-xs font-black ${materialLifecycleTones[material.lifecycle]}`} aria-live={material.lifecycle === "PROCESSING" ? "polite" : undefined}>{materialLifecycleLabels[material.lifecycle]}</span>
    <h3 title={material.title} className="mt-3 line-clamp-2 break-words font-black text-slate-950 [overflow-wrap:anywhere]">{material.title}</h3>
    {material.readyForStudy ? concepts ? <div className="mt-3 space-y-3"><p className="text-sm font-bold text-slate-700">{concepts.length} nội dung kiến thức · {learningLabels[learningStatus(concepts)]}</p><MasteryDistribution items={concepts} compact /><p className="text-xs text-slate-500">{summarizeConcepts(concepts).evaluated}/{concepts.length} nội dung đã đủ thông tin đánh giá</p>{attempts ? <p className="text-xs text-slate-600">{practiceAccuracy(attempts) === null ? "Chưa có câu trả lời trong lịch sử được trả về" : `Trả lời đúng ${practiceAccuracy(attempts)}% · trong lịch sử tối đa 100 bài gần nhất`}</p> : <p className="text-xs text-slate-500">Chưa tải được kết quả luyện tập.</p>}</div> : <p className="mt-3 text-sm text-slate-500">Chưa tải được tiến độ tài liệu.</p> : null}
    <details className="mt-3 text-xs text-slate-500"><summary className="cursor-pointer py-1 font-bold">Thông tin tệp</summary><p className="mt-1 break-words [overflow-wrap:anywhere]">{material.title}</p><p className="mt-1">PDF · {formatFileSize(material.size)} · Tải lên {new Intl.DateTimeFormat("vi-VN").format(new Date(material.createdAt))}</p></details>
    {failure ? <p className="mt-2 text-xs text-rose-700">{failure}</p> : null}{material.lifecycle === "UPLOAD_PENDING" ? <p className="mt-2 text-xs text-slate-500">Tệp chưa được xác nhận. Thử xác nhận tải lên; nếu tệp chưa tải xong, hãy xóa mục này và tải lại.</p> : null}
    <div className="mt-auto flex flex-wrap gap-2 pt-4">
      <Button variant={material.readyForStudy ? "primary" : "outline"} disabled={deleting} onClick={onOpen}>{material.readyForStudy ? concepts && summarizeConcepts(concepts).practiced ? "Tiếp tục học" : "Bắt đầu học" : "Xem chi tiết"}</Button>
      {canProcess && capabilities.processing.enabled ? <Button variant="secondary" disabled={busy} onClick={onProcess}>{processing ? <LoaderCircle className="size-4 animate-spin" /> : null}{material.lifecycle === "UPLOAD_PENDING" ? "Xác nhận tải lên" : material.lifecycle === "FAILED" ? "Thử xử lý lại" : "Xử lý"}</Button> : null}
      {material.lifecycle === "PROCESSING" ? <Button variant="danger" disabled={busy} onClick={onCancel}>{cancelling ? <LoaderCircle className="size-4 animate-spin" /> : <XCircle className="size-4" />}{cancelling ? "Đang hủy..." : "Hủy xử lý"}</Button> : null}
      {canDelete ? <Button variant="danger" disabled={busy} onClick={onDelete}>{deleting ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />}{deleting ? "Đang xóa..." : "Xóa"}</Button> : null}
      {material.readyForStudy && capabilities.flashcards.enabled ? <Button variant="ghost" disabled={deleting} onClick={onFlashcards}>Thẻ ghi nhớ</Button> : null}
      {material.readyForStudy && capabilities.mastery.enabled ? <Button variant="ghost" disabled={deleting} onClick={onMastery}>Tiến độ</Button> : null}
    </div>
  </article>;
}

function MaterialSkeleton() {
  return <div className="mt-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-3" aria-live="polite" aria-label="Đang tải tài liệu">{[0, 1, 2].map((item) => <div key={item} className="h-64 animate-pulse rounded-2xl bg-slate-100" />)}</div>;
}
