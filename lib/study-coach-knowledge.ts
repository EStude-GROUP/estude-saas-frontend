import type { ConceptMasteryState, ConceptMasteryView, StudyCoachKnowledgeConcept, StudyCoachKnowledgeMap, StudyCoachKnowledgeTopic } from "@/types/study-coach";

export type KnowledgeRelation = StudyCoachKnowledgeMap["relations"][number];
export type ConceptEntry = { concept: StudyCoachKnowledgeConcept; topic: StudyCoachKnowledgeTopic };
export type KnowledgeFilter = { query: string; importance: "ALL" | "CORE" | "SUPPORTING"; state: "ALL" | ConceptMasteryState | "UNAVAILABLE" };
export const directedRelation = (type: KnowledgeRelation["type"]) => type !== "RELATED_TO" && type !== "CONTRASTS";
const relationTypes = new Set(["PREREQUISITE", "PART_OF", "RELATED_TO", "CAUSES", "CONTRASTS"]);

/** Read model only: reject broken links, preserve IDs, content and semantic direction. */
export function indexKnowledge(map: StudyCoachKnowledgeMap) {
  const topics: StudyCoachKnowledgeTopic[] = [];
  const concepts = new Map<string, ConceptEntry>();
  let invalid = 0;
  let duplicates = 0;
  for (const topic of map.topics) {
    if (!topic.id || topics.some((item) => item.id === topic.id)) { invalid++; continue; }
    const entries = topic.concepts.filter((concept) => {
      if (!concept.id || concepts.has(concept.id)) { invalid++; return false; }
      concepts.set(concept.id, { concept, topic });
      return true;
    });
    topics.push({ ...topic, concepts: entries });
  }
  topics.sort((a, b) => a.order - b.order);
  const parents = new Map<string, string>();
  for (const topic of topics) {
    if (!topic.parentTopicId) continue;
    const visited = new Set([topic.id]);
    let current: string | null = topic.parentTopicId;
    let valid = true;
    while (current) {
      const parent = topics.find((item) => item.id === current);
      if (!parent || visited.has(current)) { valid = false; break; }
      visited.add(current); current = parent.parentTopicId;
    }
    if (valid) parents.set(topic.id, topic.parentTopicId); else invalid++;
  }
  const keys = new Set<string>();
  const relationIds = new Set<string>();
  const relations = map.relations.filter((relation) => {
    if (!relation.id || !relationTypes.has(relation.type) || !concepts.has(relation.fromConceptId) || !concepts.has(relation.toConceptId) || relation.fromConceptId === relation.toConceptId) { invalid++; return false; }
    const endpoints = directedRelation(relation.type) ? [relation.fromConceptId, relation.toConceptId] : [relation.fromConceptId, relation.toConceptId].sort();
    const key = JSON.stringify([relation.type, ...endpoints]);
    if (keys.has(key)) { duplicates++; return false; }
    if (relationIds.has(relation.id)) { invalid++; return false; }
    relationIds.add(relation.id); keys.add(key); return true;
  });
  return { topics, concepts, relations, parents, invalid, duplicates };
}
export type KnowledgeIndex = ReturnType<typeof indexKnowledge>;

export function knowledgeMastery(map: StudyCoachKnowledgeMap, items: ConceptMasteryView[] | null) {
  if (items === null) return null;
  const ids = new Set(map.topics.flatMap((topic) => topic.concepts.map((concept) => concept.id)));
  return new Map(items.filter((item) => item.documentId === map.materialId && ids.has(item.conceptId)).map((item) => [item.conceptId, item]));
}
export function filterKnowledge(index: KnowledgeIndex, filters: KnowledgeFilter, mastery: Map<string, ConceptMasteryView> | null) {
  const query = filters.query.trim().toLocaleLowerCase("vi");
  return new Set([...index.concepts].filter(([id, { concept, topic }]) => {
    const found = !query || [concept.title, concept.definition, topic.title, topic.summary].some((value) => value.toLocaleLowerCase("vi").includes(query));
    const state = mastery?.get(id)?.state ?? "UNAVAILABLE";
    return found && (filters.importance === "ALL" || filters.importance === concept.importance) && (filters.state === "ALL" || filters.state === state);
  }).map(([id]) => id));
}
export function relatedKnowledge(index: KnowledgeIndex, id: string) {
  return index.relations.filter((r) => r.fromConceptId === id || r.toConceptId === id).map((relation) => ({ relation, other: index.concepts.get(relation.fromConceptId === id ? relation.toConceptId : relation.fromConceptId)!, outgoing: relation.fromConceptId === id }));
}
export interface KnowledgeNode { id: string; kind: "document" | "topic" | "concept"; title: string; x: number; y: number; width: number; height: number; context: boolean }
export interface KnowledgeEdge { id: string; from: string; to: string; kind: "structure" | "relation"; relation?: KnowledgeRelation }
export interface KnowledgeGraph { nodes: KnowledgeNode[]; edges: KnowledgeEdge[]; width: number; height: number }

