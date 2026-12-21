require("./helpers/register-ui.cjs");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const { indexKnowledge, knowledgeMastery, filterKnowledge, knowledgeGraph, relatedKnowledge, directedRelation, edgeGeometry } = require("../lib/study-coach-knowledge.ts");
const { studyCoachService } = require("../lib/study-coach-api.ts");
const { documentQaService } = require("../lib/document-qa-api.ts");
const { ApiError } = require("../lib/auth-api.ts");
const React = require("react");
const { create, act } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;
const flush = async () => { await new Promise(setImmediate); await new Promise(setImmediate); };
const nodeText = (node) => typeof node === "string" || typeof node === "number" ? String(node) : Array.isArray(node) ? node.map(nodeText).join("") : node?.children?.map(nodeText).join("") ?? "";
const concept = (id, title = id, importance = "CORE") => ({ id, stableKey: id, title, importance, definition: `Mô tả ${title}` });
const topic = (id, concepts, parentTopicId = null) => ({ id, stableKey: id, title: `Chủ đề ${id}`, summary: `Tóm tắt ${id}`, order: 0, parentTopicId, concepts });
const relation = (id, fromConceptId, toConceptId, type = "CAUSES") => ({ id, fromConceptId, toConceptId, type });
const fixture = () => ({ materialId: "doc", materialTitle: "Review.pdf", mapId: "bundle", title: "Hệ thống kiến thức", summary: "Mô tả hệ thống kiến thức", version: 1, status: "COMPLETED", updatedAt: "2026-12-14", topics: [topic("t1", [concept("a", "Trùng tên"), concept("b", "Nội dung bổ trợ", "SUPPORTING")]), topic("t2", [concept("c", "Trùng tên"), concept("d", "Tên khái niệm rất dài ".repeat(6))], "t1")], relations: [relation("r1", "a", "b", "PREREQUISITE"), relation("r2", "b", "c", "CAUSES"), relation("r3", "a", "c", "RELATED_TO"), relation("r4", "c", "d", "CONTRASTS"), relation("r5", "d", "c", "PART_OF")] });
const mastery = (id, state = "NEW", doc = "doc") => ({ conceptId: id, documentId: doc, topicId: id === "a" || id === "b" ? "t1" : "t2", conceptName: "Trùng tên", state, masteryScore: .5, evidenceCount: state === "NEW" ? .5 : 4, correctEvidence: .5, incorrectEvidence: state === "NEW" ? 0 : 3.5, targetDifficulty: "EASY" });
const allFilters = { query: "", importance: "ALL", state: "ALL" };
const caps = (overrides = {}) => Object.fromEntries(["materials", "processing", "knowledgeMap", "mastery", "quiz", "flashcards", "insights"].map((key) => [key, { enabled: overrides[key] ?? true }]));

