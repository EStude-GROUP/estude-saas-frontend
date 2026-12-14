"use client";

import { useState } from "react";
import { ArrowRight, BookOpen, Layers, MessageCircleQuestion, Star, Target, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DocumentQaPanel } from "@/components/student/document-qa-panel";
import { directedRelation, relatedKnowledge, type ConceptEntry, type KnowledgeIndex } from "@/lib/study-coach-knowledge";
import { conceptImportanceLabels, relationLabels } from "@/lib/study-coach-view";
import { conceptAdvice, nextLearningActions, progressLabels } from "@/lib/study-coach-progress";
import type { ConceptMasteryView, LearningInsight, StudyCoachCapabilities } from "@/types/study-coach";

export function ConceptDetail({ entry, index, mastery, materialId, minimumEvidence, capabilities, insight, onSelect, onTopic, onClose, onNavigate }: {
  entry: ConceptEntry; index: KnowledgeIndex; mastery: ConceptMasteryView | undefined; materialId: string; minimumEvidence: number | null;
  capabilities: StudyCoachCapabilities; insight: LearningInsight | null; onSelect: (id: string) => void; onTopic: (id: string) => void; onClose: () => void; onNavigate: (href: string) => void;
}) {
  const [asking, setAsking] = useState(false);
  const { concept, topic } = entry;
  const recommendation = nextLearningActions([{ id: materialId, title: concept.title, readyForStudy: true }], null, insight ? { ...insight, nextActions: insight.nextActions.filter((action) => action.conceptId === concept.id) } : null, capabilities, null).find((action) => action.source === "recommendation");
  const related = relatedKnowledge(index, concept.id);
  const path = `/student/study-coach/materials/${encodeURIComponent(materialId)}`;
  const format = (value: number) => new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 2 }).format(value);
  return <aside id="knowledge-concept-detail" aria-label="Chi tiết khái niệm" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 lg:sticky lg:top-24 lg:max-h-[calc(100dvh-8rem)] lg:overflow-y-auto">
    <div className="flex items-start justify-between gap-2"><p className="text-xs font-bold uppercase tracking-wide text-brand-600">Chi tiết khái niệm</p><Button variant="ghost" aria-label="Đóng chi tiết khái niệm" className="!size-9 shrink-0 !p-0" onClick={onClose}><X className="size-4" /></Button></div>
    <h2 tabIndex={-1} className="mt-2 break-words text-lg font-black text-slate-950 [overflow-wrap:anywhere]">{concept.title}</h2>
    <Button variant="plain" onClick={() => onTopic(topic.id)} className="mt-2 text-left text-xs font-bold text-brand-700">Chủ đề: {topic.title}</Button>
    <p className="mt-3 flex items-center gap-1 text-xs font-bold text-slate-600">{concept.importance === "CORE" ? <Star className="size-3" /> : <BookOpen className="size-3" />}{conceptImportanceLabels[concept.importance]}</p>
    <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-7 text-slate-700 [overflow-wrap:anywhere]">{concept.definition || "Khái niệm chưa có mô tả bổ sung."}</p>
    <details className="mt-4 rounded-xl bg-slate-50 p-3 text-xs leading-5 text-slate-500"><summary className="cursor-pointer font-bold text-slate-700">Nguồn và cách sử dụng</summary><p className="mt-2">Nội dung được AI hệ thống hóa từ tài liệu này. Dữ liệu bản đồ hiện chưa kèm số trang hoặc đoạn trích riêng cho khái niệm. Bạn có thể hỏi AI và xem trích dẫn trong câu trả lời để đối chiếu.</p></details>
    <section className="mt-5 border-t border-slate-100 pt-4"><h3 className="text-sm font-black text-slate-950">Mức độ nắm vững</h3>
      {!mastery ? <p className="mt-2 text-sm leading-6 text-slate-500">Chưa có dữ liệu đánh giá khả dụng cho khái niệm này. Bạn vẫn có thể khám phá kiến thức.</p> : <>
        <p className="mt-2 text-sm font-bold text-slate-700">{progressLabels[mastery.state]}</p>
        {mastery.state !== "NEW" ? <p className="mt-1 text-sm text-slate-600">Ước lượng {Math.round(mastery.masteryScore * 100)}% · không phải điểm kiểm tra</p> : <p className="mt-1 text-xs leading-5 text-slate-500">Chưa đủ thông tin đánh giá; điều này không có nghĩa là bạn học yếu.</p>}
        <p className="mt-2 text-xs leading-5 text-slate-500">{mastery.evidenceCount ? `${format(mastery.correctEvidence)} đúng · ${format(mastery.incorrectEvidence)} sai (trọng số bằng chứng, không phải số câu)` : "Chưa có bằng chứng từ bài luyện."}</p>
        {mastery.state === "NEW" && minimumEvidence !== null ? <p className="mt-1 text-xs text-slate-500">Bằng chứng hiện có: {format(mastery.evidenceCount)}/{minimumEvidence}</p> : null}
        <p className="mt-2 text-sm leading-6 text-slate-600">{conceptAdvice(mastery)}</p>
      </>}
    </section>
    <section className="mt-5 border-t border-slate-100 pt-4"><h3 className="text-sm font-black text-slate-950">Kiến thức liên quan <span className="text-slate-400">{related.length}</span></h3>
      {related.length ? <ul className="mt-3 space-y-2">{related.map(({ relation, other, outgoing }) => <li key={relation.id} className="rounded-xl border border-slate-100 p-3 text-xs leading-5 text-slate-600">
        <p><strong>{index.concepts.get(relation.fromConceptId)!.concept.title}</strong> {directedRelation(relation.type) ? "→" : "↔"} {relationLabels[relation.type]} {index.concepts.get(relation.toConceptId)!.concept.title}</p>
        <p className="mt-1 text-[11px] text-slate-400">{directedRelation(relation.type) ? outgoing ? "Quan hệ đi từ khái niệm đang xem" : "Quan hệ đi đến khái niệm đang xem" : "Quan hệ hai chiều"}{other.topic.id !== topic.id ? ` · Chủ đề: ${other.topic.title}` : ""}</p>
        <Button variant="plain" onClick={() => onSelect(other.concept.id)} className="mt-2 min-h-9 text-left font-bold text-brand-700">Xem {other.concept.title} <ArrowRight className="inline size-3" /></Button>
      </li>)}</ul> : <p className="mt-2 text-sm leading-6 text-slate-500">Chưa có quan hệ được ghi nhận. Bạn vẫn có thể học khái niệm trong chủ đề.</p>}
    </section>
    <section className="mt-5 border-t border-slate-100 pt-4" aria-label="Học tiếp cùng Study Coach"><h3 className="text-sm font-black text-slate-950">Học tiếp cùng Study Coach</h3><p className="mt-2 text-xs leading-5 text-slate-500">Lối tắt học tập. Bài luyện và thẻ ghi nhớ áp dụng cho toàn bộ tài liệu; hệ thống lựa chọn nội dung và độ khó.</p>
      {recommendation ? <div className="mt-3 rounded-xl bg-blue-50 p-3"><p className="text-xs font-bold text-brand-700">Đề xuất từ hệ thống</p><p className="mt-2 text-sm leading-6 text-slate-700">{recommendation.reason}</p><Button className="mt-3 h-auto min-h-11 py-2" onClick={() => onNavigate(recommendation.href)}>{recommendation.label}</Button></div> : null}
      <div className="mt-3 flex flex-wrap gap-2">{capabilities.quiz.enabled ? <Button onClick={() => onNavigate(`${path}/quiz`)} className="h-auto min-h-11 py-2"><BookOpen className="size-4" /> Luyện tập tài liệu</Button> : null}
        {capabilities.flashcards.enabled ? <Button variant="outline" onClick={() => onNavigate(`${path}/flashcards`)} className="h-auto min-h-11 py-2"><Layers className="size-4" /> Ôn thẻ tài liệu</Button> : null}
        {capabilities.mastery.enabled ? <Button variant="ghost" onClick={() => onNavigate(`${path}/mastery`)}><Target className="size-4" /> Xem tiến độ</Button> : null}
        <Button variant="outline" onClick={() => setAsking((value) => !value)} aria-expanded={asking} className="h-auto min-h-11 py-2"><MessageCircleQuestion className="size-4" /> Hỏi AI về khái niệm</Button>
      </div>
      {asking ? <div className="mt-3"><p className="mb-2 text-xs leading-5 text-slate-500">Câu hỏi đã được điền sẵn. Bạn có thể sửa và bấm Hỏi để gửi; việc mở khái niệm không tự gọi AI.</p><DocumentQaPanel kind="own" documentId={materialId} initialQuestion={`Hãy giải thích khái niệm “${concept.title}” trong chủ đề “${topic.title}” dựa trên tài liệu và cho ví dụ nếu có.`} /></div> : null}
    </section>
  </aside>;
}