/** Stable grid conveys membership, never a prerequisite order or learning path. */
export function knowledgeGraph(map: StudyCoachKnowledgeMap, index: KnowledgeIndex, topicId: string | null, matches: Set<string>, selectedId: string | null): KnowledgeGraph {
  const nodes: KnowledgeNode[] = [];
  const edges: KnowledgeEdge[] = [];
  const root = topicId ? index.topics.find((topic) => topic.id === topicId) : null;
  const rootId = root ? `topic:${root.id}` : `document:${map.materialId}`;
  nodes.push({ id: rootId, kind: root ? "topic" : "document", title: root?.title ?? map.title, x: 380, y: 25, width: 240, height: 110, context: false });
  if (!root) {
    // Parent before child, independent of API order; invalid/cyclic parents were removed.
    const depth = (id: string): number => index.parents.has(id) ? depth(index.parents.get(id)!) + 1 : 0;
    let row = 0;
    for (const level of [...new Set(index.topics.map((t) => depth(t.id)))].sort((a, b) => a - b)) {
      const group = index.topics.filter((t) => depth(t.id) === level);
      group.forEach((topic, i) => {
        const id = `topic:${topic.id}`;
        nodes.push({ id, kind: "topic", title: topic.title, x: 30 + i % 3 * 320, y: 220 + (row + Math.floor(i / 3)) * 190, width: 240, height: 120, context: !topic.concepts.some((c) => matches.has(c.id)) });
        edges.push({ id: `membership:${id}`, from: index.parents.has(topic.id) ? `topic:${index.parents.get(topic.id)}` : rootId, to: id, kind: "structure" });
      });
      row += Math.ceil(group.length / 3);
    }
  } else {
    const ids = new Set(root.concepts.filter((c) => matches.has(c.id)).map((c) => c.id));
    // Preserve one-hop context even outside the topic or filter.
    const results = new Set(ids);
    for (const relation of index.relations) if (results.has(relation.fromConceptId) || results.has(relation.toConceptId)) {
      ids.add(relation.fromConceptId); ids.add(relation.toConceptId);
    }
    if (selectedId && index.concepts.has(selectedId)) {
      ids.add(selectedId);
      relatedKnowledge(index, selectedId).forEach(({ other }) => ids.add(other.concept.id));
    }
    [...ids].forEach((id, i) => {
      const entry = index.concepts.get(id)!;
      nodes.push({ id, kind: "concept", title: entry.concept.title, x: 30 + i % 3 * 320, y: 300 + Math.floor(i / 3) * 260, width: 240, height: 140, context: !matches.has(id) || entry.topic.id !== root.id });
      if (entry.topic.id === root.id) edges.push({ id: `membership:${id}`, from: rootId, to: id, kind: "structure" });
    });
    index.relations.filter((r) => ids.has(r.fromConceptId) && ids.has(r.toConceptId)).forEach((r) => edges.push({ id: `semantic:${r.id}`, from: r.fromConceptId, to: r.toConceptId, kind: "relation", relation: r }));
  }
  return { nodes, edges, width: 1000, height: Math.max(480, ...nodes.map((node) => node.y + node.height + 70)) };
}

export function edgeGeometry(from: KnowledgeNode, to: KnowledgeNode, lane = 0) {
  const sameRow = Math.abs(from.y - to.y) < 10;
  // Semantic links in the same row route above the cards, leaving room for
  // their labels and avoiding the intervening card on long horizontal links.
  if (sameRow && lane >= 0) {
    const x1 = from.x + from.width / 2; const x2 = to.x + to.width / 2;
    const y = Math.min(from.y, to.y);
    const cy = y - 2 * (55 + lane * 28);
    return { path: `M ${x1} ${y} Q ${(x1 + x2) / 2} ${cy} ${x2} ${y}`, labelX: (x1 + x2) / 2, labelY: (y + cy) / 2 };
  }
  const forward = to.x > from.x;
  const x1 = sameRow ? from.x + (forward ? from.width : 0) : from.x + from.width / 2;
  const y1 = sameRow ? from.y + from.height / 2 : from.y + (to.y > from.y ? from.height : 0);
  const x2 = sameRow ? to.x + (forward ? 0 : to.width) : to.x + to.width / 2;
  const y2 = sameRow ? to.y + to.height / 2 : to.y + (to.y > from.y ? 0 : to.height);
  const bend = 36 + lane * 24;
  const cx = (x1 + x2) / 2 + (sameRow ? 0 : bend);
  const cy = (y1 + y2) / 2 - (sameRow ? 74 + lane * 24 : 0);
  return { path: `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`, labelX: (x1 + 2 * cx + x2) / 4, labelY: (y1 + 2 * cy + y2) / 4 };
}