test("knowledge indexing preserves distinct IDs, content, direction and only removes invalid/duplicate links from display", () => {
  const map = fixture(); map.relations.push(relation("reverse", "c", "a", "RELATED_TO"), relation("bad", "a", "missing"), relation("self", "a", "a"), relation("unknown", "a", "b", "INVENTED"));
  const original = structuredClone(map); const index = indexKnowledge(map);
  assert.equal(index.concepts.size, 4); assert.equal(index.relations.length, 5); assert.equal(index.invalid, 3); assert.equal(index.duplicates, 1);
  assert.equal(index.relations[0].fromConceptId, "a"); assert.equal(index.relations[0].toConceptId, "b");
  assert.deepEqual(map, original); assert.equal(index.concepts.get("a").concept.title, index.concepts.get("c").concept.title);
  assert.deepEqual(["PREREQUISITE", "PART_OF", "CAUSES", "RELATED_TO", "CONTRASTS"].map(directedRelation), [true, true, true, false, false]);
  const incoming = relatedKnowledge(index, "b").find((item) => item.relation.id === "r1");
  assert.equal(incoming.outgoing, false); assert.equal(incoming.other.concept.id, "a");
});
test("broken/cyclic topic parents and repeated IDs cannot break graph layout", () => {
  const map = fixture(); map.topics[0].parentTopicId = "t2"; map.topics.push(topic("bad", [concept("a")], "missing"), topic("t1", []));
  map.relations.push(relation("r1", "a", "d"));
  const index = indexKnowledge(map);
  assert.equal(index.parents.size, 0); assert.ok(index.invalid >= 4);
  assert.doesNotThrow(() => knowledgeGraph(map, index, null, new Set(index.concepts.keys()), null));
});
test("mastery joins only exact concept and document IDs and never synthesizes missing or failed evaluations", () => {
  const map = fixture();
  assert.equal(knowledgeMastery(map, null), null);
  const values = knowledgeMastery(map, [mastery("a", "NEEDS_SUPPORT"), mastery("c", "STRONG", "another"), mastery("unknown", "STRONG")]);
  assert.equal(values.size, 1); assert.equal(values.get("a").state, "NEEDS_SUPPORT"); assert.equal(values.get("c"), undefined);
});
test("search combines topic/description/title, importance and exact mastery filters", () => {
  const map = fixture(); const index = indexKnowledge(map); const values = knowledgeMastery(map, [mastery("a", "NEEDS_SUPPORT"), mastery("b"), mastery("c", "STRONG")]);
  assert.deepEqual([...filterKnowledge(index, { ...allFilters, query: "CHỦ ĐỀ T2" }, values)], ["c", "d"]);
  assert.deepEqual([...filterKnowledge(index, { ...allFilters, query: "mô tả", importance: "SUPPORTING", state: "NEW" }, values)], ["b"]);
  assert.deepEqual([...filterKnowledge(index, { ...allFilters, state: "UNAVAILABLE" }, values)], ["d"]);
  assert.equal(filterKnowledge(index, { ...allFilters, state: "NEEDS_SUPPORT" }, null).size, 0);
});
test("graph progressively reveals topics then real concept relations, retaining one-hop context beyond filters and topics", () => {
  const map = fixture(); const index = indexKnowledge(map); const matches = new Set(index.concepts.keys());
  const overview = knowledgeGraph(map, index, null, matches, null);
  assert.deepEqual(overview.nodes.map((n) => n.kind), ["document", "topic", "topic"]);
  assert.equal(overview.edges.find((e) => e.to === "topic:t2").from, "topic:t1");
  const graph = knowledgeGraph(map, index, "t1", new Set(["a"]), null);
  assert.deepEqual(graph.nodes.map((n) => n.id), ["topic:t1", "a", "b", "c"]);
  assert.equal(graph.nodes.find((n) => n.id === "c").context, true);
  assert.equal(graph.nodes.find((n) => n.id === "b").context, true);
  assert.equal(graph.edges.find((e) => e.relation?.id === "r1").from, "a");
  assert.equal(graph.edges.find((e) => e.relation?.id === "r1").to, "b");
  assert.equal(graph.nodes.some((n) => n.id === "d"), false, "does not recursively expand an entire connected graph");
  for (const edge of graph.edges) { assert.ok(graph.nodes.some((n) => n.id === edge.from)); assert.ok(graph.nodes.some((n) => n.id === edge.to)); }
  assert.deepEqual(knowledgeGraph(map, index, "t1", new Set(["a"]), null), graph);
  assert.match(edgeGeometry(graph.nodes[1], graph.nodes[2]).path, /^M .* Q /);
});
test("empty maps and concepts without relations keep structural nodes and all content", () => {
  const map = { ...fixture(), topics: [topic("t", Array.from({ length: 40 }, (_, i) => concept(`c${i}`)))], relations: [] };
  const index = indexKnowledge(map); const graph = knowledgeGraph(map, index, "t", new Set(index.concepts.keys()), null);
  assert.equal(graph.nodes.length, 41); assert.equal(graph.edges.length, 40);
  assert.equal(new Set(graph.nodes.map((n) => `${n.x},${n.y}`)).size, 41);
  assert.equal(knowledgeGraph({ ...map, topics: [] }, indexKnowledge({ ...map, topics: [] }), null, new Set(), null).nodes.length, 1);
});

