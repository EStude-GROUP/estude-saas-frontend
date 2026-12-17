require("./helpers/register-ui.cjs");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { act, create } = require("react-test-renderer");
const fs = require("node:fs"), path = require("node:path"), Module = require("node:module"), ts = require("typescript");
const { filterTeacherClasses } = require("../lib/teacher-class-filters.ts");
global.IS_REACT_ACT_ENVIRONMENT = true;
const math = { id: "math", code: "TOAN", name: "Toán học" };
const history = { id: "history", code: "SU", name: "Lịch sử" };
const classes = [
  { id: "a", name: "12A8", code: "12A8", academicYearId: "y1", subjects: [math, history], studentCount: 1 },
  { id: "b", name: "11A1", code: "11A1", academicYearId: "y2", subjects: [history], studentCount: 2 },
  { id: "home", name: "12A2", code: "12A2", academicYearId: "y1", subjects: [], studentCount: 30, isHomeroomTeacher: true },
];
const course = (id, classId, subject, termId, status, yearId = "y1") => ({ id, primaryClassId: classId, subjectId: subject.id,
  subject, termId, term: { id: termId, name: termId === "t1" ? "Học kỳ 1" : "Học kỳ 2" }, academicYearId: yearId,
  academicYear: { id: yearId, name: yearId === "y1" ? "2026–2027" : "2025–2026" }, status });
const courses = [course("math-t1", "a", math, "t1", "OPEN"), course("history-t2", "a", history, "t2", "DRAFT"),
  course("old-history", "b", history, "t-old", "CLOSED", "y2")];
const empty = { yearId: "", termId: "", status: "", search: "" };
const filter = (changes) => filterTeacherClasses(classes, courses, { ...empty, ...changes });

test("keeps classes grouped while showing each subject and term as a separate course", () => {
  const rows = filter({});
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0].courses.map((c) => c.id), ["math-t1", "history-t2"]);
  assert.equal(rows[2].schoolClass.isHomeroomTeacher, true);
});
test("term and status must match one course, not separate courses in the same class", () => {
  assert.deepEqual(filter({ termId: "t1", status: "DRAFT" }), []);
  const rows = filter({ termId: "t1", status: "OPEN" });
  assert.deepEqual(rows.map((r) => r.schoolClass.id), ["a"]);
  assert.deepEqual(rows[0].courses.map((c) => c.id), ["math-t1"]);
});
test("year filters include homeroom-only classes; status filters require a real course", () => {
  assert.deepEqual(filter({ yearId: "y1" }).map((r) => r.schoolClass.id), ["a", "home"]);
  assert.deepEqual(filter({ yearId: "y1", status: "CLOSED" }), []);
  assert.deepEqual(filter({ status: "CLOSED" }).map((r) => r.schoolClass.id), ["b"]);
});
test("search finds Vietnamese subjects without accents and only searches matching periods", () => {
  assert.deepEqual(filter({ search: "lich su" }).map((r) => r.schoolClass.id), ["a", "b"]);
  assert.deepEqual(filter({ termId: "t1", search: "lich su" }), []);
});
test("a legacy subject has no invented status and is excluded by a status filter", () => {
  const input = [{ ...classes[0], subjects: [math, { id: "chemistry", name: "Hóa học" }] }];
  assert.equal(filterTeacherClasses(input, courses, empty)[0].legacySubjects[0].id, "chemistry");
  assert.deepEqual(filterTeacherClasses(input, [], { ...empty, status: "OPEN" }), []);
});

