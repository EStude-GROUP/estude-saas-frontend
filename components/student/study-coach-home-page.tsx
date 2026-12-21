"use client";

import { FEATURES } from "@/lib/features";
import { ArrowRight, BookOpenCheck, Layers, Sparkles } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "@/lib/portal-navigation";
import { StudentShell } from "@/components/student/student-shell";
import { StudentExamReviewPanel } from "@/components/student/student-review-page";
import { StudyCoachMaterialLibrary } from "@/components/student/study-coach-material-library";
import { LearningError, LearningSkeleton, MasteryDistribution, AssessmentExplanation } from "@/components/student/study-coach-progress-ui";
import { Button } from "@/components/ui/button";
import { studyCoachService } from "@/lib/study-coach-api";
import { studentError } from "@/lib/study-coach-view";
import { nextLearningActions, summarizeConcepts } from "@/lib/study-coach-progress";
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
      {loading ? <LearningSkeleton /> : error ? <LearningError message={error} onRetry={() => void load()} /> : capabilities ? <>
        {partialErrors.length ? <div className="mt-4 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status">Chưa tải được {partialErrors.join(", ")}. Các phần còn lại vẫn dùng được. <Button variant="ghost" onClick={() => void load()}>Tải lại dữ liệu</Button></div> : null}
        <div className="mt-5 grid items-start gap-4 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
          <section className="min-w-0 rounded-2xl border border-blue-100 bg-blue-50/60 p-4 sm:p-5" aria-label="Bạn nên học gì tiếp theo?">
            <h2 className="text-lg font-black text-slate-950">Bạn nên học gì tiếp theo?</h2>
            {actions[0] ? <article className="mt-4 min-w-0" data-testid={actions[0].source === "recommendation" ? "insight-next-action" : "learning-shortcut"}>
              <p className="text-xs font-bold text-brand-700">{actions[0].source === "recommendation" ? "Gợi ý học tiếp" : "Lối tắt học tập"}</p>
              <h3 className="mt-1 break-words text-xl font-black text-slate-950 [overflow-wrap:anywhere]">{actions[0].title}</h3>
              <p className="mt-2 text-sm leading-6 text-slate-600">{actions[0].reason}</p>
              <Button className="mt-3 !h-auto min-h-10 py-2" onClick={() => router.push(actions[0].href)}>{actions[0].label}<ArrowRight className="size-4" /></Button>
            </article> : <div className="mt-3">
              <p className="text-sm leading-6 text-slate-600">{!capabilities.materials.enabled ? "Thư viện tài liệu hiện chưa được bật." : materials === null ? "Chọn tài liệu trong thư viện bên dưới để bắt đầu hoặc tiếp tục học." : !materials.length ? "Tải tài liệu đầu tiên để bắt đầu học cùng Study Coach." : "Chưa có hoạt động để bắt đầu. Bạn hãy xem tài liệu đã sẵn sàng học chưa."}</p>
              {capabilities.materials.enabled ? <Button variant="outline" className="mt-3" onClick={() => document.getElementById("study-coach-materials")?.scrollIntoView({ block: "start" })}>Đến thư viện tài liệu<ArrowRight className="size-4" /></Button> : null}
            </div>}
            {actions.length > 1 ? <div className="mt-4 divide-y divide-blue-100 border-t border-blue-100">{actions.slice(1).map((action) => <article key={action.id} className="flex min-w-0 flex-wrap items-center justify-between gap-3 py-3 last:pb-0" data-testid={action.source === "recommendation" ? "insight-next-action" : "learning-shortcut"}>
              <div className="min-w-0 flex-1 basis-48"><p className="text-[11px] font-bold text-brand-700">{action.source === "recommendation" ? "Gợi ý học tiếp" : "Lối tắt học tập"}</p><h3 className="mt-1 break-words text-sm font-bold text-slate-900 [overflow-wrap:anywhere]">{action.title}</h3><p className="mt-1 text-xs leading-5 text-slate-600">{action.reason}</p></div>
              <Button variant="ghost" className="!h-auto min-h-10 shrink-0 py-2 text-brand-700" onClick={() => router.push(action.href)}>{action.label}<ArrowRight className="size-4" /></Button>
            </article>)}</div> : null}
          </section>
          <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-4 sm:p-5" aria-label="Tổng quan học tập">
            <h2 className="text-base font-black text-slate-950">Tình hình học tập hiện tại</h2>
            <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-4">
              {[{ label: "Tài liệu học tập", value: materials === null ? "—" : String(materials.length) },
                { label: "Tài liệu đã luyện tập", value: summary ? String(practicedIds.size) : "—" },
                { label: "Nội dung đã nắm vững", value: summary ? String(summary.mastered) : "—" },
                { label: "Nội dung cần ôn lại", value: summary ? String(summary.support) : "—" }].map((metric) => <div key={metric.label}><dt className="text-xs leading-5 text-slate-500">{metric.label}</dt><dd className="mt-1 text-2xl font-black text-slate-950">{metric.value}</dd></div>)}
            </dl>
            {progress && summary && summary.total > 0 ? <div className="mt-4 border-t border-slate-100 pt-4"><MasteryDistribution items={progress} compact /></div> : <p className="mt-4 border-t border-slate-100 pt-3 text-xs leading-5 text-slate-500">{progress === null ? "Chưa có đủ dữ liệu tiến độ để tổng hợp mức độ nắm vững." : "Chưa có nội dung kiến thức để theo dõi."}</p>}
            <p className="mt-3 text-xs leading-5 text-slate-500">Tổng hợp theo các tài liệu hiện tại. Đã luyện tập chưa có nghĩa là đã hoàn thành tài liệu.</p>
          </section>
        </div>
        {capabilities.materials.enabled ? <StudyCoachMaterialLibrary capabilities={capabilities} mastery={progress} history={history} onLibraryChange={libraryChanged} /> : <p className="mt-5 text-sm text-slate-500">Bạn chưa mở được thư viện lúc này. Hãy thử lại sau.</p>}
        {capabilities.insights.enabled ? <Button variant="ghost" className="mt-4" onClick={() => router.push("/student/study-coach/insights")}><Sparkles className="size-4" /> Xem nhận xét học tập</Button> : null}
        <AssessmentExplanation />
      </> : null}
    </>}
  </div></StudentShell>;
}
