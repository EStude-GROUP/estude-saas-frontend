"use client";

import { ArrowLeft, ArrowRight, BarChart3, BrainCircuit, FileText, Layers, LoaderCircle, Map, RotateCcw, Sparkles, Trash2, XCircle } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { useParams, useRouter } from "@/lib/portal-navigation";
import { StudentShell } from "@/components/student/student-shell";
import { DocumentQaButton, DocumentQaWorkspace } from "@/components/student/document-qa-workspace";
import { Button } from "@/components/ui/button";
import { studyCoachService } from "@/lib/study-coach-api";
import { formatFileSize, materialError, materialLifecycleLabels, materialLifecycleTones, publicFailureMessage } from "@/lib/study-coach-view";
import type { StudyCoachCapabilities, StudyCoachMaterial } from "@/types/study-coach";
import { StudyCoachPracticeGeneration } from "@/components/student/study-coach-practice-generation";
import { useConfirmation } from "@/components/ui/use-confirmation";



export function StudyCoachMaterialDetailPage() {
  const { confirm, confirmDialog } = useConfirmation();
  const { materialId } = useParams<{ materialId: string }>();
  const router = useRouter();
  const capabilitiesRef = useRef<StudyCoachCapabilities | null>(null);
  const [material, setMaterial] = useState<StudyCoachMaterial | null>(null);
  const [capabilities, setCapabilities] = useState<StudyCoachCapabilities | null>(null);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const load = useCallback(async (quiet = false) => {
    if (!quiet) setLoading(true);
    setError("");
    try {
      const nextCapabilities = capabilitiesRef.current ?? await studyCoachService.getCapabilities();
      capabilitiesRef.current = nextCapabilities;
      if (!nextCapabilities.materials.enabled) {
        setCapabilities(nextCapabilities);
        setMaterial(null);
        setError("Bạn chưa thể mở tài liệu lúc này. Hãy thử lại sau.");
        return;
      }
      const nextMaterial = await studyCoachService.getMaterial(materialId);
      setMaterial(nextMaterial);
      setCapabilities(nextCapabilities);
    } catch (cause) {
      setError(materialError(cause, "Không thể tải chi tiết tài liệu."));
    } finally {
      if (!quiet) setLoading(false);
    }
  }, [materialId]);

  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (material?.lifecycle !== "PROCESSING") return;
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void load(true);
    }, 4000);
    return () => window.clearInterval(timer);
  }, [load, material?.lifecycle]);

  async function processAgain() {
    if (!material || processing) return;
    setProcessing(true);
    setError("");
    try {
      if (material.uploadStatus === "PENDING") await studyCoachService.confirmMaterialUpload(material.id);
      await studyCoachService.processMaterial(material.id);
      await load(true);
    } catch (cause) {
      const message = materialError(cause, "Không thể xử lý tài liệu lúc này.");
      await load(true);
      setError(message);
    } finally {
      setProcessing(false);
    }
  }

  async function cancelProcessing() {
    if (!material || cancelling) return;
    if (!(await confirm({ title: "Hủy xử lý tài liệu", message: "Hủy xử lý tài liệu này? Bạn có thể bắt đầu xử lý lại sau.", confirmLabel: "Hủy xử lý", cancelLabel: "Giữ lại" }))) return;
    setCancelling(true);
    setError("");
    try {
      await studyCoachService.cancelMaterial(material.id);
      await load(true);
    } catch (cause) {
      const message = materialError(cause, "Không thể hủy xử lý tài liệu lúc này.");
      await load(true);
      setError(message);
    } finally {
      setCancelling(false);
    }
  }

  async function deleteMaterial() {
    if (!material || deleting) return;
    if (!(await confirm({ title: "Xóa tài liệu", message: "Xóa tài liệu này? Tệp đã tải lên và dữ liệu xử lý liên quan sẽ bị xóa vĩnh viễn.", confirmLabel: "Xóa", tone: "danger" }))) return;
    setDeleting(true);
    setError("");
    try {
      await studyCoachService.deleteMaterial(material.id);
      router.push("/student/study-coach");
    } catch (cause) {
      setError(materialError(cause, "Không thể xóa tài liệu lúc này."));
      setDeleting(false);
    }
  }

  const materialPath = material
    ? `/student/study-coach/materials/${encodeURIComponent(material.id)}`
    : "";
  const failure = publicFailureMessage(material?.failureCode ?? null);
  const activityCount = [capabilities?.knowledgeMap.enabled, capabilities?.flashcards.enabled, capabilities?.quiz.enabled].filter(Boolean).length;
  return <StudentShell><DocumentQaWorkspace key={materialId} source={material?.uploadStatus === "READY" ? { kind: "own", id: material.id, name: material.title } : null}>
    <Button variant="plain" type="button" onClick={() => router.push("/student/study-coach")} className="inline-flex items-center gap-1 text-sm font-bold text-slate-500 focus:outline-none focus:ring-4 focus:ring-blue-100"><ArrowLeft className="size-4" /> Quay lại Study Coach</Button>
    {loading ? <DetailSkeleton /> : error && !material ? <StatePanel message={error} onRetry={() => void load()} /> : material && capabilities ? <div data-testid="material-detail">
      <header aria-label="Thông tin tài liệu" className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 basis-full gap-3 [@container(min-width:900px)]:flex-1 [@container(min-width:900px)]:basis-0">
            <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-blue-50 text-brand-700"><FileText className="size-5" /></span>
            <div className="min-w-0">
              <h1 className="break-words text-xl font-black leading-7 text-slate-950 [overflow-wrap:anywhere] sm:text-2xl sm:leading-8">{material.title}</h1>
              <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs leading-5 text-slate-500"><Meta label="Loại tài liệu" value="PDF" /><Meta label="Kích thước" value={formatFileSize(material.size)} /><Meta label="Số trang" value={material.pageCount === null ? "Số trang đang cập nhật" : `${material.pageCount} trang`} /><Meta label="Ngày tải lên" value={`Tải lên ${new Intl.DateTimeFormat("vi-VN").format(new Date(material.createdAt))}`} /></dl>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <span className={`inline-flex rounded-full border px-2.5 py-1 text-xs font-bold ${materialLifecycleTones[material.lifecycle]}`} aria-live={material.lifecycle === "PROCESSING" ? "polite" : undefined}>{materialLifecycleLabels[material.lifecycle]}</span>
            {material.uploadStatus === "READY" ? <DocumentQaButton>Hỏi AI về tài liệu</DocumentQaButton> : null}
          </div>
        </div>
      </header>

      {error ? <p role="alert" className="mt-4 rounded-2xl bg-rose-50 p-4 text-sm font-semibold text-rose-700">{error}</p> : null}
      {!material.readyForStudy ? <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5" aria-live="polite"><h2 className="font-black text-slate-900">Chưa thể bắt đầu học</h2><p className="mt-2 text-sm leading-6 text-slate-500">{materialLifecycleLabels[material.lifecycle]}</p>{failure ? <p className="mt-2 text-sm text-rose-700">{failure}</p> : null}{material.lifecycle === "UPLOAD_PENDING" ? <p className="mt-2 text-sm text-slate-500">Thử xác nhận tệp đã tải lên. Nếu chưa tải xong, hãy xóa mục này và tải lại PDF.</p> : null}<div className="mt-4 flex flex-wrap gap-2">{(material.lifecycle === "UPLOAD_PENDING" || material.lifecycle === "READY_TO_PROCESS" || material.lifecycle === "FAILED" || material.lifecycle === "CANCELLED") && capabilities.processing.enabled ? <Button disabled={processing || deleting} onClick={() => void processAgain()}>{processing ? <LoaderCircle className="size-4 animate-spin" /> : <RotateCcw className="size-4" />} {material.lifecycle === "UPLOAD_PENDING" ? "Xác nhận tải lên" : material.lifecycle === "READY_TO_PROCESS" ? "Chuẩn bị nội dung" : "Thử lại"}</Button> : null}{material.lifecycle === "PROCESSING" ? <Button variant="danger" disabled={cancelling} onClick={() => void cancelProcessing()}>{cancelling ? <LoaderCircle className="size-4 animate-spin" /> : <XCircle className="size-4" />} {cancelling ? "Đang hủy..." : "Hủy xử lý"}</Button> : null}{material.lifecycle === "UPLOAD_PENDING" || material.lifecycle === "FAILED" || material.lifecycle === "CANCELLED" ? <Button variant="danger" disabled={processing || deleting} onClick={() => void deleteMaterial()}>{deleting ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />} {deleting ? "Đang xóa..." : "Xóa tài liệu"}</Button> : null}</div>{!capabilities.processing.enabled ? <p className="mt-3 text-sm font-semibold text-amber-700">Study Coach chưa thể chuẩn bị nội dung mới. Bạn hãy thử lại sau.</p> : null}</section> : <>
        <section className="mt-5" aria-label="Hành động học tập">
          <h2 className="text-base font-black text-slate-950">Học từ tài liệu</h2>
          {activityCount > 0 ? <div className={`mt-3 grid gap-3 ${activityCount === 3 ? "[@container(min-width:720px)]:grid-cols-3" : activityCount === 2 ? "[@container(min-width:560px)]:grid-cols-2" : ""}`}>
            {capabilities.knowledgeMap.enabled ? <Action label="Khám phá kiến thức" description="Xem nội dung chính và mối liên hệ." icon={Map} primary onClick={() => router.push(`${materialPath}/knowledge-map`)} /> : null}
            {capabilities.flashcards.enabled ? <Action label="Ôn thẻ ghi nhớ" description="Ghi nhớ kiến thức qua từng thẻ." icon={Layers} primary={!capabilities.knowledgeMap.enabled} onClick={() => router.push(`${materialPath}/flashcards`)} /> : null}
            {capabilities.quiz.enabled ? <Action label="Làm bài luyện" description="Thử sức với câu hỏi từ tài liệu." icon={BrainCircuit} primary={!capabilities.knowledgeMap.enabled && !capabilities.flashcards.enabled} onClick={() => router.push(`${materialPath}/quiz`)} /> : null}
          </div> : null}
          {capabilities.mastery.enabled || capabilities.insights.enabled ? <div className="mt-3 flex flex-wrap gap-x-2 gap-y-1">
            {capabilities.mastery.enabled ? <Button variant="ghost" className="!h-auto min-h-10 py-2" onClick={() => router.push(`${materialPath}/mastery`)}><BarChart3 className="size-4" />Xem tiến độ<ArrowRight className="size-3.5" /></Button> : null}
            {capabilities.insights.enabled ? <Button variant="ghost" className="!h-auto min-h-10 py-2" onClick={() => router.push(`${materialPath}/insights`)}><Sparkles className="size-4" />Xem nhận xét<ArrowRight className="size-3.5" /></Button> : null}
          </div> : null}
          {!capabilities.knowledgeMap.enabled && !capabilities.flashcards.enabled && !capabilities.quiz.enabled && !capabilities.mastery.enabled && !capabilities.insights.enabled ? <p className="mt-2 text-sm text-slate-500">Các hoạt động học tập chưa được mở cho tài liệu này.</p> : null}
        </section>
        <StudyCoachPracticeGeneration materialId={material.id} enabled={capabilities.processing.enabled} />
      </>}
    </div> : null}
    {confirmDialog}
  </DocumentQaWorkspace></StudentShell>;
}

