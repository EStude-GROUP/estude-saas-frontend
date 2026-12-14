"use client";

import { FEATURES } from "@/lib/features";
import { ArrowRight, BookOpenCheck, Layers, Sparkles } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "@/lib/portal-navigation";
import { StudentShell } from "@/components/student/student-shell";
import { StudentExamReviewPanel } from "@/components/student/student-review-page";
import { StudyCoachMaterialLibrary } from "@/components/student/study-coach-material-library";
import { LearningError, LearningMetrics, LearningSkeleton, AssessmentExplanation } from "@/components/student/study-coach-progress-ui";
import { Button } from "@/components/ui/button";
import { studyCoachService } from "@/lib/study-coach-api";
import { studentError } from "@/lib/study-coach-view";
import { learningSummary, nextLearningActions, summarizeConcepts } from "@/lib/study-coach-progress";
import type { ConceptMasteryView, LearningInsight, StudyCoachCapabilities, StudyCoachMaterial, StudyCoachQuizHistoryItem } from "@/types/study-coach";

type StudyCoachMenu = "self-study" | "exam-review";
export function StudyCoachHomePage() {
  const router = useRouter();
  const [capabilities, setCapabilities] = useState<StudyCoachCapabilities | null>(null);
  const [mastery, setMastery] = useState<ConceptMasteryView[] | null>(null);
  const [materials, setMaterials] = useState<StudyCoachMaterial[] | null>(null);
  const [history, setHistory] = useState<StudyCoachQuizHistoryItem[] | null>(null);
  const [insight, setInsight] = useState<LearningInsight | null>(null);
  const [dueCount, setDueCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [partialErrors, setPartialErrors] = useState<string[]>([]);
  const [activeMenu, setActiveMenu] = useState<StudyCoachMenu>("self-study");
  const libraryChanged = useCallback((items: StudyCoachMaterial[] | null) => setMaterials(items), []);
  const load = useCallback(async () => {
    setLoading(true); setError(""); setPartialErrors([]); setMastery(null); setHistory(null); setDueCount(null); setInsight(null);
    try {
      const caps = await studyCoachService.getCapabilities();
      setCapabilities(caps);
      const [progress, attempts, insights, queue] = await Promise.allSettled([
        caps.mastery.enabled ? studyCoachService.getMastery() : Promise.resolve(null),
        caps.quiz.enabled ? studyCoachService.getQuizHistory() : Promise.resolve(null),
        caps.insights.enabled ? studyCoachService.getInsights({ scope: "STUDENT" }) : Promise.resolve(null),
        caps.flashcards.enabled ? studyCoachService.getDueQueue() : Promise.resolve(null),
      ]);
      const failures: string[] = [];
      if (progress.status === "fulfilled") setMastery(progress.value?.items ?? null); else failures.push("tiến độ");
      if (attempts.status === "fulfilled") setHistory(attempts.value?.items ?? null); else failures.push("lịch sử luyện tập");
      if (insights.status === "fulfilled") setInsight(insights.value?.items.find((item) => item.isFresh) ?? null); else failures.push("đề xuất hệ thống");
      if (queue.status === "fulfilled") setDueCount(queue.value?.dueCount ?? null); else failures.push("lịch ôn thẻ");
      setPartialErrors(failures);
    } catch (cause) { setError(studentError(cause, "Không thể tải Study Coach.")); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    const sync = () => setActiveMenu(FEATURES.examAnalysis && window.location.hash === "#exam-review" ? "exam-review" : "self-study");
    sync(); window.addEventListener("hashchange", sync); return () => window.removeEventListener("hashchange", sync);
  }, []);
  const selectMenu = (menu: StudyCoachMenu) => {
    setActiveMenu(menu); const url = new URL(window.location.href); url.hash = menu === "exam-review" ? "exam-review" : "";
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  };
  const progress = useMemo(() => mastery === null || materials === null ? null : mastery.filter((item) => materials.some((m) => m.id === item.documentId && m.readyForStudy)), [mastery, materials]);
  // A newly completed/reprocessed material has a new immutable bundle. Refresh
  // progress after polling changes its ready version instead of showing zero.
  const readyVersion = materials?.filter((m) => m.readyForStudy).map((m) => `${m.id}:${m.updatedAt}`).sort().join("|");
  useEffect(() => {
    if (!readyVersion || !capabilities?.mastery.enabled) return;
    let active = true;
    studyCoachService.getMastery().then((value) => { if (active) setMastery(value.items); }).catch(() => { if (active) { setMastery(null); setPartialErrors((old) => old.includes("tiến độ") ? old : [...old, "tiến độ"]); } });
    return () => { active = false; };
  }, [readyVersion, capabilities?.mastery.enabled]);
  const summary = progress === null ? null : summarizeConcepts(progress);
  const practicedIds = new Set(progress?.filter((item) => item.evidenceCount > 0).map((item) => item.documentId));
  const actions = capabilities ? nextLearningActions(materials ?? [], progress, insight, capabilities, dueCount) : [];
  return <StudentShell><div data-testid="study-coach-home" className="min-w-0">
    <header className="flex flex-wrap items-center justify-between gap-4"><div><p className="text-xs font-bold text-brand-600">Study Coach</p><h1 className="mt-1 text-2xl font-black text-slate-950">Học tập theo cách của bạn</h1></div><nav className="flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1" aria-label="Chọn nội dung Study Coach">{([{ value: "self-study", label: "Tự học", Icon: Layers }, ...(FEATURES.examAnalysis ? [{ value: "exam-review", label: "Ôn tập bài kiểm tra", Icon: BookOpenCheck }] : [])] as const).map(({ value, label, Icon }) => <Button key={value} variant={activeMenu === value ? "primary" : "ghost"} onClick={() => selectMenu(value as StudyCoachMenu)} aria-current={activeMenu === value ? "page" : undefined}><Icon className="size-4" />{label}</Button>)}</nav></header>
    {activeMenu === "exam-review" ? <section id="exam-review" className="mt-5"><StudentExamReviewPanel embedded /></section> : <>
      <section className="mt-5 rounded-2xl border border-blue-100 bg-blue-50 p-5 sm:p-6"><p className="text-sm font-bold text-brand-700">Chào bạn, hôm nay mình học gì?</p><h2 className="mt-1 text-xl font-black text-slate-950">Tiếp tục từ nội dung bạn cần</h2><p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600">{loading ? "Đang tải kết quả học tập của bạn…" : progress === null ? "Chọn tài liệu để bắt đầu hoặc tiếp tục học. Các chỉ số chỉ xuất hiện khi dữ liệu đã tải đầy đủ." : learningSummary(progress)}</p>{actions[0] ? <Button className="mt-4" onClick={() => router.push(actions[0].href)}>{actions[0].label}<ArrowRight className="size-4" /></Button> : null}</section>
      {loading ? <LearningSkeleton /> : error ? <LearningError message={error} onRetry={() => void load()} /> : capabilities ? <>
        {partialErrors.length ? <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900" role="status">Chưa tải được {partialErrors.join(", ")}. Các phần còn lại vẫn dùng được. <Button variant="ghost" onClick={() => void load()}>Tải lại dữ liệu</Button></div> : null}
        <LearningMetrics values={[
          { label: "Tài liệu học tập", value: materials === null ? "—" : String(materials.length), detail: "Toàn bộ thư viện hiện tại" },
          { label: "Tài liệu đã luyện tập", value: summary ? String(practicedIds.size) : "—", detail: "Có bằng chứng từ bài đã nộp" },
          { label: "Nội dung đã nắm vững", value: summary ? String(summary.mastered) : "—", detail: "Nắm vững và nắm rất vững" },
          { label: "Nội dung cần ôn lại", value: summary ? String(summary.support) : "—", detail: "Theo đánh giá hiện tại" },
        ]} />
        <p className="mt-2 text-xs text-slate-500">Thống kê trên các tài liệu hiện tại. Nội dung ở các tài liệu khác nhau được tính riêng; đây không phải năng lực chung của một môn học.</p>
        <section className="mt-6" aria-label="Bạn nên học gì tiếp theo?"><h2 className="text-lg font-black text-slate-950">Bạn nên học gì tiếp theo?</h2><p className="mt-1 text-xs text-slate-500">Đề xuất hệ thống và lối tắt theo trạng thái tài liệu được ghi rõ bên dưới.</p>{actions.length ? <div className="mt-3 grid gap-3 lg:grid-cols-3">{actions.map((action) => <article key={action.id} className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-5" data-testid={action.source === "recommendation" ? "insight-next-action" : "learning-shortcut"}><p className="text-xs font-bold text-brand-700">{action.source === "recommendation" ? "Đề xuất từ hệ thống" : "Lối tắt học tập"}</p><h3 className="mt-2 line-clamp-2 break-words font-bold [overflow-wrap:anywhere]" title={action.title}>{action.title}</h3><p className="my-3 text-sm leading-6 text-slate-600">{action.reason}</p><Button className="mt-auto w-fit" variant="outline" onClick={() => router.push(action.href)}>{action.label}<ArrowRight className="size-4" /></Button></article>)}</div> : <p className="mt-3 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">{materials === null ? "Đang chờ thư viện tài liệu." : !materials.length ? "Tải tài liệu đầu tiên để bắt đầu học cùng Study Coach." : "Chưa có hoạt động khả dụng. Kiểm tra trạng thái xử lý tài liệu và các tính năng đang được bật."}</p>}</section>
        {capabilities.materials.enabled ? <StudyCoachMaterialLibrary capabilities={capabilities} mastery={progress} history={history} onLibraryChange={libraryChanged} /> : <p className="mt-5 text-sm text-slate-500">Thư viện tài liệu hiện chưa khả dụng.</p>}
        {capabilities.insights.enabled ? <Button variant="ghost" className="mt-4" onClick={() => router.push("/student/study-coach/insights")}><Sparkles className="size-4" /> Xem phân tích học tập</Button> : null}
        <AssessmentExplanation />
      </> : null}
    </>}
  </div></StudentShell>;
}
