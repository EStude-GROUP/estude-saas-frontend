"use client";

import { ArrowLeft, ArrowRight, BookOpen, ChevronDown, Layers, Network, RotateCcw, Search, Star } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams, useRouter } from "@/lib/portal-navigation";
import { StudentShell } from "@/components/student/student-shell";
import { DocumentQaButton, DocumentQaWorkspace } from "@/components/student/document-qa-workspace";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, Select } from "@/components/ui/form-control";
import { ConceptDetail } from "@/components/student/study-coach-concept-detail";
import { KnowledgeGraphCanvas, SearchMark, mapMasteryTones } from "@/components/student/study-coach-knowledge-graph";
import { studyCoachService } from "@/lib/study-coach-api";
import { knowledgeMapError, materialLifecycleLabels, publicFailureMessage } from "@/lib/study-coach-view";
import { masteryStates, nextLearningActions, progressLabels } from "@/lib/study-coach-progress";
import { filterKnowledge, indexKnowledge, knowledgeGraph, knowledgeMastery, type KnowledgeFilter } from "@/lib/study-coach-knowledge";
import type { ConceptMasteryResult, LearningInsight, StudyCoachCapabilities, StudyCoachKnowledgeMap, StudyCoachMaterial } from "@/types/study-coach";

export function StudyCoachKnowledgeMapPage() {
  const { materialId } = useParams<{ materialId: string }>();
  const router = useRouter();
  const [map, setMap] = useState<StudyCoachKnowledgeMap | null>(null);
  const [capabilities, setCapabilities] = useState<StudyCoachCapabilities | null>(null);
  const [progress, setProgress] = useState<ConceptMasteryResult | null>(null);
  const [insight, setInsight] = useState<LearningInsight | null>(null);
  const [loading, setLoading] = useState(true);
  const [disabled, setDisabled] = useState(false);
  const [error, setError] = useState("");
  const [unavailable, setUnavailable] = useState<StudyCoachMaterial | null>(null);
  const [progressError, setProgressError] = useState(false);
  const request = useRef(0);
  const load = useCallback(async () => {
    const version = ++request.current;
    setLoading(true); setError(""); setMap(null); setProgress(null); setInsight(null); setUnavailable(null); setProgressError(false);
    try {
      const caps = await studyCoachService.getCapabilities();
      if (request.current !== version) return;
      setCapabilities(caps); setDisabled(!caps.knowledgeMap.enabled);
      if (!caps.knowledgeMap.enabled) return;
      const [knowledge, mastery, recommendations] = await Promise.allSettled([
        studyCoachService.getKnowledgeMap(materialId),
        caps.mastery.enabled ? Promise.resolve().then(() => studyCoachService.getMastery({ documentId: materialId })) : Promise.resolve(null),
        caps.insights.enabled ? Promise.resolve().then(() => studyCoachService.getInsights({ scope: "DOCUMENT", documentId: materialId })) : Promise.resolve(null),
      ]);
      if (request.current !== version) return;
      if (knowledge.status === "rejected") {
        // A 409 alone cannot distinguish pending, processing and failed. Read
        // the material only on this error path; no per-node requests are made.
        if (caps.materials.enabled) {
          try {
            const material = await studyCoachService.getMaterial(materialId);
            if (request.current !== version) return;
            if (material.id === materialId && !material.readyForStudy) { setUnavailable(material); return; }
          } catch { /* Keep the original, safely mapped map error. */ }
        }
        throw knowledge.reason;
      }
      if (knowledge.value.materialId !== materialId) throw new Error("Bản đồ không khớp tài liệu đang xem.");
      setMap(knowledge.value);
      if (recommendations.status === "fulfilled") setInsight(recommendations.value?.items.find((item) => item.isFresh && item.scope === "DOCUMENT" && item.documentId === materialId) ?? null);
      if (mastery.status === "fulfilled") setProgress(mastery.value); else setProgressError(true);
    } catch (cause) { if (request.current === version) setError(knowledgeMapError(cause)); }
    finally { if (request.current === version) setLoading(false); }
  }, [materialId]);
  const invalidate = useCallback(() => { request.current++; }, []);
  useEffect(() => { void load(); return invalidate; }, [load, invalidate]);
  return <StudentShell><DocumentQaWorkspace key={materialId} source={map ? { kind: "own", id: map.materialId, name: map.materialTitle } : null}><div className="min-w-0">
    <header><Button variant="ghost" onClick={() => router.push(`/student/study-coach/materials/${encodeURIComponent(materialId)}`)}><ArrowLeft className="size-4" /> Quay lại tài liệu</Button><h1 className="mt-3 text-2xl font-black text-slate-950">Hệ thống hóa kiến thức</h1><p className="mt-1 break-words text-sm text-slate-500 [overflow-wrap:anywhere]">{map?.materialTitle ?? "Khám phá nội dung và kết nối kiến thức trong tài liệu"}</p>{map ? <div className="mt-3"><DocumentQaButton /></div> : null}</header>
    {loading ? <MapSkeleton /> : disabled ? <State title="Chưa mở được bản đồ kiến thức" message="Bạn hãy quay lại sau để xem bản đồ." /> : error ? <State title="Chưa tải được bản đồ kiến thức" message={error} onRetry={() => void load()} /> : unavailable ? <State title={materialLifecycleLabels[unavailable.lifecycle]} message={publicFailureMessage(unavailable.failureCode) ?? "Bản đồ chưa sẵn sàng. Bạn hãy quay lại tài liệu để xem nội dung đã chuẩn bị xong chưa."} /> : map && capabilities ? <KnowledgeExplorer key={map.mapId} map={map} capabilities={capabilities} progress={progress} insight={insight} progressError={progressError} onRetry={() => void load()} onNavigate={(href) => router.push(href)} /> : null}
  </div></DocumentQaWorkspace></StudentShell>;
}

