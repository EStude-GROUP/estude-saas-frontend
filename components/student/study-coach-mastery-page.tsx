"use client";

import { ArrowLeft, ArrowRight, ChevronDown, Target } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "@/lib/portal-navigation";
import { StudentShell } from "@/components/student/student-shell";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/form-control";
import { Pagination } from "@/components/ui/pagination";
import { studyCoachService } from "@/lib/study-coach-api";
import { difficultyLabels, materialLifecycleLabels, masteryTones, studentError } from "@/lib/study-coach-view";
import { conceptAdvice, learningSummary, masteryStates, practiceAccuracy, progressLabels, sortConcepts, summarizeConcepts } from "@/lib/study-coach-progress";
import { AssessmentExplanation, LearningError, LearningSkeleton, MasteryDistribution, PracticeTrend } from "@/components/student/study-coach-progress-ui";
import type { ConceptMasteryResult, ConceptMasteryState, ConceptMasteryView, StudyCoachCapabilities, StudyCoachMaterial, StudyCoachQuizHistoryItem } from "@/types/study-coach";

const CONCEPTS_PER_PAGE = 10;
const scoreColors: Record<ConceptMasteryState, string> = {
  STRONG: "bg-emerald-500", PROFICIENT: "bg-blue-500", DEVELOPING: "bg-amber-400", NEEDS_SUPPORT: "bg-rose-500", NEW: "bg-slate-300",
};

