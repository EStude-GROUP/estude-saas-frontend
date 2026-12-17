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
global.sessionStorage = (() => {
  const values = new Map();
  return { getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), clear: () => values.clear() };
})();

const textOf = (node) =>
  typeof node === "string" || typeof node === "number" ? String(node)
    : Array.isArray(node) ? node.map(textOf).join("")
      : textOf(node?.children ?? []);

function load() {
  const filename = path.resolve("components/student/study-review-reminder-popup.tsx");
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalRequire = loaded.require.bind(loaded);
  loaded.require = (id) => {
    if (id === "@/components/ui/button") return { Button: (props) => React.createElement("button", props) };
    if (id === "@/components/ui/modal") return { Modal: ({ open, title, onClose, children, footer }) => open ? React.createElement("section", { role: "dialog" }, title, React.createElement("button", { "aria-label": "Đóng", onClick: onClose }), children, footer) : null };
    return originalRequire(id);
  };
  loaded._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
  }).outputText, filename);
  return loaded.exports;
}

test("shows an unread study reminder and opens its review action", async (t) => {
  sessionStorage.clear();
  const { StudyReviewReminderPopup } = load();
  const reminder = { id: "reminder", title: "Nhắc ôn tập: Lịch sử", message: "Hãy ôn lại bài học.", readAt: null };
  const started = [];
  let renderer;
  await act(async () => {
    renderer = create(React.createElement(StudyReviewReminderPopup, {
      studentId: "student-1",
      notifications: [reminder, { ...reminder, id: "math", title: "Nhắc ôn tập: Toán học" }],
      onStartReview: async (item) => { started.push(item.id); },
    }));
    await new Promise(setImmediate);
  });
  t.after(async () => { await act(async () => renderer.unmount()); });
  assert.match(textOf(renderer.toJSON()), /Nhắc ôn tập: Lịch sử/);
  const buttons = renderer.root.findAllByType("button");
  const button = buttons.at(-1);
  assert.ok(button);
  await act(async () => { button.props.onClick(); await new Promise(setImmediate); });
  assert.deepEqual(started, ["reminder"]);
  assert.equal(renderer.toJSON(), null, "starting review must not open the next subject reminder");
});

const reminders = [
  { id: "history", title: "Nhắc ôn tập: Lịch sử", message: "Ôn lại Lịch sử.", readAt: null },
  { id: "math", title: "Nhắc ôn tập: Toán học", message: "Ôn lại Toán.", readAt: null },
];

for (const action of ["Để sau", "Đóng"]) {
  test(`${action} closes all automatic reminders for this student session`, async (t) => {
    sessionStorage.clear();
    const { StudyReviewReminderPopup } = load();
    let renderer;
    const props = { studentId: "student-1", notifications: reminders, onStartReview: async () => {} };
    await act(async () => { renderer = create(React.createElement(StudyReviewReminderPopup, props)); });
    t.after(async () => { await act(async () => renderer.unmount()); });
    assert.match(textOf(renderer.toJSON()), /Nhắc ôn tập: Lịch sử/);
    const button = renderer.root.findAllByType("button").find((item) => action === "Đóng" ? item.props["aria-label"] === action : textOf(item.children) === action);
    await act(async () => button.props.onClick());
    assert.equal(renderer.toJSON(), null);
    await act(async () => renderer.update(React.createElement(StudyReviewReminderPopup, { ...props, notifications: [...reminders, { ...reminders[0], id: "new" }] })));
    assert.equal(renderer.toJSON(), null, "notification polling must not reopen the popup");
    await act(async () => renderer.unmount());
    await act(async () => { renderer = create(React.createElement(StudyReviewReminderPopup, props)); });
    assert.equal(renderer.toJSON(), null, "page navigation or reload must not reopen the popup");
    assert.ok(reminders.every((item) => item.readAt === null), "dismiss does not mark other reminders as read");
  });
}

test("waits for unread reminders, scopes the session to the student, and resets for a new session", async (t) => {
  sessionStorage.clear();
  const { StudyReviewReminderPopup } = load();
  let renderer;
  const render = (studentId, notifications) => React.createElement(StudyReviewReminderPopup, { key: studentId, studentId, notifications, onStartReview: async () => {} });
  await act(async () => { renderer = create(render("student-1", [{ ...reminders[0], readAt: "2026-12-17" }, { ...reminders[1], title: "Bài tập mới" }])); });
  t.after(async () => { await act(async () => renderer.unmount()); });
  assert.equal(renderer.toJSON(), null);
  assert.equal(sessionStorage.getItem("estude:review-reminder-shown:student-1"), null);
  await act(async () => renderer.update(render("student-1", reminders)));
  assert.match(textOf(renderer.toJSON()), /Nhắc ôn tập: Lịch sử/);
  await act(async () => renderer.update(render("student-2", reminders)));
  assert.match(textOf(renderer.toJSON()), /Nhắc ôn tập: Lịch sử/, "another student has a separate popup allowance");
  await act(async () => renderer.update(render("student-1", reminders)));
  assert.equal(renderer.toJSON(), null);
  sessionStorage.clear();
  await act(async () => renderer.unmount());
  await act(async () => { renderer = create(render("student-1", reminders)); });
  assert.match(textOf(renderer.toJSON()), /Nhắc ôn tập: Lịch sử/);
});

test("storage failures do not block closing or trigger a queue of subject popups", async (t) => {
  const storage = global.sessionStorage;
  global.sessionStorage = { getItem() { throw new Error("Blocked"); }, setItem() { throw new Error("Blocked"); } };
  const { StudyReviewReminderPopup } = load();
  let renderer;
  const props = { studentId: "student-1", notifications: reminders, onStartReview: async () => {} };
  await act(async () => { renderer = create(React.createElement(StudyReviewReminderPopup, props)); });
  t.after(async () => { await act(async () => renderer.unmount()); global.sessionStorage = storage; });
  const button = renderer.root.findAllByType("button").find((item) => textOf(item.children) === "Để sau");
  await act(async () => button.props.onClick());
  await act(async () => renderer.update(React.createElement(StudyReviewReminderPopup, { ...props, notifications: [...reminders] })));
  assert.equal(renderer.toJSON(), null);
});
