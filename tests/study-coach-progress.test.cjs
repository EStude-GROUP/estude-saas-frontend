require("./helpers/register-ui.cjs");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { summarizeConcepts, learningStatus, practiceAccuracy, learningSummary, nextLearningActions, loadMaterialLibrary, sortConcepts } = require("../lib/study-coach-progress.ts");
const concept = (state = "NEW", evidence = 0, documentId = "a") => ({ conceptId: `${documentId}-${state}`, documentId, conceptName: "Nội dung", state, evidenceCount: evidence, correctEvidence: evidence / 2, incorrectEvidence: evidence / 2, masteryScore: 0.5, targetDifficulty: "EASY" });
const material = (id = "a", ready = true) => ({ id, title: `${id}.pdf`, readyForStudy: ready });
const caps = (overrides = {}) => Object.fromEntries(["materials", "mastery", "quiz", "flashcards", "knowledgeMap", "insights"].map((name) => [name, { enabled: overrides[name] ?? true }]));

test("weighted evidence is not a count of questions and does not override backend classifications", () => {
  const items = [concept("NEW", .5), concept("NEEDS_SUPPORT", 3), concept("DEVELOPING", 4), concept("PROFICIENT", 5), concept("STRONG", 8)];
  const summary = summarizeConcepts(items);
  assert.equal(summary.total, 5); assert.equal(summary.practiced, 5); assert.equal(summary.evaluated, 4); assert.equal(summary.mastered, 2);
  assert.equal(summary.counts.NEW, 1); assert.equal(learningStatus(items), "REVIEW");
  assert.equal(learningStatus([concept("STRONG", 6), concept("NEW")]), "LEARNING");
  assert.equal(learningStatus([concept("STRONG", 6)]), "MASTERED");
  assert.equal(learningStatus([concept("NEW", .5)]), "INSUFFICIENT");
  assert.doesNotMatch(learningSummary([concept("NEW")]), /tiến bộ|yếu|0%/);
  assert.equal(sortConcepts(items)[0].state, "NEEDS_SUPPORT");
});
test("practice accuracy uses submitted answered counts, never mastery estimates or an average of percentages", () => {
  assert.equal(practiceAccuracy([]), null);
  assert.equal(practiceAccuracy([{ answeredCount: 0, correctCount: 0 }]), null);
  assert.equal(practiceAccuracy([{ answeredCount: 4, correctCount: 4 }]), 100);
  assert.equal(practiceAccuracy([{ answeredCount: 4, correctCount: 0 }]), 0);
  assert.equal(practiceAccuracy([{ answeredCount: 1, correctCount: 1 }, { answeredCount: 9, correctCount: 0 }]), 10);
});
test("whole-library loading includes later pages and refuses partial/racing data", async () => {
  const pages = [];
  const items = await loadMaterialLibrary(async (page, limit) => { pages.push([page, limit]); return { items: [material(page === 1 ? "a" : "b")], meta: { page, totalPages: 2, total: 2 } }; });
  assert.deepEqual(pages, [[1, 100], [2, 100]]); assert.equal(items.length, 2);
  await assert.rejects(loadMaterialLibrary(async () => ({ items: [material()], meta: { total: 2, totalPages: 1 } })), /Chưa tải đủ/);
  await assert.rejects(loadMaterialLibrary(async (page) => ({ items: [material(String(page))], meta: { total: page === 1 ? 2 : 3, totalPages: 2 } })), /vừa thay đổi/);
  await assert.rejects(loadMaterialLibrary(async () => { throw new Error("network"); }), /network/);
});
test("recommendations skip unavailable first action and use later eligible actions", () => {
  const insight = { isFresh: true, nextActions: [{ documentId: "a", conceptId: "c1", conceptName: "A", actionType: "REVIEW", priority: 1, reason: "lịch ôn" }, { documentId: "b", conceptId: "c2", conceptName: "B", actionType: "PRACTICE", priority: 2, reason: "cần ôn" }] };
  const actions = nextLearningActions([material("a"), material("b")], [], insight, caps({ flashcards: false }), 0);
  assert.equal(actions[0].documentId, "b"); assert.equal(actions[0].source, "recommendation"); assert.match(actions[0].href, /materials\/b\/quiz$/);
});
test("shortcuts are explicitly separate from stored recommendations; stale, deleted and disabled actions cannot masquerade as recommendations", () => {
  const insight = { isFresh: false, nextActions: [{ documentId: "a", conceptId: "c", actionType: "PRACTICE", priority: 1 }] };
  const actions = nextLearningActions([material(), material("processing", false)], [concept("NEEDS_SUPPORT", 4)], insight, caps({ insights: false }), 0);
  assert.equal(actions.length, 1); assert.equal(actions[0].source, "shortcut"); assert.match(actions[0].reason, /1 nội dung cần ôn/);
  assert.equal(nextLearningActions([material()], [], null, caps({ quiz: false, flashcards: false, knowledgeMap: false }), 0).length, 0);
  assert.equal(nextLearningActions([], [], { ...insight, isFresh: true }, caps(), 0).length, 0);
});
test("same-name documents remain separate and action count never exceeds three", () => {
  const documents = ["a", "b", "c", "d"].map((id) => ({ ...material(id), title: "same.pdf" }));
  const actions = nextLearningActions(documents, [concept("NEEDS_SUPPORT", 4, "b")], null, caps(), 5);
  assert.equal(actions.length, 3); assert.equal(actions[0].id, "due"); assert.equal(actions[1].documentId, "b"); assert.equal(new Set(actions.map((item) => item.documentId)).size, 3);
});