// Page tests use the real children and service objects. Next navigation/shell are
// isolated at the module boundary; no network, provider or real user data is used.
const Module = require("node:module");
const ts = require("typescript");
const fs = require("node:fs");
const path = require("node:path");
async function mount(t, options = {}) {
  const originalWindow = global.window; const originalDocument = global.document;
  global.window = { matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} }) };
  global.document = { activeElement: null, addEventListener() {}, removeEventListener() {} };
  const calls = { map: 0, progress: 0, history: 0, ask: 0, insights: 0, routes: [] };
  studyCoachService.getCapabilities = options.getCapabilities ?? (async () => caps(options.capabilities));
  studyCoachService.getKnowledgeMap = async () => { calls.map++; if (options.failure) throw options.failure; return options.map ?? fixture(); };
  studyCoachService.getMaterial = async () => options.material ?? { id: "doc", readyForStudy: true };
  studyCoachService.getMastery = async () => { calls.progress++; if (options.progressFailure) throw new Error("offline"); return { items: [mastery("a", "NEEDS_SUPPORT"), mastery("b"), mastery("c", "STRONG"), mastery("d", "DEVELOPING")], policy: { minimumEvidenceRequired: 3 } }; };
  studyCoachService.getInsights = async () => { calls.insights++; return { items: options.insight ? [options.insight] : [] }; };
  documentQaService.history = async () => { calls.history++; return { messages: [], limits: null }; };
  documentQaService.ask = async () => { calls.ask++; throw new Error("explicit diagnostic not authorized"); };
  const filename = path.resolve("components/student/study-coach-knowledge-map-page.tsx");
  const loaded = new Module(filename, module); loaded.filename = filename; loaded.paths = Module._nodeModulePaths(path.dirname(filename)); const originalRequire = loaded.require.bind(loaded);
  loaded.require = (id) => id === "@/components/student/student-shell" ? { StudentShell: ({ children }) => React.createElement("main", null, children) } : id === "@/lib/portal-navigation" ? { useParams: () => ({ materialId: "doc" }), useRouter: () => ({ push: (href) => calls.routes.push(href) }) } : originalRequire(id);
  loaded._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename);
  let renderer;
  await act(async () => { renderer = create(React.createElement(loaded.exports.StudyCoachKnowledgeMapPage)); await flush(); });
  t.after(async () => { await act(async () => renderer.unmount()); global.window = originalWindow; global.document = originalDocument; });
  return { renderer, calls, text: () => nodeText(renderer.toJSON()), button: (label) => renderer.root.findAllByType("button").find((n) => nodeText(n).includes(label)), label: (label) => renderer.root.findAllByType("button").find((n) => n.props["aria-label"] === label) };
}
const click = async (button) => act(async () => { assert.ok(button); button.props.onClick(); await flush(); });

test("outline selects one concept, retains full definition and relation direction, and routes activities at document scope", async (t) => {
  const ui = await mount(t);
  assert.match(ui.text(), /Hệ thống hóa kiến thức/); assert.doesNotMatch(ui.text(), /Mô tả Trùng tên/);
  await click(ui.label("Xem nội dung kiến thức: Trùng tên"));
  assert.match(ui.text(), /Mô tả Trùng tên/); assert.match(ui.text(), /là kiến thức nền cho/);
  assert.match(ui.text(), /Đã có đủ kết quả luyện tập để đánh giá/); assert.match(ui.text(), /Bạn nên xem lại kiến thức cơ bản/);
  await click(ui.button("Luyện tập tài liệu")); assert.deepEqual(ui.calls.routes, ["/student/study-coach/materials/doc/quiz"]);
  assert.equal(ui.calls.ask, 0); assert.equal(ui.calls.history, 0);
});
test("view switches, concept selection, zoom/pan/reset and cross-topic navigation make no new map/mastery or AI calls", async (t) => {
  const ui = await mount(t);
  await click(ui.button("Bản đồ kiến thức"));
  assert.equal(ui.renderer.root.findAllByProps({ "data-testid": "knowledge-graph-node" }).filter((n) => n.type === "button").length, 3);
  await click(ui.label("Mở chủ đề: Chủ đề t1"));
  await click(ui.label("Xem nội dung kiến thức: Trùng tên · Cần ôn lại"));
  const transform = () => ui.renderer.root.findByProps({ "data-testid": "knowledge-graph-transform" }).props.transform;
  const before = transform(); await click(ui.label("Phóng to bản đồ")); assert.notEqual(transform(), before);
  const afterZoom = transform();
  const svg = ui.renderer.root.findAllByType("svg").find((n) => n.props.tabIndex === 0);
  await act(async () => { svg.props.onKeyDown({ target: 1, currentTarget: 1, key: "ArrowLeft", preventDefault() {} }); });
  assert.notEqual(transform(), afterZoom);
  const beforeDrag = transform();
  const target = { getBoundingClientRect: () => ({ width: 1000, height: 600 }), setPointerCapture() {} };
  await act(async () => { svg.props.onPointerDown({ button: 0, pointerId: 1, clientX: 500, clientY: 300, target: { closest: () => null }, currentTarget: target }); svg.props.onPointerMove({ pointerId: 1, clientX: 560, clientY: 340, currentTarget: target }); svg.props.onPointerUp(); });
  assert.notEqual(transform(), beforeDrag);
  await click(ui.label("Căn vừa bản đồ")); const fit = transform(); await click(ui.label("Thu nhỏ bản đồ")); await click(ui.label("Đặt lại góc nhìn")); assert.equal(transform(), fit);
  await click(ui.button("Xem Trùng tên")); assert.match(ui.text(), /Chủ đề: Chủ đề t2/);
  assert.equal(ui.calls.map, 1); assert.equal(ui.calls.progress, 1); assert.equal(ui.calls.ask, 0);
});
test("search expands result topics and combines filters without dropping same-name IDs", async (t) => {
  const ui = await mount(t);
  const search = ui.renderer.root.findAllByType("input").find((n) => n.props.type === "search");
  await act(async () => { search.props.onChange({ target: { value: "trùng tên" } }); await flush(); });
  assert.equal(ui.renderer.root.findAllByType("button").filter((n) => n.props["aria-expanded"] === true && n.props["aria-controls"]?.startsWith("knowledge-topic-")).length, 2);
  assert.match(ui.text(), /2\/4 nội dung kiến thức phù hợp/);
  const { Select } = require("../components/ui/form-control.tsx");
  const filter = () => ui.renderer.root.findAllByType(Select).find((n) => n.props.label === "Mức độ hiểu bài");
  await act(async () => { filter().props.onChange({ target: { value: "NEEDS_SUPPORT" } }); await flush(); });
  assert.match(ui.text(), /1\/4 nội dung kiến thức phù hợp/);
  await act(async () => { search.props.onChange({ target: { value: "không tồn tại" } }); await flush(); });
  assert.match(ui.text(), /Không tìm thấy kiến thức phù hợp/);
  await click(ui.button("Xóa bộ lọc")); assert.doesNotMatch(ui.text(), /Không tìm thấy kiến thức phù hợp/);
});

