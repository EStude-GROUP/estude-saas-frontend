/* CommonJS is required by the repository's isolated TypeScript component test loader. */
require("./helpers/register-ui.cjs");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");
const { create, act } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;

const flush = async () => { await new Promise(setImmediate); await new Promise(setImmediate); };
const childText = (value) => typeof value === "string" || typeof value === "number" ? String(value) : Array.isArray(value) ? value.map(childText).join("") : React.isValidElement(value) ? childText(value.props.children) : "";
const insight = (source = "AI", scope = "STUDENT") => ({ id: "insight", scope, documentId: scope === "DOCUMENT" ? "doc" : null, language: "vi", status: source === "FALLBACK" ? "FAILED" : "COMPLETED", source, isFresh: true, generatedAt: new Date().toISOString(), errorCode: source === "FALLBACK" ? "AI_TIMEOUT" : null, providerFailureRetryable: false, canRegenerateSameInput: false, summary: "Bạn nên tiếp tục củng cố khái niệm tế bào.", strengths: [], weakAreas: [{ conceptId: "concept", conceptName: "Tế bào", topicId: "topic", documentId: "doc", masteryScore: 0.4, evidenceCount: 3, correctEvidence: 1, incorrectEvidence: 2, state: "NEEDS_SUPPORT", targetDifficulty: "EASY", updatedAt: new Date().toISOString(), reason: "Khái niệm này cần thêm luyện tập." }], progress: [], nextActions: [{ conceptId: "concept", conceptName: "Tế bào", topicId: "topic", documentId: "doc", masteryScore: 0.4, evidenceCount: 3, correctEvidence: 1, incorrectEvidence: 2, state: "NEEDS_SUPPORT", targetDifficulty: "EASY", updatedAt: new Date().toISOString(), actionType: "PRACTICE", reason: "Luyện tập phù hợp với trạng thái hiện tại.", priority: 1 }], mastery: [], quiz: { answeredCount: 3, correctCount: 1, incorrectCount: 2, accuracy: 1 / 3 }, flashcards: { reviewCount: 2 }, window: {} });

const capabilities = (insights = true) => Object.fromEntries(["processing", "materials", "knowledgeMap", "flashcards", "quiz", "mastery", "adaptiveLearning", "insights"].map((name) => [name, { enabled: name === "insights" ? insights : true }]));
const materialPage = () => ({ items: [{ id: "doc", title: "cells.pdf", readyForStudy: true }], meta: { page: 1, limit: 100, total: 1, totalPages: 1 } });
const insightProgress = (hasData = true) => ({ items: [{ conceptId: "concept", conceptName: "Tế bào", topicId: "topic", documentId: "doc", masteryScore: hasData ? 0.4 : 0.5, evidenceCount: hasData ? 3 : 0, correctEvidence: hasData ? 1 : 0, incorrectEvidence: hasData ? 2 : 0, state: hasData ? "NEEDS_SUPPORT" : "NEW", targetDifficulty: "EASY", updatedAt: new Date().toISOString() }], total: 1, activity: { flashcardReviewCount: hasData ? 2 : 0, quizAnswerCount: hasData ? 3 : 0, totalActivityCount: hasData ? 5 : 0 }, policy: { minimumEvidenceRequired: 3 } });

test("exam review combines required and optional review into one table", () => {
  const source = fs.readFileSync(path.resolve("components/student/student-review-page.tsx"), "utf8");
  assert.match(source, /Danh sách bài kiểm tra để ôn tập/);
  assert.match(source, /Loại ôn tập/);
  assert.match(source, /Tự chọn ôn thêm/);
  assert.equal((source.match(/<Table className=/g) ?? []).length, 1);
  assert.doesNotMatch(source, /<h2[^>]*>Tự chọn ôn thêm với AI<\/h2>/);
  assert.doesNotMatch(source, /Danh sách bài luyện|openPracticeHistory/);
  assert.doesNotMatch(source, /Ôn lý thuyết/);
  assert.match(source, /study\?tab=practice/);
});

