"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { Expand, Minus, Plus, RotateCcw, Star } from "lucide-react";
import { Button } from "@/components/ui/button";
import { directedRelation, edgeGeometry, type KnowledgeGraph, type KnowledgeIndex, type KnowledgeNode } from "@/lib/study-coach-knowledge";
import { relationLabels } from "@/lib/study-coach-view";
import { progressLabels } from "@/lib/study-coach-progress";
import type { ConceptMasteryState, ConceptMasteryView } from "@/types/study-coach";

export const mapMasteryTones: Record<ConceptMasteryState, string> = {
  STRONG: "border-emerald-500 bg-emerald-50", PROFICIENT: "border-blue-500 bg-blue-50",
  DEVELOPING: "border-amber-400 bg-amber-50", NEEDS_SUPPORT: "border-rose-500 bg-rose-50", NEW: "border-slate-300 bg-slate-50",
};
type View = { x: number; y: number; zoom: number };
export function KnowledgeGraphCanvas({ graph, index, selectedId, focusId, mastery, showMastery, query, onSelect }: {
  graph: KnowledgeGraph; index: KnowledgeIndex; selectedId: string | null; focusId: string | null;
  mastery: Map<string, ConceptMasteryView> | null; showMastery: boolean; query: string;
  onSelect: (node: KnowledgeNode) => void;
}) {
  const [canvas, setCanvas] = useState({ width: 1000, height: 600 });
  const svgRef = useRef<SVGSVGElement>(null);
  const W = canvas.width; const H = canvas.height;
  useEffect(() => {
    const element = svgRef.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(() => { const box = element.getBoundingClientRect(); if (box.width && box.height) setCanvas((old) => old.width === box.width && old.height === box.height ? old : { width: box.width, height: box.height }); });
    observer.observe(element); return () => observer.disconnect();
  }, []);
  const markerId = useId().replace(/:/g, "");
  const fit = useCallback((): View => {
    const zoom = Math.min(.95, (H - 40) / graph.height, (W - 40) / graph.width);
    return { x: (W - graph.width * zoom) / 2, y: 20, zoom };
  }, [graph.height, graph.width, W, H]);
  const [view, setView] = useState<View>(fit);
  const pointerFocus = useRef(false);
  const drag = useRef<{ id: number; x: number; y: number; view: View } | null>(null);
  const nodeById = useMemo(() => new Map(graph.nodes.map((node) => [node.id, node])), [graph.nodes]);
  const related = useMemo(() => new Set(graph.edges.filter((edge) => edge.kind === "relation" && (edge.from === selectedId || edge.to === selectedId)).flatMap((edge) => [edge.from, edge.to])), [graph.edges, selectedId]);
  const centerNode = useCallback((node: KnowledgeNode) => setView((current) => {
    const zoom = Math.max(.9, current.zoom);
    return { x: W / 2 - (node.x + node.width / 2) * zoom, y: H / 2 - (node.y + node.height / 2) * zoom, zoom };
  }), [W, H]);
  useEffect(() => { setView(fit()); }, [fit]);
  useEffect(() => { const node = focusId ? nodeById.get(focusId) : undefined; if (node) centerNode(node); }, [focusId, nodeById, centerNode]);
  function zoomBy(factor: number) {
    setView((current) => {
      const zoom = Math.min(3, Math.max(.15, current.zoom * factor));
      return { x: W / 2 - (W / 2 - current.x) * zoom / current.zoom, y: H / 2 - (H / 2 - current.y) * zoom / current.zoom, zoom };
    });
  }
  return <section aria-label="Bản đồ kiến thức tương tác" className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 p-3"><p className="text-xs text-slate-500">Kéo để di chuyển</p><div className="flex flex-wrap gap-1" role="group" aria-label="Điều khiển bản đồ">
      <Button variant="outline" className="min-h-11 min-w-11 !px-2" aria-label="Thu nhỏ bản đồ" onClick={() => zoomBy(1 / 1.25)}><Minus className="size-4" /></Button>
      <Button variant="outline" className="min-h-11 min-w-11 !px-2" aria-label="Phóng to bản đồ" onClick={() => zoomBy(1.25)}><Plus className="size-4" /></Button>
      <Button variant="outline" className="min-h-11 min-w-11 !px-2" aria-label="Căn vừa bản đồ" onClick={() => setView(fit())}><Expand className="size-4" /></Button>
      <Button variant="ghost" className="min-h-11 min-w-11 !px-2" aria-label="Đặt lại góc nhìn" onClick={() => setView(fit())}><RotateCcw className="size-4" /></Button>
      <output className="self-center px-1 text-xs text-slate-500" aria-label="Mức phóng đại">{Math.round(view.zoom * 100)}%</output>
    </div></div>
    <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} className="h-[480px] w-full touch-none bg-slate-50 sm:h-[560px]" tabIndex={0} role="group" aria-label="Vùng bản đồ. Dùng phím mũi tên để di chuyển, cộng trừ để phóng to thu nhỏ, phím 0 để căn vừa. Có thể dùng chế độ Tổng quan thay thế."
      onKeyDown={(event) => {
        if (event.target !== event.currentTarget) return;
        if (["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown"].includes(event.key)) { event.preventDefault(); setView((v) => ({ ...v, x: v.x + (event.key === "ArrowLeft" ? 60 : event.key === "ArrowRight" ? -60 : 0), y: v.y + (event.key === "ArrowUp" ? 60 : event.key === "ArrowDown" ? -60 : 0) })); }
        else if (["+", "=", "-", "0"].includes(event.key)) { event.preventDefault(); if (event.key === "0") setView(fit()); else zoomBy(event.key === "-" ? 1 / 1.25 : 1.25); }
      }}
      onPointerDown={(event) => { if ((event.target as Element).closest("button")) { pointerFocus.current = true; return; }
        if (event.button !== 0) return; const box = event.currentTarget.getBoundingClientRect(); drag.current = { id: event.pointerId, x: event.clientX * W / box.width, y: event.clientY * H / box.height, view }; event.currentTarget.setPointerCapture(event.pointerId); }}
      onPointerMove={(event) => { if (!drag.current || event.pointerId !== drag.current.id) return; const box = event.currentTarget.getBoundingClientRect(); setView({ ...drag.current.view, x: drag.current.view.x + event.clientX * W / box.width - drag.current.x, y: drag.current.view.y + event.clientY * H / box.height - drag.current.y }); }}
      onPointerUp={() => { drag.current = null; pointerFocus.current = false; }} onPointerCancel={() => { drag.current = null; pointerFocus.current = false; }}>
      <defs><marker id={markerId} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M 0 0 L 10 5 L 0 10 z" fill="#64748b" /></marker></defs>
      <g data-testid="knowledge-graph-transform" transform={`translate(${view.x} ${view.y}) scale(${view.zoom})`}>
        {graph.edges.map((edge, i) => {
          const from = nodeById.get(edge.from); const to = nodeById.get(edge.to);
          if (!from || !to) return null;
          const active = edge.kind === "relation" && (edge.from === selectedId || edge.to === selectedId);
          const geometry = edgeGeometry(from, to, edge.kind === "relation" ? i % 3 : -1);
          const label = edge.relation ? relationLabels[edge.relation.type] : "thuộc cấu trúc tài liệu";
          return <g key={edge.id} data-testid={edge.kind === "relation" ? "knowledge-semantic-edge" : "knowledge-structure-edge"} opacity={selectedId && edge.kind === "relation" && !active ? .22 : 1}>
            <title>{from.title} {label} {to.title}</title>
            <path d={geometry.path} fill="none" stroke={active ? "#2563eb" : edge.kind === "structure" ? "#cbd5e1" : "#64748b"} strokeWidth={active ? 3 : 1.5} strokeDasharray={edge.kind === "structure" ? "5 5" : undefined} markerEnd={edge.relation && directedRelation(edge.relation.type) ? `url(#${markerId})` : undefined} />
            {edge.relation ? <g aria-hidden><rect x={geometry.labelX - 91} y={geometry.labelY - 12} width="182" height="24" rx="8" fill="white" stroke={active ? "#93c5fd" : "#e2e8f0"} /><text x={geometry.labelX} y={geometry.labelY + 4} textAnchor="middle" fontSize="12" fill={active ? "#1d4ed8" : "#475569"}>{label}</text></g> : null}
          </g>;
        })}
        {graph.nodes.map((node) => {
          const entry = node.kind === "concept" ? index.concepts.get(node.id) : undefined;
          const progress = mastery?.get(node.id);
          const selected = node.id === selectedId;
          const tone = showMastery && progress ? mapMasteryTones[progress.state] : "border-slate-300 bg-white";
          return <foreignObject key={node.id} x={node.x} y={node.y} width={node.width} height={node.height}>
            <Button variant="plain" data-testid="knowledge-graph-node" aria-pressed={selected} onClick={() => onSelect(node)} onFocus={(event) => { if (!pointerFocus.current && event.currentTarget.matches(":focus-visible")) centerNode(node); }} title={node.title}
              aria-label={`${node.kind === "document" ? "Tài liệu" : node.kind === "topic" ? "Mở chủ đề" : "Xem nội dung kiến thức"}: ${node.title}${entry && showMastery ? ` · ${progress ? progressLabels[progress.state] : "Chưa có dữ liệu đánh giá"}` : ""}`}
              className={`flex h-full w-full flex-col justify-center gap-2 rounded-2xl border-2 p-3 text-left outline-none focus-visible:ring-4 focus-visible:ring-blue-300 ${node.kind !== "concept" ? "border-brand-300 bg-blue-50" : tone} ${selected ? "!border-brand-600 ring-4 ring-blue-200" : related.has(node.id) ? "ring-2 ring-blue-200" : ""} ${node.context ? "border-dashed" : ""}`}>
              <span className="text-[11px] font-bold text-slate-500">{node.kind === "document" ? "Tài liệu" : node.kind === "topic" ? "Chủ đề · bấm để khám phá" : node.context ? "Kiến thức liên quan · ngoài kết quả" : "Nội dung kiến thức"}</span>
              <span className="line-clamp-3 break-words text-base font-bold leading-5 text-slate-950 [overflow-wrap:anywhere]"><SearchMark text={node.title} query={query} /></span>
              {entry ? <span className="flex flex-wrap items-center gap-1 text-[10px] text-slate-600">{entry.concept.importance === "CORE" ? <><Star aria-hidden className="size-3" /> Trọng tâm · </> : "Bổ trợ · "}{showMastery ? progress ? progressLabels[progress.state] : "Chưa có đánh giá" : "Nội dung kiến thức"}</span> : null}
            </Button>
          </foreignObject>;
        })}
      </g>
    </svg>
    <details className="border-t border-slate-100 p-3 text-xs leading-5 text-slate-500"><summary className="cursor-pointer font-bold">Chú giải bản đồ</summary><p className="mt-2">Nét đứt: cấu trúc. Nét liền và mũi tên: quan hệ kiến thức. Viền đứt: nội dung kiến thức liên quan ngoài bộ lọc. Vị trí các ô không phải thứ tự học.</p></details>
  </section>;
}

export function SearchMark({ text, query }: { text: string; query: string }) {
  const key = query.trim();
  if (!key) return <>{text}</>;
  const index = text.toLocaleLowerCase("vi").indexOf(key.toLocaleLowerCase("vi"));
  if (index < 0) return <>{text}</>;
  return <>{text.slice(0, index)}<mark className="rounded bg-amber-100 text-inherit">{text.slice(index, index + key.length)}</mark>{text.slice(index + key.length)}</>;
}