const text = (value) => typeof value === "string" ? value : Array.isArray(value) ? value.map(text).join("") : value?.props ? text(value.props.children) : "";
async function mount(t, rosterLoader) {
  const calls = [], filename = path.resolve("components/teacher/assigned-classes-panel.tsx");
  const loaded = new Module(filename, module); loaded.filename = filename; loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const original = loaded.require.bind(loaded);
  loaded.require = (id) => {
    if (id === "next/navigation") return { useRouter: () => ({ push: (href) => calls.push(href) }) };
    if (id === "@/components/ui/portal-link") return { __esModule: true, default: (props) => React.createElement("a", props) };
    if (id === "@/components/ui/form-control") return {
      Input: (props) => React.createElement("input", props),
      CustomSelect: ({ ariaLabel, value, onValueChange, options }) => React.createElement("select", {
        "aria-label": ariaLabel, value, onChange: (event) => onValueChange(event.target.value),
      }, options.map((option) => React.createElement("option", { key: option.value, value: option.value }, option.label))),
    };
    if (id === "@/lib/assessment-api") return { academicDataService: {
      getTeacherAssignedClasses: async () => classes,
      getAcademicYears: async () => [{ id: "y1", name: "2026–2027" }, { id: "y2", name: "2025–2026" }],
      getTeacherAssignedClassRoster: async (id) => {
        calls.push(["roster", id]);
        return rosterLoader ? rosterLoader(id) : { students: [{ id: `student-${id}`, fullName: `Học sinh lớp ${id}`, accountName: `hs-${id}` }] };
      },
    } };
    if (id === "@/lib/course-offering-api") return { courseOfferingApi: { list: async () => courses } };
    return original(id);
  };
  loaded._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText, filename);
  let ui;
  await act(async () => { ui = create(React.createElement(loaded.exports.TeacherAssignedClassesPanel)); await new Promise(setImmediate); });
  t.after(async () => { await act(async () => ui.unmount()); });
  return { ui, calls,
    cards: () => ui.root.findAllByType("button").filter((node) => node.props["aria-pressed"] !== undefined),
    select: async (label, value) => act(async () => ui.root.findByProps({ "aria-label": label }).props.onChange({ target: { value } })),
    links: () => ui.root.findAllByType("a").map((node) => node.props.href),
    shown: () => JSON.stringify(ui.toJSON()),
  };
}
test("class panel shows year, period, individual statuses and exact course links without splitting the class", async (t) => {
  const page = await mount(t);
  assert.equal(page.cards().length, 3);
  assert.match(text(page.cards()[0]), /Toán họcĐang giảng dạy/);
  assert.match(text(page.cards()[0]), /Lịch sửBản nháp/);
  assert.match(text(page.cards()[0]), /2026–2027/);
  assert.deepEqual(page.links(), ["/teacher/classes/a?subjectId=math&courseOfferingId=math-t1", "/teacher/classes/a?subjectId=history&courseOfferingId=history-t2"]);
  await page.select("Lọc phân công theo học kỳ", "t1");
  assert.equal(page.cards().length, 1);
  assert.deepEqual(page.links(), ["/teacher/classes/a?subjectId=math&courseOfferingId=math-t1"]);
  await page.select("Lọc theo trạng thái môn học", "DRAFT");
  assert.equal(page.cards().length, 0);
  assert.deepEqual(page.links(), []);
  assert.doesNotMatch(page.shown(), /Học sinh lớp a/);
});
test("changing year resets the old term and selects a class from the filtered results", async (t) => {
  const page = await mount(t);
  await page.select("Lọc phân công theo học kỳ", "t1");
  await page.select("Lọc phân công theo năm học", "y2");
  assert.equal(page.ui.root.findByProps({ "aria-label": "Lọc phân công theo học kỳ" }).props.value, "");
  assert.equal(page.cards().length, 1);
  assert.match(text(page.cards()[0]), /11A1/);
  assert.match(page.shown(), /Học sinh lớp b/);
  assert.doesNotMatch(page.shown(), /Học sinh lớp a/);
});
test("late roster responses cannot overwrite the selected class after filtering", async (t) => {
  let finishFirst;
  const pending = new Promise((resolve) => { finishFirst = resolve; });
  const page = await mount(t, (id) => id === "a" ? pending : Promise.resolve({ students: [{ id: "b-student", fullName: "Học sinh lớp B", accountName: "hsB" }] }));
  await page.select("Lọc phân công theo năm học", "y2");
  await act(async () => finishFirst({ students: [{ id: "a-student", fullName: "Học sinh lớp A", accountName: "hsA" }] }));
  assert.match(page.shown(), /Học sinh lớp B/);
  assert.doesNotMatch(page.shown(), /Học sinh lớp A/);
});