test("opening AI prepares an editable draft and reads history without asking or regenerating", async (t) => {
  const ui = await mount(t); await click(ui.label("Xem nội dung kiến thức: Trùng tên"));
  await click(ui.button("Hỏi AI về nội dung kiến thức"));
  const draft = ui.renderer.root.findByType("textarea");
  assert.match(draft.props.value, /Trùng tên.*Chủ đề t1/); assert.equal(ui.calls.history, 1); assert.equal(ui.calls.ask, 0);
  await act(async () => { draft.props.onChange({ target: { value: "Câu hỏi do học sinh chỉnh sửa" } }); });
  assert.equal(ui.renderer.root.findByType("textarea").props.value, "Câu hỏi do học sinh chỉnh sửa");
  assert.equal(ui.calls.map, 1); assert.equal(ui.calls.ask, 0);
});
test("new and unavailable mastery remain neutral; no estimated 0 or 50 percent is fabricated", async (t) => {
  const ui = await mount(t); await click(ui.label("Xem nội dung kiến thức: Nội dung bổ trợ"));
  assert.match(ui.text(), /Chưa đủ thông tin đánh giá/); assert.doesNotMatch(ui.text(), /Mức hiểu bài: \d+%/);
  assert.match(ui.text(), /Làm thêm bài luyện/);
});
test("mastery API failure preserves exploration and disables conclusions about student weakness", async (t) => {
  const ui = await mount(t, { progressFailure: true });
  assert.match(ui.text(), /Chưa tải được kết quả học tập/); await click(ui.label("Xem nội dung kiến thức: Trùng tên"));
  assert.match(ui.text(), /Chưa tải được kết quả đánh giá/); assert.doesNotMatch(ui.text(), /Mức hiểu bài: \d+%/);
  assert.match(ui.text(), /Mô tả Trùng tên/);
});
test("disabled map capability makes no map/mastery calls; disabled activities have no action buttons", async (t) => {
  const ui = await mount(t, { capabilities: { knowledgeMap: false } });
  assert.match(ui.text(), /Chưa mở được bản đồ kiến thức/); assert.equal(ui.calls.map, 0); assert.equal(ui.calls.progress, 0);
});
test("disabled quiz, flashcards and mastery hide their actions without blocking knowledge", async (t) => {
  const ui = await mount(t, { capabilities: { quiz: false, flashcards: false, mastery: false } });
  await click(ui.label("Xem nội dung kiến thức: Trùng tên")); assert.equal(ui.button("Luyện tập tài liệu"), undefined);
  assert.equal(ui.button("Ôn thẻ tài liệu"), undefined); assert.equal(ui.button("Xem tiến độ"), undefined); assert.equal(ui.calls.progress, 0);
});
for (const status of [404, 409, 503]) test(`map ${status} error offers an explicit retry without misclassifying mastery`, async (t) => {
  const ui = await mount(t, { failure: new ApiError("safe failure", status) });
  assert.match(ui.text(), status === 404 ? /Không tìm thấy tài liệu/ : status === 409 ? /đang được chuẩn bị/ : /Vui lòng thử lại sau/);
  assert.ok(ui.button("Thử lại")); assert.equal(ui.renderer.root.findAllByProps({ "data-testid": "knowledge-map" }).length, 0);
});
test("loading state waits for capabilities and a mismatched document response is rejected", async (t) => {
  let release; const pending = new Promise((resolve) => { release = resolve; });
  const ui = await mount(t, { getCapabilities: () => pending, map: { ...fixture(), materialId: "other-document" } });
  assert.equal(ui.renderer.root.findAll((n) => n.props["aria-label"] === "Đang tải bản đồ kiến thức").length, 1);
  await act(async () => { release(caps()); await flush(); });
  assert.match(ui.text(), /Chưa tải được bản đồ kiến thức/); assert.doesNotMatch(ui.text(), /Mô tả Trùng tên/);
});
test("a topic without concepts or relations remains available in graph overview", async (t) => {
  const ui = await mount(t, { map: { ...fixture(), topics: [topic("empty", [])], relations: [] } });
  assert.match(ui.text(), /Chưa có nội dung kiến thức/); await click(ui.button("Bản đồ kiến thức"));
  assert.ok(ui.label("Mở chủ đề: Chủ đề empty")); assert.equal(ui.calls.ask, 0);
});

