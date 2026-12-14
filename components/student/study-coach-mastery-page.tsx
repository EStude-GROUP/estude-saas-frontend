"use client";

import { ArrowLeft, ArrowRight, BookOpen, Target } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "@/lib/portal-navigation";
import { StudentShell } from "@/components/student/student-shell";
import { Button } from "@/components/ui/button";
import { studyCoachService } from "@/lib/study-coach-api";
import { materialLifecycleLabels, studentError } from "@/lib/study-coach-view";
import { conceptAdvice, learningSummary, masteryStates, practiceAccuracy, progressLabels, sortConcepts, summarizeConcepts } from "@/lib/study-coach-progress";
import { AssessmentExplanation, LearningError, LearningMetrics, LearningSkeleton, MasteryDistribution, PracticeTrend } from "@/components/student/study-coach-progress-ui";
import type { ConceptMasteryResult, ConceptMasteryState, ConceptMasteryView, StudyCoachCapabilities, StudyCoachMaterial, StudyCoachQuizHistoryItem } from "@/types/study-coach";

export function StudyCoachMasteryPage() {
  const router = useRouter();
  const { materialId: documentId } = useParams<{ materialId: string }>();
  const [material, setMaterial] = useState<StudyCoachMaterial | null>(null);
  const [capabilities, setCapabilities] = useState<StudyCoachCapabilities | null>(null);
  const [result, setResult] = useState<ConceptMasteryResult | null>(null);
  const [history, setHistory] = useState<StudyCoachQuizHistoryItem[] | null>(null);
  const [filter, setFilter] = useState<ConceptMasteryState | "ALL">("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [historyError, setHistoryError] = useState(false);
  const load = useCallback(async () => {
    setLoading(true); setError(""); setHistoryError(false); setResult(null); setHistory(null); setMaterial(null); setFilter("ALL");
    if (!documentId) { setLoading(false); return; }
    try {
      const [m, caps] = await Promise.all([studyCoachService.getMaterial(documentId), studyCoachService.getCapabilities()]);
      setMaterial(m); setCapabilities(caps);
      if (m.readyForStudy && caps.mastery.enabled) {
        const [progress, completed] = await Promise.allSettled([studyCoachService.getMastery({ documentId }), caps.quiz.enabled ? studyCoachService.getQuizHistory(documentId) : Promise.resolve(null)]);
        if (progress.status === "rejected") throw progress.reason;
        setResult(progress.value);
        if (completed.status === "fulfilled") setHistory(completed.value?.items.filter((item) => item.document.id === documentId) ?? null); else setHistoryError(true);
      }
    } catch (cause) { setError(studentError(cause, "Không thể tải tiến độ học tập.")); }
    finally { setLoading(false); }
  }, [documentId]);
  useEffect(() => { void load(); }, [load]);
  const items = useMemo(() => result?.items ?? [], [result]);
  const visible = useMemo(() => sortConcepts(items.filter((item) => filter === "ALL" || item.state === filter)), [items, filter]);
  const summary = summarizeConcepts(items);
  const accuracy = history === null ? null : practiceAccuracy(history);
  const path = `/student/study-coach/materials/${encodeURIComponent(documentId ?? "")}`;
  const practiceHref = capabilities?.quiz.enabled ? `${path}/quiz` : capabilities?.flashcards.enabled ? `${path}/flashcards` : capabilities?.knowledgeMap.enabled ? `${path}/knowledge-map` : null;
  return <StudentShell><div data-testid="mastery-overview" className="min-w-0">
    <header><Button variant="ghost" onClick={() => router.push(documentId ? path : "/student/study-coach")}><ArrowLeft className="size-4" /> Quay lại tài liệu</Button><h1 className="mt-4 text-2xl font-black text-slate-950">Tiến độ học tập của bạn</h1><p className="mt-2 break-words text-sm text-slate-500 [overflow-wrap:anywhere]">{material?.title ?? "Kết quả theo từng tài liệu học tập"}</p></header>
    {loading ? <LearningSkeleton /> : error ? <LearningError message={error} onRetry={() => void load()} /> : !documentId ? <section className="mt-5 rounded-2xl border bg-white p-6"><Target className="size-7 text-brand-600" /><h2 className="mt-3 text-lg font-black">Chọn tài liệu để xem tiến độ</h2><p className="mt-2 text-sm text-slate-500">Kết quả của mỗi tài liệu được theo dõi riêng.</p><Button className="mt-4" onClick={() => router.push("/student/study-coach#study-coach-materials")}>Xem danh sách tài liệu</Button></section> : !material?.readyForStudy ? <section className="mt-5 rounded-2xl border bg-white p-6"><h2 className="font-black">{material ? materialLifecycleLabels[material.lifecycle] : "Tài liệu chưa khả dụng"}</h2><p className="mt-2 text-sm text-slate-600">Tiến độ xuất hiện sau khi tài liệu được xử lý xong và bạn bắt đầu học.</p><Button variant="outline" className="mt-4" onClick={() => router.push(path)}>Xem trạng thái tài liệu</Button></section> : !capabilities?.mastery.enabled ? <p className="mt-5 rounded-xl bg-slate-50 p-5">Theo dõi tiến độ hiện chưa được bật.</p> : result ? <>
      <LearningMetrics values={[
        { label: "Nội dung đã luyện tập", value: `${summary.practiced}/${summary.total}` },
        { label: "Tỷ lệ trả lời đúng", value: accuracy === null ? "—" : `${accuracy}%`, detail: history === null ? "Chưa tải được lịch sử" : "Trên câu đã trả lời · tối đa 100 bài gần nhất" },
        { label: "Nội dung đã nắm vững", value: String(summary.mastered) },
        { label: "Nội dung cần ôn lại", value: String(summary.support) },
      ]} />
      <section className="mt-5 grid gap-4 rounded-2xl border border-blue-100 bg-blue-50 p-5 md:grid-cols-[1fr_auto]"><div><h2 className="font-black text-slate-950">{!summary.total ? "Tài liệu chưa có nội dung để đánh giá" : !summary.practiced ? "Bắt đầu hành trình học tập của bạn!" : "Bạn nên học gì tiếp theo?"}</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">{learningSummary(items)}</p>{!summary.practiced && summary.total > 0 ? <p className="mt-2 text-xs text-slate-500">Study Coach sẽ cập nhật kết quả sau khi bạn hoàn thành bài luyện tập.</p> : null}<p className="mt-2 text-xs text-slate-500">Lối tắt theo kết quả hiện tại. Hệ thống lựa chọn độ khó khi bắt đầu bài luyện.</p></div>{summary.total > 0 && practiceHref ? <Button className="self-center" onClick={() => router.push(practiceHref)}>{capabilities.quiz.enabled ? summary.practiced ? "Tiếp tục luyện tập" : "Bắt đầu luyện tập" : capabilities.flashcards.enabled ? "Ôn thẻ ghi nhớ" : "Khám phá kiến thức"}<ArrowRight className="size-4" /></Button> : null}</section>
      <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5"><div className="mb-4 flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-black text-slate-950">Mức độ hiểu bài của bạn</h2><span className="text-xs text-slate-500">{summary.total} nội dung · {summary.evaluated} đã được đánh giá</span></div><MasteryDistribution items={items} /></section>
      {historyError ? <LearningError message="Chưa tải được lịch sử bài luyện. Tiến độ hiện tại vẫn hiển thị; tỷ lệ đúng tạm thời chưa khả dụng." onRetry={() => void load()} /> : history ? <PracticeTrend history={history} onOpen={(href) => router.push(href)} /> : null}
      <section className="mt-6"><h2 className="text-lg font-black text-slate-950">Tiến độ theo từng nội dung</h2><p className="mt-1 text-xs leading-5 text-slate-500">Ưu tiên nội dung cần ôn lại. Bài luyện tiếp theo vẫn chọn câu thích ứng trong cả tài liệu, chưa lọc riêng theo từng nội dung.</p><div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Lọc theo mức độ nắm vững">{(["ALL", ...masteryStates] as const).map((value) => <Button key={value} variant={filter === value ? "primary" : "outline"} className="h-auto min-h-11 py-2" aria-pressed={filter === value} onClick={() => setFilter(value)}>{value === "ALL" ? "Tất cả" : progressLabels[value]} <span className="ml-1 opacity-70">{value === "ALL" ? items.length : summary.counts[value]}</span></Button>)}</div>
        {visible.length ? <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-white"><div className="hidden grid-cols-4 gap-5 border-b bg-slate-50 px-5 py-3 text-xs font-bold text-slate-500 xl:grid"><span>Nội dung kiến thức</span><span>Bằng chứng luyện tập</span><span>Mức độ hiểu bài</span><span>Gợi ý học tiếp</span></div>{visible.map((item) => <ConceptProgressRow key={item.conceptId} item={item} minimumEvidence={result.policy.minimumEvidenceRequired} practiceHref={practiceHref} onOpen={(href) => router.push(href)} />)}</div> : <p className="mt-4 rounded-xl bg-slate-50 p-5 text-sm text-slate-600">{items.length ? "Không có nội dung thuộc mức đã chọn." : "Tài liệu chưa có khái niệm để theo dõi. Hãy quay lại xem nội dung tài liệu."}</p>}
      </section>
      <details className="mt-5 rounded-2xl border border-slate-200 bg-white p-5"><summary className="cursor-pointer text-sm font-bold text-slate-700">Hoạt động học tập bổ sung</summary><dl className="mt-3 grid grid-cols-2 gap-4 text-sm"><div><dt>Lượt ôn thẻ ghi nhớ</dt><dd className="mt-1 font-black">{result.activity.flashcardSessionCount ?? "—"}</dd></div><div><dt>Bài luyện đã hoàn thành</dt><dd className="mt-1 font-black">{result.activity.quizCompletionCount ?? "—"}</dd></div></dl></details>
      <AssessmentExplanation />
    </> : null}
  </div></StudentShell>;
}
function ConceptProgressRow({ item, minimumEvidence, practiceHref, onOpen }: { item: ConceptMasteryView; minimumEvidence: number; practiceHref: string | null; onOpen: (href: string) => void }) {
  const classified = item.state !== "NEW";
  const format = (value: number) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(value);
  return <article data-testid="mastery-concept" className="grid min-w-0 gap-4 border-b border-slate-100 p-5 last:border-0 sm:grid-cols-2 xl:grid-cols-4"><div className="min-w-0"><h3 className="break-words font-bold text-slate-950 [overflow-wrap:anywhere]">{item.conceptName}</h3><p className="mt-2 text-xs text-slate-500">{progressLabels[item.state]}</p></div><div><p className="text-xs font-bold text-slate-400 xl:hidden">Bằng chứng luyện tập</p><p className="mt-1 text-sm text-slate-700">{item.evidenceCount > 0 ? `${format(item.correctEvidence)} đúng · ${format(item.incorrectEvidence)} sai (trọng số)` : "Chưa có kết quả luyện tập"}</p><p className="mt-1 text-xs text-slate-500">{classified ? "Đã đủ thông tin đánh giá" : `Cần thêm bằng chứng · hiện ${format(item.evidenceCount)}/${minimumEvidence}`}</p></div><div><p className="text-xs font-bold text-slate-400 xl:hidden">Mức độ hiểu bài</p>{classified ? <><p className="text-sm font-bold text-slate-900">Ước lượng {Math.round(item.masteryScore * 100)}%</p><div className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label={`Ước lượng mức nắm vững ${item.conceptName}`} aria-valuenow={Math.round(item.masteryScore * 100)} aria-valuemin={0} aria-valuemax={100}><div className="h-full bg-brand-600" style={{ width: `${item.masteryScore * 100}%` }} /></div></> : <p className="text-sm text-slate-500">Chưa đủ thông tin đánh giá</p>}</div><div><p className="text-sm leading-6 text-slate-600">{conceptAdvice(item)}</p>{practiceHref ? <Button variant="ghost" className="mt-2" onClick={() => onOpen(practiceHref)}><BookOpen className="size-4" /> Luyện tập tài liệu</Button> : null}</div></article>;
}