test("practice history lives inside the practice tab and opens dedicated pages", () => {
  const source = fs.readFileSync(path.resolve("components/assessment/study-analysis-page.tsx"), "utf8");
  assert.match(source, /activeTab === "practice"/);
  assert.match(source, /<PracticeAttemptHistory/);
  assert.doesNotMatch(source, /router\.replace\(`\/student\/study-coach\/practice/);
  assert.match(source, /study\?tab=\$\{tab\}/);
  assert.match(source, /study-coach\/practice\/\$\{params\.id\}/);
  assert.match(source, /study-coach\/practice-results\/\$\{attempt\.id\}/);
  const workspace = fs.readFileSync(path.resolve("components/student/exam-practice-workspace.tsx"), "utf8");
  const page = fs.readFileSync(path.resolve("components/student/student-exam-practice-page.tsx"), "utf8");
  assert.match(workspace, /Quay lại danh sách bài luyện/);
  assert.match(page, /attempts\/\$\{attemptId\}\/study\?tab=practice/);
});

test("student study progress shows the AI evaluation after self-study", () => {
  const source = fs.readFileSync(path.resolve("components/assessment/study-activity-dashboard.tsx"), "utf8");
  assert.match(source, /Đánh giá sau quá trình tự ôn/);
  assert.match(source, /dashboard\.activityReview\.comment/);
  assert.match(source, /studyActivityReviewSections/);
});

async function renderComponent(t, file, exportName, api, options = {}) {
  const previousWindow = global.window;
  const location = {
    search: options.search ?? "",
    hash: options.hash ?? "",
    href: `http://localhost/student/study-coach${options.search ?? ""}${options.hash ?? ""}`,
  };
  global.window = {
    location,
    history: {
      replaceState(_state, _title, value) {
        const next = new URL(value, "http://localhost");
        location.search = next.search;
        location.hash = next.hash;
        location.href = next.href;
      },
    },
    addEventListener() {},
    removeEventListener() {},
    requestAnimationFrame(callback) { callback(); },
  };
  const filename = path.resolve(file);
  const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText;
  const loaded = new Module(filename, module); loaded.filename = filename; loaded.paths = Module._nodeModulePaths(path.dirname(filename)); const originalRequire = loaded.require.bind(loaded);
  loaded.require = (id) => {
    if (id === "@/lib/features") return { FEATURES: { aiQuestions:true,classAnalysis:true,studyCoach:true,examAnalysis:true,learningSupport:true } };
    if (id === "next/navigation") return { useRouter: () => ({ push() {} }), useParams: () => ({ materialId: options.materialId }) };
    if (id === "lucide-react") return new Proxy({}, { get: (_target, name) => (props) => React.createElement("svg", { ...props, "data-icon": String(name) }) });
    if (id === "@/components/student/student-shell") return { StudentShell: ({ children }) => React.createElement("main", null, children) };
    if (id === "@/components/student/student-review-page") return { StudentExamReviewPanel: () => React.createElement("section", { "data-testid": "exam-review-panel" }, "Ôn tập bài kiểm tra") };
    if (id === "@/components/student/study-coach-material-library") return { StudyCoachMaterialLibrary: ({ onLibraryChange }) => { React.useEffect(() => { api.getMaterials().then((result) => onLibraryChange?.(result.items)); }, [onLibraryChange]); return React.createElement("section", { "data-testid": "material-library" }, "Tài liệu học tập của bạn"); } };
    if (id === "@/components/ui/button") return { Button: ({ children, ...props }) => React.createElement("button", props, children) };
    if (id === "@/components/ui/form-control") return { ...require("./helpers/register-ui.cjs").formControls,  Select: ({ children, label, ...props }) => React.createElement("label", null, label, React.createElement("select", props, children)) };
    if (id === "@/lib/study-coach-api") return { studyCoachService: { getCapabilities: async () => capabilities(), getQuizHistory: async () => ({ items: [], total: 0 }), ...api } };
    if (id === "@/lib/study-coach-view") return { materialLifecycleLabels: { PROCESSING: "Đang xử lý" }, difficultyLabels: { EASY: "Dễ", MEDIUM: "Trung bình", HARD: "Thử thách" }, masteryLabels: { NEW: "Chưa đủ dữ liệu", NEEDS_SUPPORT: "Cần ôn lại", DEVELOPING: "Đang tiến bộ", PROFICIENT: "Nắm vững", STRONG: "Nắm rất vững" }, masteryTones: { NEW: "", NEEDS_SUPPORT: "", DEVELOPING: "", PROFICIENT: "", STRONG: "" }, actionLabels: { LEARN: "Xem lại kiến thức", PRACTICE: "Làm bài luyện", REVIEW: "Ôn thẻ ghi nhớ", CHALLENGE: "Làm bài nâng cao" }, actionHref: () => "/next", isInsightDisabled: (error) => error?.disabled === true, studentError: (error, fallback) => error?.message || fallback };
    return originalRequire(id);
  };
  loaded._compile(compiled, filename);
  let renderer;
  await act(async () => { renderer = create(React.createElement(loaded.exports[exportName])); await flush(); });
  t.after(async () => { await act(async () => { renderer.unmount(); await flush(); }); global.window = previousWindow; });
  const text = () => JSON.stringify(renderer.toJSON());
  const button = (label) => renderer.root.findAllByType("button").find((item) => childText(item.props.children).includes(label));
  return { renderer, text, button };
}

test("mastery explains evidence, shows filter counts and filters locally", async (t) => {
  const calls = [];
  const item = { conceptId: "concept", conceptName: "Tế bào", topicId: "topic", documentId: "doc", masteryScore: 0.4, evidenceCount: 3, correctEvidence: 1, incorrectEvidence: 2, state: "NEEDS_SUPPORT", targetDifficulty: "EASY", updatedAt: new Date().toISOString() };
  const ui = await renderComponent(t, "components/student/study-coach-mastery-page.tsx", "StudyCoachMasteryPage", { getMastery: async (query) => { calls.push(query); return { items: calls.length === 1 ? [item] : [], total: calls.length === 1 ? 1 : 0, policy: { minimumEvidenceRequired: 3 }, activity: { flashcardReviewCount: 12, quizAnswerCount: 3, flashcardSessionCount: 2, quizCompletionCount: 1, totalCompletedSessions: 3, totalActivityCount: 3 } }; }, getMaterial: async () => ({ id: "doc", title: "cells.pdf", readyForStudy: true }) }, { materialId: "doc" });
  assert.match(ui.text(), /Tế bào/); assert.match(ui.text(), /Cần ôn lại/); assert.match(ui.text(), /Bạn nên xem lại kiến thức cơ bản/); assert.match(ui.text(), /Study Coach đánh giá bạn như thế nào?/); assert.match(ui.text(), /Kết quả luyện tập/); assert.match(ui.text(), /Đã có đủ kết quả để đánh giá/);
  assert.doesNotMatch(ui.text(), /trọng số|bằng chứng/); assert.match(ui.text(), /40%/);
  await act(async () => { ui.renderer.root.findByType("select").props.onChange({ target: { value: "STRONG" } }); await flush(); });
  assert.deepEqual(calls, [{ documentId: "doc" }]); assert.match(ui.text(), /Không có nội dung thuộc mức đã chọn/);

});

test("mastery gives neutral next steps before there is enough evidence", async (t) => {
  const item = { conceptId: "concept", conceptName: "Nguyên phân", topicId: "topic", documentId: "doc", masteryScore: 0.5, evidenceCount: 0, correctEvidence: 0, incorrectEvidence: 0, state: "NEW", targetDifficulty: "EASY", updatedAt: new Date().toISOString() };
  const ui = await renderComponent(t, "components/student/study-coach-mastery-page.tsx", "StudyCoachMasteryPage", {
    getMastery: async () => ({ items: [item], total: 1, activity: { flashcardReviewCount: 0, quizAnswerCount: 0, flashcardSessionCount: 0, quizCompletionCount: 0, totalCompletedSessions: 0, totalActivityCount: 0 }, policy: { minimumEvidenceRequired: 3 } }),
    getMaterial: async () => ({ id: "doc", title: "Sinh học.pdf", readyForStudy: true }),
  }, { materialId: "doc" });
  assert.match(ui.text(), /Bắt đầu hành trình học tập/);
  assert.match(ui.text(), /Bắt đầu luyện tập/);
  assert.match(ui.text(), /Chưa đủ thông tin đánh giá/);
  assert.doesNotMatch(ui.text(), /Mức hiểu bài: 50%/);
  assert.doesNotMatch(ui.text(), /Ôn lại kiến thức nền/);
});

test("Study Coach groups mastery by material instead of mixing concepts", async (t) => {
  const first = { conceptId: "c1", conceptName: "Khái niệm A", topicId: "t1", documentId: "doc-a", masteryScore: 0.4, evidenceCount: 3, correctEvidence: 1, incorrectEvidence: 2, state: "NEEDS_SUPPORT", targetDifficulty: "EASY", updatedAt: new Date().toISOString() };
  const second = { ...first, conceptId: "c2", conceptName: "Khái niệm B", documentId: "doc-b", masteryScore: 0.9, correctEvidence: 3, incorrectEvidence: 0, state: "STRONG", targetDifficulty: "HARD" };
  const api = {
    getCapabilities: async () => capabilities(),
    getMastery: async () => ({ items: [first, second], total: 2, activity: { flashcardReviewCount: 0, quizAnswerCount: 6, totalActivityCount: 6 } }),
    getMaterials: async () => ({ items: [{ id: "doc-a", title: "Sinh học.pdf", readyForStudy: true }, { id: "doc-b", title: "Tin học.pdf", readyForStudy: true }], meta: { page: 1, limit: 100, total: 2, totalPages: 1 } }),
    getInsights: async () => ({ items: [], total: 0 }),
    getDueQueue: async () => ({ dueCount: 0, newCount: 0 }),
  };
  const ui = await renderComponent(t, "components/student/study-coach-home-page.tsx", "StudyCoachHomePage", api);
  assert.match(ui.text(), /Tài liệu học tập của bạn/);
  assert.match(ui.text(), /Sinh học\.pdf/);
  assert.match(ui.text(), /Bạn nên học gì tiếp theo/);
  assert.match(ui.text(), /Lối tắt học tập/);
  assert.equal(ui.renderer.root.findAllByType("button").filter((button) => childText(button.props.children).includes("Luyện tập ngay")).length, 2, "each material has one learning action, without repeating the first action in a greeting banner");
  assert.doesNotMatch(ui.text(), /Năng lực theo khái niệm/);
  assert.ok(ui.button("Tự học"));
  assert.ok(ui.button("Ôn tập bài kiểm tra"));
  assert.doesNotMatch(ui.text(), /exam-review-panel/);
  await act(async () => { ui.button("Ôn tập bài kiểm tra").props.onClick(); await flush(); });
  assert.match(ui.text(), /exam-review-panel/);
  assert.doesNotMatch(ui.text(), /Tình hình học tập hiện tại/);
  assert.doesNotMatch(ui.text(), /Tài liệu học tập của bạn/);
});

test("insights render safe ready/fallback states, preserve action order and prevent duplicate generation", async (t) => {
  let current = null; let posts = 0; let resolvePost;
  const pending = new Promise((resolve) => { resolvePost = resolve; });
  const api = { getCapabilities: async () => capabilities(), getMaterials: async () => materialPage(), getMastery: async () => insightProgress(), getInsights: async () => ({ items: current ? [current] : [], total: current ? 1 : 0 }), generateInsight: async () => { posts += 1; return pending; } };
  const ui = await renderComponent(t, "components/student/study-coach-insights-page.tsx", "StudyCoachInsightsPage", api);
  const generate = ui.button("Xem nhận xét");
  await act(async () => { generate.props.onClick(); generate.props.onClick(); await flush(); });
  assert.equal(posts, 1); assert.match(ui.text(), /Đang chuẩn bị nhận xét/);
  await act(async () => { resolvePost(insight("FALLBACK")); await flush(); });
  assert.match(ui.text(), /nhận định tạm thời/i); assert.match(ui.text(), /Làm bài luyện/); assert.match(ui.text(), /Tế bào/); assert.match(ui.text(), /Nên ưu tiên ôn lại/); assert.doesNotMatch(ui.text(), /Ngôn ngữ phân tích|English/);
});

test("insights distinguish document scope and treat the backend disabled flag as product state", async (t) => {
  const calls = []; let posts = 0;
  const api = {
    getCapabilities: async () => capabilities(),
    getMaterials: async () => materialPage(),
    getMastery: async () => insightProgress(),
    getInsights: async (...args) => { calls.push(args); return { items: [], total: 0 }; },
    generateInsight: async () => { posts += 1; throw { disabled: true, message: "Learning insight generation is not enabled" }; },
  };
  const ui = await renderComponent(t, "components/student/study-coach-insights-page.tsx", "StudyCoachInsightsPage", api);
  const scopeSelect = ui.renderer.root.findAllByType("select")[0];
  await act(async () => { scopeSelect.props.onChange({ target: { value: "DOCUMENT" } }); await flush(); });
  assert.equal(calls.at(-1)[0].scope, "DOCUMENT"); assert.equal(calls.at(-1)[0].documentId, "doc");
  await act(async () => { ui.button("Xem nhận xét").props.onClick(); await flush(); });
  assert.equal(posts, 1); assert.match(ui.text(), /Nhận xét học tập đang tạm ngừng/); assert.doesNotMatch(ui.text(), /AI failed/i);
});

test("insights with no evidence show objective guidance instead of strengths or weaknesses", async (t) => {
  const emptyInsight = { ...insight("INSUFFICIENT_DATA", "DOCUMENT"), summary: "Chưa đủ dữ liệu", strengths: [], weakAreas: [], progress: [], nextActions: [], mastery: insightProgress(false).items, quiz: { attemptCount: 0, completedAttempts: 0, questionCount: 0, score: 0, answeredCount: 0, correctCount: 0, incorrectCount: 0, accuracy: null, meanResponseTimeMs: null }, flashcards: { reviewCount: 0, againCount: 0, hardCount: 0, goodCount: 0, easyCount: 0 } };
  const api = { getCapabilities: async () => capabilities(), getMaterials: async () => materialPage(), getMastery: async () => insightProgress(false), getInsights: async () => ({ items: [emptyInsight], total: 1 }) };
  const ui = await renderComponent(t, "components/student/study-coach-insights-page.tsx", "StudyCoachInsightsPage", api, { search: "?documentId=doc" });
  assert.match(ui.text(), /Hãy luyện tập để biết bạn hiểu bài đến đâu/);
  assert.match(ui.text(), /Dựa trên kết quả luyện tập của bạn/);
  assert.ok(ui.button("Làm bài luyện"));
  assert.ok(ui.button("Ôn thẻ ghi nhớ"));
  assert.doesNotMatch(ui.text(), /Điểm mạnh|Cần củng cố/);
});

test("Study Coach production UI does not reference forbidden learning internals or direct AI providers", () => {
  const files = ["components/student/study-coach-home-page.tsx", "components/student/study-coach-mastery-page.tsx", "components/student/study-coach-insights-page.tsx", "lib/study-coach-api.ts"];
  const source = files.map((file) => fs.readFileSync(path.resolve(file), "utf8")).join("\n");
  for (const forbidden of ["correctOptionIndexes", "answerKey", "alpha", "beta", "Gemini", "GEMINI_API_KEY", "studentId"]) assert.doesNotMatch(source, new RegExp(forbidden, "i"));
  for (const selector of ["study-coach-home", "mastery-overview", "mastery-concept", "insight-summary", "insight-next-action", "insight-generate"]) assert.match(source, new RegExp(selector));
});

test("student Study Coach routes reuse the student study permission", () => {
  const filename = path.resolve("lib/permissions.ts");
  const compiled = ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  loaded._compile(compiled, filename);

  assert.equal(loaded.exports.routePermission("/student/study-coach"), "study.read");
  assert.equal(
    loaded.exports.routePermission("/student/study-coach/materials/document-1"),
    "study.read",
  );
  assert.equal(loaded.exports.routePermission("/student/review/flashcards"), "study.read");
});

test("document-scoped learning pages preserve the selected material context", () => {
  const files = [
    "components/student/student-flashcards-page.tsx",
    "components/student/student-quiz-page.tsx",
    "components/student/study-coach-mastery-page.tsx",
    "components/student/study-coach-insights-page.tsx",
  ];
  for (const file of files) {
    const source = fs.readFileSync(path.resolve(file), "utf8");
    assert.match(source, /student\/study-coach\/materials/);
    assert.match(source, /Quay lại tài liệu/);
  }
});

test("mastery keeps progress when history fails and retries without inventing zero accuracy", async (t) => {
  let failed = true;
  const ui = await renderComponent(t, "components/student/study-coach-mastery-page.tsx", "StudyCoachMasteryPage", {
    getMaterial: async () => ({ id: "doc", title: "cells.pdf", readyForStudy: true }),
    getMastery: async () => insightProgress(),
    getQuizHistory: async () => { if (failed) throw new Error("offline"); return { items: [], total: 0 }; },
  }, { materialId: "doc" });
  assert.match(ui.text(), /Tế bào/); assert.match(ui.text(), /Chưa tải được lịch sử bài luyện/);
  assert.doesNotMatch(ui.text(), /"0%"/);
  failed = false;
  await act(async () => { ui.button("Thử lại").props.onClick(); await flush(); });
  assert.doesNotMatch(ui.text(), /Chưa tải được lịch sử bài luyện/);
  assert.match(ui.text(), /Hoàn thành bài luyện đầu tiên/);
});

for (const count of [1, 3]) test(`mastery renders ${count} real history results without claiming a mastery trend`, async (t) => {
  const history = Array.from({ length: count }, (_, i) => ({ attemptId: `attempt-${i}`, document: { id: "doc" }, submittedAt: `2026-12-${10 + i}T08:00:00Z`, totalQuestions: 10, answeredCount: 8, correctCount: i + 2, percentage: (i + 2) * 10 }));
  const ui = await renderComponent(t, "components/student/study-coach-mastery-page.tsx", "StudyCoachMasteryPage", {
    getMaterial: async () => ({ id: "doc", title: "cells.pdf", readyForStudy: true }), getMastery: async () => insightProgress(), getQuizHistory: async () => ({ items: history, total: count }),
  }, { materialId: "doc" });
  assert.equal(ui.renderer.root.findAllByType("polyline").length, count > 1 ? 1 : 0);
  const chart = ui.renderer.root.findAllByType("svg").find((node) => node.props["aria-label"]?.startsWith("Kết quả đúng"));
  assert.equal(chart?.findAllByType("circle").length ?? 0, count > 1 ? count : 0);
  assert.match(ui.text(), /không phải kết luận năng lực tăng hay giảm/);
  assert.ok(ui.renderer.root.findAllByType("li").some((node) => childText(node.props.children).includes("2/10 câu đúng")));
  assert.match(ui.text(), count === 1 ? /25%/ : /38%/);
});

for (const state of ["processing", "disabled", "empty", "failure"]) test(`mastery ${state} state has explicit guidance and no invented concept scores`, async (t) => {
  const ui = await renderComponent(t, "components/student/study-coach-mastery-page.tsx", "StudyCoachMasteryPage", {
    getCapabilities: async () => { const caps = capabilities(); if (state === "disabled") caps.mastery.enabled = false; return caps; },
    getMaterial: async () => ({ id: "doc", title: "cells.pdf", lifecycle: "PROCESSING", readyForStudy: state !== "processing" }),
    getMastery: async () => { if (state === "failure") throw new Error("Không thể tải tiến độ học tập."); return { ...insightProgress(), items: [], total: 0 }; },
  }, { materialId: "doc" });
  const messages = { processing: /Tiến độ xuất hiện sau khi tài liệu được xử lý xong/, disabled: /Theo dõi tiến độ hiện chưa được bật/, empty: /Tài liệu chưa có nội dung để đánh giá/, failure: /Không thể tải tiến độ học tập/ };
  assert.match(ui.text(), messages[state]);
  assert.equal(ui.renderer.root.findAll((node) => node.props["data-testid"] === "mastery-concept").length, 0);
});

test("mastery paginates details and resets filters without changing summaries or refetching progress", async (t) => {
  let reads = 0;
  const base = insightProgress().items[0];
  const items = Array.from({ length: 23 }, (_, i) => ({ ...base, conceptId: `concept-${i}`, conceptName: `Nội dung ${String(i).padStart(2, '0')}`, state: i < 3 ? 'NEEDS_SUPPORT' : i < 5 ? 'NEW' : 'STRONG', evidenceCount: i === 3 ? .5 : i === 4 ? 0 : 4 }));
  const ui = await renderComponent(t, "components/student/study-coach-mastery-page.tsx", "StudyCoachMasteryPage", {
    getMaterial: async () => ({ id: 'doc', title: 'cells.pdf', readyForStudy: true }),
    getMastery: async () => { reads++; return { ...insightProgress(), items, total: items.length }; },
  }, { materialId: 'doc' });
  const rows = () => ui.renderer.root.findAllByProps({ 'data-testid': 'mastery-concept' });
  const coverage = () => ui.renderer.root.findAllByProps({ 'aria-label': 'Phạm vi kiến thức đã luyện tập' })[0];
  assert.equal(rows().length, 10);
  assert.match(childText(rows()[0].props.children), /Nội dung 00/);
  assert.equal(coverage().props['aria-valuenow'], 22, 'fractional evidence counts as practiced, not evaluated');
  assert.equal(coverage().props['aria-valuemax'], 23);
  const next = () => ui.renderer.root.findAllByType('button').find((b) => b.props['aria-label'] === 'Trang sau');
  await act(async () => next().props.onClick());
  assert.equal(rows().length, 10);
  await act(async () => next().props.onClick());
  assert.equal(rows().length, 3);
  await act(async () => ui.button('Xem nội dung cần ôn').props.onClick());
  assert.equal(rows().length, 3);
  assert.equal(ui.renderer.root.findByType('select').props.value, 'NEEDS_SUPPORT');
  assert.equal(coverage().props['aria-valuenow'], 22, 'filtering must not change whole-document metrics');
  assert.equal(reads, 1);
  assert.match(ui.text(), /chưa phải xác nhận hoàn thành tài liệu/);
});

test("mastery retries only history and leaves progress visible while the retry is pending", async (t) => {
  let progressReads = 0, historyReads = 0, finish;
  const ui = await renderComponent(t, "components/student/study-coach-mastery-page.tsx", "StudyCoachMasteryPage", {
    getMaterial: async () => ({ id: 'doc', title: 'cells.pdf', readyForStudy: true }),
    getMastery: async () => { progressReads++; return insightProgress(); },
    getQuizHistory: async () => { if (++historyReads === 1) throw new Error('offline'); return new Promise((resolve) => { finish = resolve; }); },
  }, { materialId: 'doc' });
  await act(async () => ui.button('Thử lại').props.onClick());
  assert.match(ui.text(), /Tế bào/);
  assert.match(ui.text(), /Đang tải lịch sử/);
  assert.equal(progressReads, 1);
  await act(async () => { finish({ items: [], total: 0 }); await flush(); });
  assert.equal(progressReads, 1);
  assert.doesNotMatch(ui.text(), /Chưa tải được lịch sử bài luyện/);
});

test("mastery excludes other documents and does not recommend a disabled quiz", async (t) => {
  const current = insightProgress();
  const ui = await renderComponent(t, "components/student/study-coach-mastery-page.tsx", "StudyCoachMasteryPage", {
    getMaterial: async () => ({ id: 'doc', title: 'cells.pdf', readyForStudy: true }),
    getCapabilities: async () => ({ ...capabilities(), quiz: { enabled: false } }),
    getMastery: async () => ({ ...current, items: [...current.items, { ...current.items[0], conceptId: 'other', documentId: 'other-doc', conceptName: 'Không thuộc tài liệu' }] }),
    getQuizHistory: async () => { throw new Error('disabled quiz must not be fetched'); },
  }, { materialId: 'doc' });
  assert.doesNotMatch(ui.text(), /Không thuộc tài liệu/);
  assert.equal(ui.button('Tiếp tục luyện tập'), undefined);
  assert.ok(ui.button('Ôn thẻ ghi nhớ'));
  assert.match(ui.text(), /chỉ cập nhật khi có kết quả bài luyện/);
});
