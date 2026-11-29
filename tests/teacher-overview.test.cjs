require("./helpers/register-ui.cjs");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");
const { act, create } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const flat = (node) => node == null ? "" : typeof node === "string" ? node : Array.isArray(node) ? node.map(flat).join("") : flat(node.children) + (node.props && node.props.href ? ` [${node.props.href}]` : "") + (node.props && node.props["aria-label"] ? ` {${node.props["aria-label"]}}` : "");

const NOW = "2026-11-27T08:00:00.000Z";
const overview = (patch = {}) => ({
  generatedAt: NOW,
  toGradeTotal: 3,
  toGrade: [{ examId: "e1", title: "Giữa kỳ Toán", className: "12A1", subjectName: "Toán", pending: 3, oldestAt: "2026-11-25T08:00:00.000Z" }],
  closingSoon: [{ examId: "e2", title: "Kiểm tra 15 phút", className: "12A1", subjectName: "Toán", endsAt: "2026-11-28T08:00:00.000Z", recipients: 40, submitted: 31, notDone: 9 }],
  openSupport: 2,
  attentionTotal: 3,
  attention: [
    { studentId: "st1", name: "Nguyễn An", code: "HS01", className: "12A1", reasons: [{ kind: "ABSENT", detail: "Vắng 4 buổi (ngưỡng cảnh báo 3)" }, { kind: "DECLINING", detail: "Điểm giảm liên tiếp: 8 → 7 → 5" }] },
    { studentId: "st2", name: "Trần Bình", code: "HS02", className: "12A1", reasons: [{ kind: "MISSED", detail: "Chưa nộp 3/4 bài đã kết thúc" }] },
  ],
  hardQuestions: [{ questionId: "q1", content: "Năm nào Pháp đánh Đà Nẵng?", type: "SINGLE_CHOICE", answered: 25, accuracy: 0.24, exams: 2, flag: "TOO_DIFFICULT", wrongChoice: { label: "C", share: 0.52 } }],
  easyQuestions: [{ questionId: "q2", content: "Thủ đô của Việt Nam?", type: "SINGLE_CHOICE", answered: 30, accuracy: 0.97, exams: 1, flag: "TOO_EASY", wrongChoice: null }],
  passMarkNotice: "Đạt: từ điểm đạt của bài kiểm tra, mặc định 5/10 nếu chưa đặt.",
  groups: [{
    classId: "c1", subjectId: "s1", className: "12A1", subjectName: "Toán", students: 40, exams: 3, graded: 90, average: 7.25, passRate: 0.82,
    distribution: { excellent: 20, good: 40, average: 20, weak: 10 },
    recent: [{ examId: "e0", title: "15 phút", endsAt: "2026-11-01T00:00:00Z", average: 6.8, passRate: 0.7, graded: 40, recipients: 40 }, { examId: "e3", title: "Giữa kỳ", endsAt: "2026-11-20T00:00:00Z", average: 7.7, passRate: 0.9, graded: 40, recipients: 40 }],
  }],
  ...patch,
});

async function mount(t, data, { fail, exportFail } = {}) {
  const exportCalls = { count: 0 };
  const filename = path.resolve("components/teacher/teacher-overview-page.tsx");
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const original = loaded.require.bind(loaded);
  loaded.require = (id) => {
    if (id === "lucide-react") return new Proxy({}, { get: () => () => React.createElement("svg") });
    if (id === "@/components/ui/portal-link") return { __esModule: true, default: ({ children, href, className }) => React.createElement("a", { href, className }, children) };
    if (id === "@/components/ui/button") return { Button: ({ variant, permission, children, ...props }) => React.createElement("button", props, children) };
    if (id === "@/components/assessment/assessment-shell") return {
      AssessmentShell: ({ children }) => React.createElement("div", null, children),
      LoadingPanel: () => React.createElement("p", null, "Đang tải"),
      ErrorPanel: ({ message }) => React.createElement("p", { role: "alert" }, message),
    };
    if (id === "@/lib/dashboard-api") return { dashboardService: {
      getTeacherOverview: async () => { if (fail) throw new Error(fail); return data; },
      exportTeacherReport: async () => { exportCalls.count += 1; if (exportFail) throw new Error(exportFail); return new Blob(["xlsx"]); },
    } };
    return original(id);
  };
  loaded._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename);
  let renderer;
  await act(async () => { renderer = create(React.createElement(loaded.exports.TeacherOverviewPage)); await flush(); await flush(); });
  t.after(async () => { await act(async () => renderer.unmount()); });
  const button = (label) => renderer.root.findAllByType("button").find((node) => flat(node.children).includes(label));
  return { shown: () => flat(renderer.toJSON()), exports: loaded.exports, exportCalls, button };
}

test("formatting helpers use Vietnamese decimals and readable spans", async (t) => {
  const { exports } = await mount(t, overview());
  assert.equal(exports.formatScore(7.25), "7,25");
  assert.equal(exports.formatScore(null), "—");
  assert.equal(exports.formatPercent(0.824), "82%");
  assert.equal(exports.formatPercent(null), "—");
  assert.equal(exports.formatSpan(20 * 60 * 1000), "dưới 1 giờ");
  assert.equal(exports.formatSpan(5 * 3600 * 1000), "5 giờ");
  assert.equal(exports.formatSpan(72 * 3600 * 1000), "3 ngày");
});