function Meta({ label, value }: { label: string; value: string }) { return <div><dt className="sr-only">{label}</dt><dd>{value}</dd></div>; }
function Action({ label, description, icon: Icon, primary, onClick }: { label: string; description: string; icon: typeof Map; primary?: boolean; onClick: () => void }) {
  return <Button variant="plain" type="button" onClick={onClick} className={`group flex min-h-20 min-w-0 items-center gap-3 rounded-xl border p-4 text-left transition hover:border-brand-300 focus-visible:ring-4 focus-visible:ring-blue-100 ${primary ? "border-blue-200 bg-blue-50/70" : "border-slate-200 bg-white hover:bg-slate-50"}`}>
    <span className={`grid size-10 shrink-0 place-items-center rounded-xl text-brand-700 ${primary ? "bg-white" : "bg-blue-50"}`}><Icon className="size-5" /></span>
    <span className="min-w-0 flex-1"><span className="block text-sm font-black text-slate-900">{label}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{description}</span></span>
    <ArrowRight className="size-4 shrink-0 text-slate-400 transition group-hover:text-brand-600" />
  </Button>;
}
function DetailSkeleton() { return <div className="mt-4 animate-pulse rounded-3xl border border-slate-200 bg-white p-8" aria-label="Đang tải chi tiết tài liệu"><div className="h-4 w-28 rounded bg-slate-100" /><div className="mt-4 h-8 w-2/3 rounded bg-slate-100" /><div className="mt-8 grid grid-cols-2 gap-4"><div className="h-16 rounded bg-slate-100" /><div className="h-16 rounded bg-slate-100" /></div></div>; }
function StatePanel({ message, onRetry }: { message: string; onRetry: () => void }) { return <section className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-6" role="alert"><h1 className="text-xl font-black text-rose-800">Không thể mở tài liệu</h1><p className="mt-2 text-sm text-rose-700">{message}</p><Button variant="outline" className="mt-4" onClick={onRetry}><RotateCcw className="size-4" /> Thử lại</Button></section>; }