test("fresh stored recommendations honor scope, IDs, backend priority and disabled first actions", async (t) => {
  const insight = { scope: "DOCUMENT", documentId: "doc", isFresh: true, nextActions: [
    { conceptId: "a", conceptName: "A", documentId: "doc", actionType: "REVIEW", priority: 1, reason: "review stored" },
    { conceptId: "c", conceptName: "C", documentId: "doc", actionType: "PRACTICE", priority: 2, reason: "practice stored C" },
    { conceptId: "a", conceptName: "A", documentId: "doc", actionType: "PRACTICE", priority: 3, reason: "practice stored A" },
  ] };
  const ui = await mount(t, { insight, capabilities: { flashcards: false } });
  assert.match(ui.text(), /Gợi ý học tiếp/); assert.match(ui.text(), /practice stored C/); assert.doesNotMatch(ui.text(), /review stored/);
  await click(ui.label("Xem nội dung kiến thức: Trùng tên")); assert.match(ui.text(), /practice stored A/);
  assert.equal(ui.calls.insights, 1); assert.equal(ui.calls.ask, 0);
});
for (const change of [{ isFresh: false }, { documentId: "another" }, { scope: "STUDENT" }]) test(`inapplicable insight ${JSON.stringify(change)} cannot become a knowledge recommendation`, async (t) => {
  const ui = await mount(t, { insight: { scope: "DOCUMENT", documentId: "doc", isFresh: true, nextActions: [{ conceptId: "a", conceptName: "A", documentId: "doc", actionType: "PRACTICE", priority: 1, reason: "not applicable" }], ...change } });
  assert.doesNotMatch(ui.text(), /Gợi ý học tiếp/); assert.ok(ui.button("Luyện tập tài liệu")); assert.equal(ui.calls.ask, 0);
});
test("the detail column collapses, and selecting a concept opens it again", async (t) => {
  const ui = await mount(t); await click(ui.button("Ẩn phần chi tiết"));
  assert.doesNotMatch(ui.text(), /Khám phá từng khái niệm/); assert.ok(ui.button("Hiện phần chi tiết"));
  await click(ui.label("Xem nội dung kiến thức: Trùng tên")); assert.match(ui.text(), /Mô tả Trùng tên/);
  assert.equal(ui.renderer.root.findAllByType("aside").length, 1);
});

for (const lifecycle of ["PROCESSING", "FAILED", "READY_TO_PROCESS", "CANCELLED"]) test(`map error restores the actual material ${lifecycle} state instead of calling every 409 processing`, async (t) => {
  const ui = await mount(t, { failure: new ApiError("not ready", 409), material: { id: "doc", readyForStudy: false, lifecycle, failureCode: lifecycle === "FAILED" ? "SOURCE_REFERENCE_INVALID" : null } });
  const messages = { PROCESSING: /Đang chuẩn bị nội dung học tập/, FAILED: /Chưa chuẩn bị được nội dung học tập/, READY_TO_PROCESS: /Chờ chuẩn bị nội dung/, CANCELLED: /Đã hủy xử lý/ };
  assert.match(ui.text(), messages[lifecycle]);
  assert.equal(ui.renderer.root.findAllByProps({ "data-testid": "knowledge-map" }).length, 0);
});