test("the work to do now links to the exam submissions and shows how long things wait", async (t) => {
  const page = await mount(t, overview());
  const shown = page.shown();
  assert.match(shown, /Giữa kỳ Toán/);
  assert.match(shown, /3 bài chờ chấm · chờ 2 ngày/);
  assert.match(shown, /\[\/teacher\/exams\/e1\/submissions\]/);
  assert.match(shown, /còn 24 giờ/);
  assert.match(shown, /9\/40 chưa nộp/);
  assert.match(shown, /Yêu cầu hỗ trợ chưa trả lời/);
  assert.match(shown, /\[\/teacher\/support-requests\]/);
});

test("each class and subject shows average, pass rate, score bands and recent exams", async (t) => {
  const page = await mount(t, overview());
  const shown = page.shown();
  assert.match(shown, /Toán · 12A1/);
  assert.match(shown, /40 học sinh · 3 bài kiểm tra/);
  assert.match(shown, /7,25/);
  assert.match(shown, /82%/);
  assert.match(shown, /Giỏi 20, Khá 40, Trung bình 20, Yếu 10/);
  assert.match(shown, /6,8/);
  assert.match(shown, /7,7/);
  assert.match(shown, /mặc định 5\/10/);
});

test("nothing to do and no exams say so instead of showing empty boxes", async (t) => {
  const page = await mount(t, overview({ toGradeTotal: 0, toGrade: [], closingSoon: [], openSupport: 0, groups: [] }));
  const shown = page.shown();
  assert.match(shown, /Không có bài nào chờ chấm/);
  assert.match(shown, /Không có bài nào sắp hết hạn/);
  assert.match(shown, /Không có yêu cầu hỗ trợ nào đang chờ/);
  assert.match(shown, /Chưa có bài kiểm tra nào được công bố/);
});

test("a class with no graded work explains why there are no statistics", async (t) => {
  const group = { ...overview().groups[0], graded: 0, average: null, passRate: null, recent: [], distribution: { excellent: 0, good: 0, average: 0, weak: 0 } };
  const page = await mount(t, overview({ groups: [group] }));
  assert.match(page.shown(), /Chưa có bài nào được chấm xong/);
});

test("a failed load shows the error", async (t) => {
  const page = await mount(t, null, { fail: "Không có quyền" });
  assert.match(page.shown(), /Không có quyền/);
});

test("students needing attention show every reason and link to the student", async (t) => {
  const page = await mount(t, overview());
  const shown = page.shown();
  assert.match(shown, /Học sinh cần chú ý \(3\)/);
  assert.match(shown, /Nguyễn An/);
  assert.match(shown, /Vắng 4 buổi/);
  assert.match(shown, /Điểm giảm liên tiếp: 8 → 7 → 5/);
  assert.match(shown, /Chưa nộp 3\/4 bài đã kết thúc/);
  assert.match(shown, /\[\/teacher\/students\/st1\]/);
  assert.match(shown, /Còn 1 học sinh nữa, xem đầy đủ trong file xuất báo cáo/);
});

test("question analysis lists hard and easy questions with advice and a link to the bank", async (t) => {
  const page = await mount(t, overview());
  const shown = page.shown();
  assert.match(shown, /Câu cả lớp hay sai/);
  assert.match(shown, /Năm nào Pháp đánh Đà Nẵng\?/);
  assert.match(shown, /24% làm đúng/);
  assert.match(shown, /hay chọn nhầm C \(52%\)/);
  assert.match(shown, /Quá khó: dưới 30% học sinh làm đúng/);
  assert.match(shown, /Câu quá dễ/);
  assert.match(shown, /97% làm đúng/);
  assert.match(shown, /Quá dễ: trên 90%/);
  assert.match(shown, /\[\/teacher\/question-bank\/q1\/edit\]/);
});

test("nobody needing attention and no flagged questions say so", async (t) => {
  const page = await mount(t, overview({ attentionTotal: 0, attention: [], hardQuestions: [], easyQuestions: [] }));
  assert.match(page.shown(), /Chưa có học sinh nào cần chú ý/);
  assert.match(page.shown(), /Chưa có câu hỏi nào quá khó hoặc quá dễ/);
});

test("the export button downloads the workbook and shows a failure", async (t) => {
  const downloads = [];
  global.URL.createObjectURL = () => "blob:report";
  global.URL.revokeObjectURL = () => {};
  global.document = { createElement: () => ({ click() { downloads.push(this.download); } }) };
  const page = await mount(t, overview());
  await act(async () => { page.button("Xuất báo cáo").props.onClick(); await flush(); await flush(); });
  assert.equal(page.exportCalls.count, 1);
  assert.equal(downloads.length, 1);
  assert.match(downloads[0], /^bao-cao-giao-vien-\d{4}-\d{2}-\d{2}\.xlsx$/);
  const failing = await mount(t, overview(), { exportFail: "Không có quyền xuất" });
  await act(async () => { failing.button("Xuất báo cáo").props.onClick(); await flush(); await flush(); });
  assert.match(failing.shown(), /Không có quyền xuất/);
});