export function StudyCoachMasteryPage() {
  const router = useRouter();
  const { materialId: documentId } = useParams<{ materialId: string }>();
  const [material, setMaterial] = useState<StudyCoachMaterial | null>(null);
  const [capabilities, setCapabilities] = useState<StudyCoachCapabilities | null>(null);
  const [result, setResult] = useState<ConceptMasteryResult | null>(null);
  const [history, setHistory] = useState<StudyCoachQuizHistoryItem[] | null>(null);
  const [filter, setFilter] = useState<ConceptMasteryState | "ALL">("ALL");
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [historyError, setHistoryError] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const request = useRef(0);
  const historyRequest = useRef(0);
  const detailRef = useRef<HTMLElement>(null);
  const load = useCallback(async () => {
    const version = ++request.current;
    setLoading(true); setError(""); setHistoryError(false); setHistoryLoading(false);
    setResult(null); setHistory(null); setMaterial(null); setFilter("ALL"); setPage(1);
    if (!documentId) { setLoading(false); return; }
    try {
      const [m, caps] = await Promise.all([studyCoachService.getMaterial(documentId), studyCoachService.getCapabilities()]);
      if (request.current !== version) return;
      setMaterial(m); setCapabilities(caps);
      if (m.readyForStudy && caps.mastery.enabled) {
        const [progress, completed] = await Promise.allSettled([
          studyCoachService.getMastery({ documentId }),
          caps.quiz.enabled ? studyCoachService.getQuizHistory(documentId) : Promise.resolve(null),
        ]);
        if (request.current !== version) return;
        if (progress.status === "rejected") throw progress.reason;
        setResult(progress.value);
        if (completed.status === "fulfilled") setHistory(completed.value?.items.filter((item) => item.document.id === documentId) ?? null);
        else setHistoryError(true);
      }
    } catch (cause) {
      if (request.current === version) setError(studentError(cause, "Không thể tải tiến độ học tập."));
    } finally { if (request.current === version) setLoading(false); }
  }, [documentId]);
  useEffect(() => {
    const current = request;
    void load();
    return () => { current.current++; };
  }, [load]);

  async function retryHistory() {
    if (historyLoading || !documentId || !capabilities?.quiz.enabled) return;
    const version = request.current;
    const attempt = ++historyRequest.current;
    setHistoryLoading(true);
    try {
      const completed = await studyCoachService.getQuizHistory(documentId);
      if (version !== request.current || attempt !== historyRequest.current) return;
      setHistory(completed.items.filter((item) => item.document.id === documentId)); setHistoryError(false);
    } catch {
      if (version === request.current && attempt === historyRequest.current) setHistoryError(true);
    } finally {
      if (version === request.current && attempt === historyRequest.current) setHistoryLoading(false);
    }
  }

  const items = useMemo(() => result?.items.filter((item) => item.documentId === documentId) ?? [], [result, documentId]);
  const ordered = useMemo(() => sortConcepts(items), [items]);
  const visible = useMemo(() => ordered.filter((item) => filter === "ALL" || item.state === filter), [ordered, filter]);
  const summary = summarizeConcepts(items);
  const accuracy = history === null ? null : practiceAccuracy(history);
  const totalPages = Math.max(1, Math.ceil(visible.length / CONCEPTS_PER_PAGE));
  const currentPage = Math.min(page, totalPages);
  const shown = visible.slice((currentPage - 1) * CONCEPTS_PER_PAGE, currentPage * CONCEPTS_PER_PAGE);
  const priorities = ordered.filter((item) => item.state === "NEEDS_SUPPORT").slice(0, 3);
  const path = `/student/study-coach/materials/${encodeURIComponent(documentId ?? "")}`;
  const practiceHref = capabilities?.quiz.enabled ? `${path}/quiz` : capabilities?.flashcards.enabled ? `${path}/flashcards` : capabilities?.knowledgeMap.enabled ? `${path}/knowledge-map` : null;
  let guidance = learningSummary(items);
  if (!summary.total) guidance = "Tài liệu chưa có nội dung để theo dõi. Hãy quay lại tài liệu.";
  else if (!capabilities?.quiz.enabled) {
    if (capabilities?.flashcards.enabled) guidance = "Bạn có thể ôn lại bằng thẻ ghi nhớ. Mức độ nắm vững chỉ cập nhật khi có kết quả bài luyện.";
    else if (capabilities?.knowledgeMap.enabled) guidance = "Bạn có thể xem lại kiến thức trong tài liệu. Mức độ nắm vững chỉ cập nhật khi có kết quả bài luyện.";
    else guidance = "Bạn có thể xem lại chi tiết từng nội dung bên dưới. Các hoạt động luyện tập hiện chưa được bật.";
  } else if (summary.practiced) {
    if (priorities.length) guidance = conceptAdvice(priorities[0]);
    else if (summary.counts.NEW) guidance = "Tiếp tục luyện tập để có thêm thông tin đánh giá các nội dung còn lại.";
    else if (summary.mastered === summary.total) guidance = "Ôn lại kiến thức đã nắm vững để ghi nhớ lâu hơn.";
    else guidance = "Tiếp tục luyện tập để củng cố mức độ hiểu bài hiện tại.";
  }
  function chooseFilter(value: ConceptMasteryState | "ALL", focus = false) {
    setFilter(value); setPage(1);
    if (focus) {
      detailRef.current?.scrollIntoView({ block: "start" });
      detailRef.current?.focus({ preventScroll: true });
    }
  }
  function changePage(next: number) {
    setPage(next);
    detailRef.current?.scrollIntoView({ block: "start" });
  }

  return <StudentShell><div data-testid="mastery-overview" className="min-w-0">
    <header>
      <Button variant="ghost" onClick={() => router.push(documentId ? path : "/student/study-coach")}><ArrowLeft className="size-4" /> Quay lại tài liệu</Button>
      <h1 className="mt-3 text-2xl font-black text-slate-950">Tiến độ học tập của bạn</h1>
      <p className="mt-1 break-words text-sm text-slate-500 [overflow-wrap:anywhere]">{material?.title ?? "Kết quả theo từng tài liệu học tập"}</p>
    </header>
    {loading ? <LearningSkeleton /> : error ? <LearningError message={error} onRetry={() => void load()} /> : !documentId ? <section className="mt-5 rounded-2xl border bg-white p-6"><Target className="size-7 text-brand-600" /><h2 className="mt-3 text-lg font-black">Chọn tài liệu để xem tiến độ</h2><p className="mt-2 text-sm text-slate-500">Kết quả của mỗi tài liệu được theo dõi riêng.</p><Button className="mt-4" onClick={() => router.push("/student/study-coach#study-coach-materials")}>Xem danh sách tài liệu</Button></section> : !material?.readyForStudy ? <section className="mt-5 rounded-2xl border bg-white p-6"><h2 className="font-black">{material ? materialLifecycleLabels[material.lifecycle] : "Chưa mở được tài liệu"}</h2><p className="mt-2 text-sm text-slate-600">Tiến độ xuất hiện sau khi tài liệu được xử lý xong và bạn bắt đầu học.</p><Button variant="outline" className="mt-4" onClick={() => router.push(path)}>Xem trạng thái tài liệu</Button></section> : !capabilities?.mastery.enabled ? <p className="mt-5 rounded-xl bg-slate-50 p-5">Theo dõi tiến độ hiện chưa được bật.</p> : result ? <>
      <section className="mt-5 grid gap-5 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 lg:grid-cols-2 lg:gap-8" aria-label="Tổng quan học tập">
        <div>
          <h2 className="text-base font-black text-slate-950">Bạn đã luyện đến đâu?</h2>
          <p className="mt-2 text-sm text-slate-600"><strong className="mr-2 text-2xl font-black text-slate-950">{summary.total ? <>{summary.practiced}<span className="text-base font-semibold text-slate-400"> / {summary.total}</span></> : "—"}</strong>nội dung đã có kết quả luyện tập</p>
          {summary.total > 0 ? <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label="Phạm vi kiến thức đã luyện tập" aria-valuemin={0} aria-valuemax={summary.total} aria-valuenow={summary.practiced} aria-valuetext={`${summary.practiced} trên ${summary.total} nội dung đã luyện tập`}><div className="h-full bg-brand-600" style={{ width: `${summary.practiced / summary.total * 100}%` }} /></div> : null}
          <p className="mt-2 text-xs leading-5 text-slate-500">Phạm vi đã luyện tập, chưa phải xác nhận hoàn thành tài liệu.</p>
          <div className="mt-4 flex flex-wrap items-baseline justify-between gap-2 border-t border-slate-100 pt-3">
            <h3 className="text-sm font-bold text-slate-700">Tỷ lệ trả lời đúng</h3><span className="text-xl font-black text-slate-950">{accuracy === null ? "—" : `${accuracy}%`}</span>
          </div>
          <p className="mt-1 text-xs leading-5 text-slate-500">{historyError ? "Chưa tải được lịch sử bài luyện." : !capabilities.quiz.enabled ? "Hoạt động bài luyện hiện chưa được bật." : history?.length ? accuracy === null ? "Chưa có câu đã trả lời trong các bài đã nộp." : "Trên số câu đã trả lời · tối đa 100 bài gần nhất." : "Chưa có bài luyện đã nộp để tính tỷ lệ đúng."}</p>
        </div>
        <div className="border-t border-slate-100 pt-4 lg:border-l lg:border-t-0 lg:pl-8 lg:pt-0">
          <h2 className="text-base font-black text-slate-950">Mức độ nắm vững kiến thức</h2>
          <p className="mb-3 mt-2 text-sm text-slate-600"><strong className="mr-2 text-2xl font-black text-slate-950">{summary.total ? <>{summary.mastered}<span className="text-base font-semibold text-slate-400"> / {summary.total}</span></> : "—"}</strong>nội dung đã nắm vững</p>
          <MasteryDistribution items={items} compact />
          {summary.total > 0 ? <p className="mt-3 text-xs leading-5 text-slate-500">{summary.evaluated}/{summary.total} nội dung đã đủ thông tin đánh giá. Mức độ nắm vững được cập nhật từ kết quả bài luyện.</p> : null}
        </div>
      </section>

      <section className={`mt-4 rounded-xl border p-4 sm:p-5 ${summary.support ? "border-rose-100 bg-rose-50/60" : "border-blue-100 bg-blue-50/60"}`} aria-label="Định hướng học tập">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0 flex-1 basis-64">
            <h2 className="text-base font-black text-slate-950">{!summary.total ? "Tài liệu chưa có nội dung để đánh giá" : !summary.practiced ? "Bắt đầu hành trình học tập của bạn!" : summary.support ? `Ưu tiên củng cố ${summary.support} nội dung cần ôn lại` : "Bạn nên học gì tiếp theo?"}</h2>
            <p className="mt-2 text-sm leading-6 text-slate-600">{guidance}</p>
            {priorities.length ? <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm font-semibold text-rose-800" aria-label="Nội dung cần ưu tiên">{priorities.map((item) => <li key={item.conceptId} title={item.conceptName} className="max-w-full truncate sm:max-w-sm">{item.conceptName}</li>)}</ul> : null}
          </div>
          {summary.total > 0 && practiceHref ? <Button className="shrink-0 self-center" onClick={() => router.push(practiceHref)}>{capabilities.quiz.enabled ? summary.practiced ? "Tiếp tục luyện tập" : "Bắt đầu luyện tập" : capabilities.flashcards.enabled ? "Ôn thẻ ghi nhớ" : "Khám phá kiến thức"}<ArrowRight className="size-4" /></Button> : null}
        </div>
        {summary.support > 0 ? <Button variant="plain" className="mt-2 min-h-10 text-sm font-bold text-rose-800" onClick={() => chooseFilter("NEEDS_SUPPORT", true)}>Xem nội dung cần ôn <ArrowRight className="ml-1 inline size-3.5" /></Button> : summary.counts.NEW > 0 && summary.practiced > 0 ? <Button variant="plain" className="mt-2 min-h-10 text-sm font-bold text-brand-700" onClick={() => chooseFilter("NEW", true)}>Xem nội dung chưa đủ đánh giá <ArrowRight className="ml-1 inline size-3.5" /></Button> : null}
        {summary.total > 0 && practiceHref ? <p className="mt-1 text-xs leading-5 text-slate-500">Hoạt động học áp dụng cho toàn bộ tài liệu.</p> : null}
      </section>

      <section ref={detailRef} tabIndex={-1} className="mt-6 scroll-mt-24 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-300" aria-label="Tiến độ theo từng nội dung">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h2 className="text-lg font-black text-slate-950">Tiến độ theo từng nội dung</h2><p className="mt-1 text-xs leading-5 text-slate-500">Nội dung cần ôn được xếp trước. Mở từng dòng để xem chi tiết.</p></div>
          <div className="w-full sm:w-80"><Select label="Mức độ nắm vững" value={filter} onChange={(event) => chooseFilter(event.target.value as ConceptMasteryState | "ALL")}>{(["ALL", ...masteryStates] as const).map((value) => <option key={value} value={value}>{value === "ALL" ? "Tất cả" : progressLabels[value]} ({value === "ALL" ? items.length : summary.counts[value]})</option>)}</Select></div>
        </div>
        {visible.length ? <>
          <div className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white">{shown.map((item) => <ConceptProgressRow key={item.conceptId} item={item} />)}</div>
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 text-xs text-slate-500"><span>Hiển thị {(currentPage - 1) * CONCEPTS_PER_PAGE + 1}–{Math.min(currentPage * CONCEPTS_PER_PAGE, visible.length)} / {visible.length} nội dung</span>{totalPages > 1 ? <div className="[&_button]:!min-h-10 [&_button]:!min-w-10"><Pagination page={currentPage} totalPages={totalPages} onChange={changePage} /></div> : null}</div>
        </> : <p className="mt-4 rounded-xl bg-slate-50 p-5 text-sm text-slate-600">{items.length ? "Không có nội dung thuộc mức đã chọn." : "Tài liệu chưa có nội dung để theo dõi. Hãy quay lại tài liệu."}</p>}
      </section>

      {historyError ? <div role="alert" className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4"><p className="text-sm text-rose-800">Chưa tải được lịch sử bài luyện. Bạn vẫn có thể xem mức độ hiểu bài hiện tại.</p><Button variant="outline" disabled={historyLoading} onClick={() => void retryHistory()}>{historyLoading ? "Đang tải lịch sử…" : "Thử lại"}</Button></div> : history ? <details className="mt-5"><summary className="cursor-pointer py-3 text-sm font-bold text-slate-700">Kết quả bài luyện đã nộp <span className="font-normal text-slate-500">· tối đa 100 bài gần nhất</span></summary><PracticeTrend history={history} onOpen={(href) => router.push(href)} /></details> : null}
      <details className="mt-3 border-t border-slate-200 py-3"><summary className="cursor-pointer text-sm font-bold text-slate-700">Hoạt động học tập bổ sung</summary><dl className="mt-3 grid grid-cols-2 gap-4 text-sm"><div><dt>Lượt ôn thẻ đã hoàn thành</dt><dd className="mt-1 font-black">{result.activity.flashcardSessionCount ?? "—"}</dd></div><div><dt>Bài luyện đã hoàn thành</dt><dd className="mt-1 font-black">{result.activity.quizCompletionCount ?? "—"}</dd></div></dl></details>
      <AssessmentExplanation />
    </> : null}
  </div></StudentShell>;
}

function ConceptProgressRow({ item }: { item: ConceptMasteryView }) {
  const classified = item.state !== "NEW";
  const score = Math.round(item.masteryScore * 100);
  const updated = Date.parse(item.updatedAt);
  return <article data-testid="mastery-concept" className="min-w-0 border-b border-slate-100 last:border-0"><details className="group">
    <summary className="relative flex cursor-pointer list-none flex-wrap items-center justify-between gap-x-5 gap-y-3 p-4 pr-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-300 [&::-webkit-details-marker]:hidden">
      <span className="min-w-0 flex-1 basis-64"><span className="block break-words text-sm font-bold text-slate-950 [overflow-wrap:anywhere]">{item.conceptName}</span><span className="mt-1 block text-xs leading-5 text-slate-500">{item.evidenceCount > 0 ? "Đã có kết quả luyện tập" : "Chưa có kết quả luyện tập"}</span></span>
      <span className="flex min-w-0 flex-wrap items-center gap-3 sm:gap-5"><span className={`inline-flex max-w-full rounded-full border px-2.5 py-1 text-xs font-semibold ${masteryTones[item.state]}`}>{progressLabels[item.state]}</span>{classified ? <span className="block w-32"><span className="block text-xs font-semibold text-slate-700">Mức hiểu bài: {score}%</span><span className="mt-1.5 block h-1.5 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label={`Mức độ hiểu bài ${item.conceptName}`} aria-valuenow={score} aria-valuemin={0} aria-valuemax={100}><span className={`block h-full ${scoreColors[item.state]}`} style={{ width: `${item.masteryScore * 100}%` }} /></span></span> : null}</span>
      <ChevronDown className="absolute right-4 top-5 size-4 text-slate-400 transition group-open:rotate-180" />
    </summary>
    <div className="border-t border-slate-100 bg-slate-50/60 p-4"><p className="text-sm leading-6 text-slate-700">{conceptAdvice(item)}</p><dl className="mt-3 grid gap-3 text-xs sm:grid-cols-3"><div><dt className="font-semibold text-slate-500">Kết quả luyện tập</dt><dd className="mt-1 leading-5 text-slate-700">{classified ? "Đã có đủ kết quả để đánh giá" : "Hãy luyện tập thêm để được đánh giá"}</dd></div><div><dt className="font-semibold text-slate-500">Độ khó phù hợp</dt><dd className="mt-1 text-slate-700">{difficultyLabels[item.targetDifficulty]}</dd></div><div><dt className="font-semibold text-slate-500">Dữ liệu cập nhật</dt><dd className="mt-1 text-slate-700">{Number.isFinite(updated) ? new Date(updated).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" }) : "Chưa có thông tin"}</dd></div></dl></div>
  </details></article>;
}