function KnowledgeExplorer({ map, capabilities, progress, insight, progressError, onRetry, onNavigate }: {
  map: StudyCoachKnowledgeMap; capabilities: StudyCoachCapabilities; progress: ConceptMasteryResult | null; insight: LearningInsight | null; progressError: boolean; onRetry: () => void; onNavigate: (href: string) => void;
}) {
  const index = useMemo(() => indexKnowledge(map), [map]);
  const mastery = useMemo(() => knowledgeMastery(map, progress?.items ?? null), [map, progress]);
  const [mode, setMode] = useState<"outline" | "graph">("outline");
  const [filters, setFilters] = useState<KnowledgeFilter>({ query: "", importance: "ALL", state: "ALL" });
  const [expanded, setExpanded] = useState(new Set(index.topics.slice(0, 1).map((topic) => topic.id)));
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [topicId, setTopicId] = useState<string | null>(null);
  const [showPanel, setShowPanel] = useState(true);
  const [showMastery, setShowMastery] = useState(true);
  const detailAnchor = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLElement | null>(null);
  const matches = useMemo(() => filterKnowledge(index, filters, mastery), [index, filters, mastery]);
  const graph = useMemo(() => knowledgeGraph(map, index, topicId, matches, selectedId), [map, index, topicId, matches, selectedId]);
  const recommendation = useMemo(() => nextLearningActions([{ id: map.materialId, title: map.materialTitle, readyForStudy: true }], progress?.items ?? null, insight ? { ...insight, nextActions: insight.nextActions.filter((action) => index.concepts.has(action.conceptId)) } : null, capabilities, null).find((action) => action.source === "recommendation"), [map.materialId, map.materialTitle, progress, insight, capabilities, index]);
  const selected = selectedId ? index.concepts.get(selectedId) : undefined;
  const activeFilters = !!filters.query.trim() || filters.importance !== "ALL" || filters.state !== "ALL";
  const support = mastery && mastery.size === index.concepts.size ? [...mastery.values()].filter((m) => m.state === "NEEDS_SUPPORT").length : null;
  useEffect(() => {
    if (activeFilters) setExpanded(new Set(index.topics.filter((topic) => topic.concepts.some((c) => matches.has(c.id))).map((topic) => topic.id)));
  }, [matches, index, activeFilters]);
  useEffect(() => {
    if (selectedId && window.matchMedia?.("(max-width: 1023px)").matches) {
      detailAnchor.current?.scrollIntoView({ block: "start", behavior: "auto" });
      detailAnchor.current?.querySelector<HTMLHeadingElement>("h2")?.focus({ preventScroll: true });
    }
  }, [selectedId, showPanel]);
  function selectConcept(id: string) {
    const entry = index.concepts.get(id);
    if (!entry) return;
    trigger.current = typeof HTMLElement !== "undefined" && document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setShowPanel(true); setSelectedId(id); setTopicId(entry.topic.id); setExpanded((old) => new Set([...old, entry.topic.id]));
  }
  function toggle(id: string) { setExpanded((old) => { const next = new Set(old); if (next.has(id)) next.delete(id); else next.add(id); return next; }); }
  const path = `/student/study-coach/materials/${encodeURIComponent(map.materialId)}`;
  return <div className="mt-5 min-w-0" data-testid="knowledge-map">
    <section className="rounded-2xl border border-blue-100 bg-blue-50 p-5"><h2 className="text-lg font-black text-slate-950">{map.title}</h2>{map.summary ? <details className="mt-2 text-sm leading-6 text-slate-600"><summary className="cursor-pointer"><span className="line-clamp-2">{map.summary}</span><span className="mt-1 inline-block text-xs font-bold text-brand-700">Đọc mô tả đầy đủ</span></summary><p className="mt-2 whitespace-pre-wrap break-words">{map.summary}</p></details> : null}
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-sm text-slate-700"><li><strong>{index.topics.length}</strong> chủ đề</li><li><strong>{index.concepts.size}</strong> nội dung kiến thức</li><li><strong>{[...index.concepts.values()].filter((e) => e.concept.importance === "CORE").length}</strong> trọng tâm</li><li><strong>{index.relations.length}</strong> quan hệ</li>{support !== null ? <li><strong>{support}</strong> cần ôn lại</li> : null}</ul>
    </section>
    {progressError ? <div className="mt-3 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900" role="status">Chưa tải được kết quả học tập. Bạn vẫn có thể khám phá bản đồ. <Button variant="plain" className="font-bold underline" onClick={onRetry}>Tải lại dữ liệu</Button></div> : null}
    {mastery && mastery.size < index.concepts.size ? <p role="status" className="mt-3 text-xs leading-5 text-slate-500">Chưa có kết quả đánh giá cho {index.concepts.size - mastery.size} nội dung kiến thức. Bạn vẫn có thể xem và học các nội dung này.</p> : null}
    {index.invalid || index.duplicates ? <p role="status" className="mt-3 rounded-xl bg-slate-100 p-3 text-xs text-slate-600">Đã bỏ qua {index.invalid} mục chưa hiển thị được và gộp {index.duplicates} liên kết trùng. Các phần còn lại vẫn xem được.</p> : null}
    <div className="mt-5 flex flex-wrap items-center justify-between gap-3"><nav className="flex max-w-full flex-wrap gap-1 rounded-xl border border-slate-200 bg-white p-1" aria-label="Chế độ xem kiến thức">
      <Button variant={mode === "outline" ? "primary" : "ghost"} aria-pressed={mode === "outline"} onClick={() => setMode("outline")}><Layers className="size-4" /> Tổng quan kiến thức</Button>
      <Button variant={mode === "graph" ? "primary" : "ghost"} aria-pressed={mode === "graph"} onClick={() => setMode("graph")}><Network className="size-4" /> Bản đồ kiến thức</Button>
    </nav><div className="flex flex-wrap items-center gap-3"><Button variant="ghost" size="sm" aria-pressed={showPanel} onClick={() => setShowPanel((value) => !value)}>{showPanel ? "Ẩn phần chi tiết" : "Hiện phần chi tiết"}</Button><label className="flex min-h-11 items-center gap-2 text-xs font-bold text-slate-600"><Checkbox checked={showMastery} onChange={(event) => setShowMastery(event.target.checked)} /> Hiển thị trạng thái học tập</label></div></div>
    <section className="mt-4 grid gap-3 rounded-2xl border border-slate-200 bg-white p-4 [@container(min-width:720px)]:grid-cols-[minmax(0,1fr)_180px_220px]" aria-label="Tìm kiếm và lọc kiến thức">
      <Input label="Tìm kiến thức" type="search" placeholder="Tên chủ đề, nội dung kiến thức hoặc mô tả" value={filters.query} onChange={(event) => setFilters((old) => ({ ...old, query: event.target.value }))} />
      <Select label="Vai trò kiến thức" value={filters.importance} onChange={(event) => setFilters((old) => ({ ...old, importance: event.target.value as KnowledgeFilter["importance"] }))}><option value="ALL">Tất cả kiến thức</option><option value="CORE">Kiến thức trọng tâm</option><option value="SUPPORTING">Kiến thức bổ trợ</option></Select>
      <Select label="Mức độ hiểu bài" value={filters.state} onChange={(event) => setFilters((old) => ({ ...old, state: event.target.value as KnowledgeFilter["state"] }))}><option value="ALL">Tất cả mức đánh giá</option>{masteryStates.map((state) => <option key={state} value={state}>{progressLabels[state]}</option>)}<option value="UNAVAILABLE">Chưa tải được kết quả</option></Select>
    </section>
    {activeFilters ? <div className="mt-2 flex flex-wrap items-center gap-3 text-xs text-slate-500"><span>{matches.size}/{index.concepts.size} nội dung kiến thức phù hợp</span><Button variant="ghost" size="sm" onClick={() => setFilters({ query: "", importance: "ALL", state: "ALL" })}>Xóa bộ lọc</Button></div> : null}
    {filters.query.trim() && matches.size > 0 ? <section className="mt-3 max-h-48 overflow-y-auto rounded-xl border border-slate-200 bg-white p-3" aria-label="Kết quả tìm kiếm"><ul className="space-y-1">{[...matches].map((id) => { const entry = index.concepts.get(id)!; return <li key={id}><Button variant="plain" className="min-h-11 w-full rounded-lg p-2 text-left text-sm hover:bg-blue-50" onClick={() => selectConcept(id)}><Search className="mr-2 inline size-3 text-brand-600" /><SearchMark text={entry.concept.title} query={filters.query} /><span className="ml-2 text-xs text-slate-400">{entry.topic.title}</span></Button></li>; })}</ul></section> : null}
    <div className={`mt-4 grid min-w-0 items-start gap-4 ${showPanel ? "[@container(min-width:960px)]:grid-cols-[minmax(0,1fr)_340px]" : ""}`}>
      <section className="min-w-0" aria-label="Khám phá kiến thức">
        {!index.topics.length ? <State title="Tài liệu chưa có cấu trúc kiến thức để hiển thị." message="Quay lại tài liệu để kiểm tra nội dung và trạng thái xử lý." /> : !index.concepts.size ? <State title="Chưa có nội dung kiến thức trong tài liệu" message="Các chủ đề vẫn được thể hiện trong bản đồ tổng quan." /> : activeFilters && !matches.size ? <State title="Không tìm thấy kiến thức phù hợp" message="Thử từ khóa khác hoặc xóa bộ lọc." /> : null}
        {mode === "outline" && index.topics.length > 0 && (!activeFilters || matches.size > 0) ? <>
          <div className="mb-3 flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={() => setExpanded(new Set(index.topics.map((topic) => topic.id)))}>Mở rộng tất cả</Button><Button variant="ghost" size="sm" onClick={() => setExpanded(new Set())}>Thu gọn tất cả</Button></div>
          <div className="space-y-3">{index.topics.filter((topic) => !activeFilters || topic.concepts.some((c) => matches.has(c.id))).map((topic) => { const open = expanded.has(topic.id); const visible = topic.concepts.filter((c) => matches.has(c.id)); return <article key={topic.id} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <Button variant="plain" aria-expanded={open} aria-controls={`knowledge-topic-${topic.id}`} className="flex w-full items-start justify-between gap-3 p-4 text-left" onClick={() => toggle(topic.id)}><span className="min-w-0"><span className="block break-words font-black text-slate-900 [overflow-wrap:anywhere]"><SearchMark text={topic.title} query={filters.query} /></span><span className="mt-1 block text-xs leading-5 text-slate-500">{activeFilters ? `${visible.length}/${topic.concepts.length}` : topic.concepts.length} nội dung kiến thức · {topic.concepts.filter((c) => c.importance === "CORE").length} trọng tâm{mastery ? ` · ${topic.concepts.filter((c) => mastery.get(c.id)?.state === "NEEDS_SUPPORT").length} cần ôn` : ""}</span></span><ChevronDown className={`size-5 shrink-0 text-brand-600 ${open ? "rotate-180" : ""}`} /></Button>
            {open ? <div id={`knowledge-topic-${topic.id}`} className="border-t border-slate-100 p-4">{topic.summary ? <p className="mb-3 text-sm leading-6 text-slate-500"><SearchMark text={topic.summary} query={filters.query} /></p> : null}<Button variant="ghost" size="sm" className="mb-3" onClick={() => { setTopicId(topic.id); setMode("graph"); }}>Xem bản đồ chủ đề <ArrowRight className="size-3" /></Button><ul className="space-y-2">{visible.map((concept) => { const state = mastery?.get(concept.id)?.state; return <li key={concept.id}><Button variant="plain" aria-label={`Xem nội dung kiến thức: ${concept.title}`} aria-pressed={selectedId === concept.id} className={`w-full rounded-xl border p-3 text-left ${selectedId === concept.id ? "border-brand-400 bg-blue-50" : "border-slate-100 hover:bg-slate-50"}`} onClick={() => selectConcept(concept.id)}><span className="flex items-start gap-2">{concept.importance === "CORE" ? <Star aria-label="Kiến thức trọng tâm" className="mt-0.5 size-4 shrink-0 text-slate-500" /> : <BookOpen aria-label="Kiến thức bổ trợ" className="mt-0.5 size-4 shrink-0 text-slate-400" />}<span className="min-w-0"><span className="block break-words text-sm font-bold text-slate-800 [overflow-wrap:anywhere]"><SearchMark text={concept.title} query={filters.query} /></span>{showMastery ? <span className="mt-1 flex items-center gap-1.5 text-xs font-normal text-slate-500"><span aria-hidden className={`size-2 rounded-full border-2 ${state ? mapMasteryTones[state] : "border-slate-300"}`} />{state ? progressLabels[state] : "Chưa có dữ liệu đánh giá"}</span> : null}</span></span></Button></li>; })}</ul>{!topic.concepts.length ? <p className="text-sm text-slate-500">Chủ đề chưa có nội dung kiến thức.</p> : null}</div> : null}
          </article>; })}</div>
        </> : null}
        {mode === "graph" && index.topics.length > 0 && (!activeFilters || matches.size > 0) ? <>
          <div className="mb-3"><Select label="Phạm vi bản đồ" value={topicId ?? ""} onChange={(event) => { setTopicId(event.target.value || null); setSelectedId(null); }}><option value="">Toàn bộ chủ đề</option>{index.topics.map((topic) => <option key={topic.id} value={topic.id}>{topic.title}</option>)}</Select>{topicId ? <Button variant="ghost" size="sm" className="mt-2" onClick={() => { setTopicId(null); setSelectedId(null); }}><ArrowLeft className="size-3" /> Về bản đồ tổng quan</Button> : <p className="mt-2 text-xs leading-5 text-slate-500">Chọn chủ đề để khám phá.</p>}</div>
          <KnowledgeGraphCanvas graph={graph} index={index} selectedId={selectedId} focusId={selectedId} mastery={mastery} showMastery={showMastery} query={filters.query} onSelect={(node) => { if (node.kind === "topic") { setTopicId(node.id.slice(6)); setSelectedId(null); } else if (node.kind === "concept") selectConcept(node.id); else { setTopicId(null); setSelectedId(null); } }} />
          {topicId && !index.relations.some((r) => index.concepts.get(r.fromConceptId)?.topic.id === topicId || index.concepts.get(r.toConceptId)?.topic.id === topicId) ? <p className="mt-2 text-xs text-slate-500">Chưa có liên kết kiến thức trong chủ đề này. Bản đồ vẫn hiển thị cấu trúc chủ đề và nội dung kiến thức.</p> : null}
        </> : null}
      </section>
      {showPanel ? <div ref={detailAnchor} className="min-w-0 scroll-mt-24 lg:sticky lg:top-24">
        {selected ? <ConceptDetail key={selected.concept.id} entry={selected} index={index} mastery={mastery?.get(selected.concept.id)} materialId={map.materialId} capabilities={capabilities} insight={insight} onSelect={selectConcept} onTopic={(id) => { setTopicId(id); setSelectedId(null); setMode("graph"); }} onClose={() => { setSelectedId(null); trigger.current?.focus(); }} onNavigate={onNavigate} /> : <section className="rounded-2xl border border-dashed border-slate-200 bg-white p-5"><Network className="size-6 text-brand-500" /><h2 className="mt-3 font-black text-slate-800">Khám phá từng nội dung kiến thức</h2><p className="mt-2 text-sm leading-6 text-slate-500">Chọn nội dung kiến thức để xem chi tiết.</p><details className="mt-3 text-xs leading-5 text-slate-500"><summary className="cursor-pointer font-bold">Chú giải</summary><p className="mt-2">Ngôi sao: trọng tâm. Màu và nhãn: mức nắm vững.</p>{showMastery ? <ul className="mt-3 space-y-2 text-xs text-slate-500">{masteryStates.map((state) => <li key={state} className="flex items-center gap-2"><span aria-hidden className={`size-3 rounded-full border-2 ${mapMasteryTones[state]}`} />{progressLabels[state]}</li>)}</ul> : null}</details></section>}
      </div> : null}
    </div>
    {!selected || !showPanel ? <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5" aria-label="Lối tắt học tập tài liệu"><h2 className="font-black text-slate-950">Học tiếp cùng Study Coach</h2><div className="mt-3 flex flex-wrap gap-2">{recommendation ? <div className="w-full rounded-xl bg-blue-50 p-4"><p className="text-xs font-bold text-brand-700">Gợi ý học tiếp</p><p className="mt-2 text-sm leading-6 text-slate-700">{recommendation.reason}</p><Button className="mt-3" onClick={() => onNavigate(recommendation.href)}>{recommendation.label}</Button></div> : null}{capabilities.quiz.enabled ? <Button onClick={() => onNavigate(`${path}/quiz`)}>Luyện tập tài liệu <ArrowRight className="size-4" /></Button> : null}{capabilities.flashcards.enabled ? <Button variant="outline" onClick={() => onNavigate(`${path}/flashcards`)}>Ôn thẻ tài liệu</Button> : null}{capabilities.mastery.enabled ? <Button variant="ghost" onClick={() => onNavigate(`${path}/mastery`)}>Xem tiến độ</Button> : null}</div></section> : null}
  </div>;
}
function MapSkeleton() { return <div className="mt-4 space-y-3" role="status" aria-label="Đang tải bản đồ kiến thức"><div className="h-28 animate-pulse rounded-2xl bg-blue-50" />{[1, 2, 3].map((item) => <div key={item} className="h-20 animate-pulse rounded-2xl bg-slate-100" />)}</div>; }
function State({ title, message, onRetry }: { title: string; message: string; onRetry?: () => void }) { return <section className="mt-4 rounded-2xl border border-slate-200 bg-white p-6" role={onRetry ? "alert" : "status"}><h2 className="text-lg font-black text-slate-900">{title}</h2><p className="mt-2 text-sm leading-6 text-slate-600">{message}</p>{onRetry ? <Button className="mt-4" onClick={onRetry}><RotateCcw className="size-4" /> Thử lại</Button> : null}</section>; }
