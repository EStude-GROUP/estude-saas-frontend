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
const flush = () => new Promise(setImmediate);
const parent = { id: "parent", fullName: "Mẹ An", accountName: "mean" };
const student = (id) => ({ id, fullName: `Học sinh ${id}`, accountName: id });
const link = (id, status, parentId = parent.id) => ({ id: `link-${id}`, parent: { ...parent, id: parentId }, student: student(id), status, relationshipType: "MOTHER", createdAt: "2026-11-01T00:00:00Z" });
const page = (items, totalPages = 1) => ({ items, meta: { page: 1, limit: 100, total: items.length, totalPages } });

async function setup(t, options = {}) {
  const calls = [], notifications = [];
  const request = async (url, init = {}) => {
    const query = new URL(url, "http://test");
    calls.push({ url, query, init });
    if (init.method === "POST") return options.post?.(JSON.parse(init.body)) ?? { createdStudentIds: JSON.parse(init.body).studentIds, duplicateStudentIds: [], status: "ACTIVE" };
    if (query.pathname === "/users") return page([student("active"), student("pending"), student("revoked"), student("new")]);
    if (query.searchParams.has("search")) return options.preflight?.(query) ?? page([link("active", "ACTIVE"), link("pending", "PENDING"), link("revoked", "REVOKED")]);
    return page([]);
  };
  const wrap = (tag) => function TestElement({ children, ...props }) { return React.createElement(tag, props, children); };
  const ui = {
    Button: wrap("button"), Input: wrap("input"), Textarea: wrap("textarea"),
    DebouncedSearchInput: () => null, DateRangePicker: () => null,
    CustomSelect: ({ label, disabled }) => React.createElement("select", { "aria-label": label, disabled }),
    Modal: ({ open, children, title, footer }) => open ? React.createElement("section", { role: "dialog" }, title, children, footer) : null,
    ConfirmationDialog: () => null, ResponsiveFilterToolbar: ({ actions }) => actions,
    defineToolbarFilter: (props) => props, DataTableFooter: () => null,
    TableScrollArea: wrap("div"), Table: wrap("table"), TableHeader: wrap("thead"), TableHead: wrap("th"), TableBody: wrap("tbody"), TableCell: wrap("td"), TableLoadingBarRow: () => null, TableEmptyRow: () => null,
  };
  const cache = new Map();
  function load(relative) {
    if (cache.has(relative)) return cache.get(relative);
    const filename = path.resolve(relative);
    const loaded = new Module(filename, module);
    loaded.filename = filename;
    loaded.paths = Module._nodeModulePaths(path.dirname(filename));
    const original = loaded.require.bind(loaded);
    loaded.require = (id) => {
      if (id === "@/lib/auth-api") return { authenticatedRequest: request, ApiError: class extends Error {} };
      if (id === "@/lib/parent-student-links") return load("lib/parent-student-links.ts");
      if (id === "@/lib/assessment-api") return { academicDataService: { getClasses: async () => [] } };
      if (id === "@/components/ui/action-notification") return { useActionNotification: () => ({ notify: (message) => notifications.push(message) }) };
      if (id.startsWith("@/components/ui/")) return ui;
      return original(id);
    };
    loaded._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX } }).outputText, filename);
    cache.set(relative, loaded.exports);
    return loaded.exports;
  }
  const helper = load("lib/parent-student-links.ts");
  const { ParentStudentLinksPanel } = load("components/admin/parent-student-links-panel.tsx");
  global.window = { setTimeout, clearTimeout };
  let view;
  await act(async () => { view = create(React.createElement(ParentStudentLinksPanel)); await flush(); });
  t.after(async () => { await act(async () => view.unmount()); delete global.window; });
  const text = () => JSON.stringify(view.toJSON());
  const childText = (value) => typeof value === "string" ? value : Array.isArray(value) ? value.map(childText).join("") : value?.props ? childText(value.props.children) : "";
  const button = (label) => view.root.findAllByType("button").find((node) => (node.props["aria-label"] ?? childText(node.props.children)).includes(label));
  const lookup = (role) => view.root.findAll((node) => node.type?.name === "UserLookup").find((node) => node.props.role === role);
  const chooseParent = async (value = parent) => act(async () => { lookup("PARENT").props.onChange(value); await flush(); });
  const chooseStudent = async (id) => act(async () => { lookup("STUDENT").props.onSelect(student(id)); await flush(); });
  const open = async () => act(async () => { button("Tạo mới").props.onClick(); await flush(); });
  const submit = async () => act(async () => { (button("Tạo liên kết") ?? button("Liên kết lại")).props.onClick(); await flush(); });
  return { view, calls, notifications, helper, lookup, chooseParent, chooseStudent, open, submit, button, text };
}

test("defaults to active links; checks all pages and exact parent without the table filters", async (t) => {
  const screen = await setup(t, { preflight: (query) => query.searchParams.get("page") === "1" ? page([link("new", "ACTIVE", "another-parent")], 2) : page([link("pending", "PENDING")], 2) });
  assert.equal(screen.calls[0].query.searchParams.get("status"), "ACTIVE");
  await screen.open();
  assert.equal(screen.lookup("STUDENT").props.disabled, true);
  await screen.chooseParent();
  assert.equal(screen.lookup("STUDENT").props.optionState(student("pending")).disabled, true);
  assert.equal(screen.lookup("STUDENT").props.optionState(student("new")).disabled, false);
  const checks = screen.calls.filter((call) => call.query.searchParams.has("search"));
  assert.deepEqual(checks.map((call) => call.query.searchParams.get("page")), ["1", "2"]);
  assert.ok(checks.every((call) => !call.query.searchParams.has("status")));
});

test("blocks active/pending pairs before submit and explains restoring a revoked link", async (t) => {
  const screen = await setup(t);
  await screen.open(); await screen.chooseParent();
  assert.match(screen.lookup("STUDENT").props.optionState(student("active")).hint, /Đã liên kết/);
  assert.match(screen.lookup("STUDENT").props.optionState(student("pending")).hint, /chờ duyệt/);
  await screen.chooseStudent("active"); await screen.chooseStudent("pending");
  assert.equal(screen.button("Tạo liên kết").props.disabled, true);
  await screen.submit();
  assert.equal(screen.calls.filter((call) => call.init.method === "POST").length, 0);
  await screen.chooseStudent("revoked");
  assert.match(screen.text(), /sử dụng liên kết cũ và giữ lịch sử/);
  assert.equal(screen.button("Liên kết lại").props.disabled, false);
  await screen.submit();
  assert.match(screen.notifications[0], /1 liên kết được khôi phục/);
  assert.equal(screen.view.root.findAllByProps({ role: "dialog" }).length, 0);
});

test("disables real lookup results for duplicates while leaving a different parent eligible", async (t) => {
  const screen = await setup(t);
  await screen.open(); await screen.chooseParent();
  await act(async () => { screen.lookup("STUDENT").findByType("input").props.onFocus(); });
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 280)); });
  assert.equal(screen.button("Học sinh active").props.disabled, true);
  assert.equal(screen.button("Học sinh pending").props.disabled, true);
  assert.equal(screen.button("Học sinh revoked").props.disabled, false);
  await screen.chooseParent({ ...parent, id: "other", accountName: "other" });
  assert.equal(screen.lookup("STUDENT").props.optionState(student("active")).disabled, false);
});

test("keeps submit locked on preflight error and allows retry", async (t) => {
  let failed = true;
  const screen = await setup(t, { preflight: () => { if (failed) throw new Error("offline"); return page([]); } });
  await screen.open(); await screen.chooseParent();
  assert.match(screen.text(), /Không thể kiểm tra liên kết/);
  assert.equal(screen.lookup("STUDENT").props.disabled, true);
  failed = false;
  await act(async () => { screen.button("Thử lại").props.onClick(); await flush(); });
  await screen.chooseStudent("new");
  assert.equal(screen.button("Tạo liên kết").props.disabled, false);
});

test("ignores the previous parent's delayed response and clears their selected students", async (t) => {
  let finish;
  const screen = await setup(t, { preflight: (query) => query.searchParams.get("search") === "slow" ? new Promise((resolve) => { finish = resolve; }) : page([]) });
  await screen.open(); await screen.chooseParent(); await screen.chooseStudent("new");
  await screen.chooseParent({ ...parent, id: "slow", accountName: "slow" });
  assert.equal(screen.lookup("STUDENT").props.disabled, true);
  await screen.chooseParent();
  await act(async () => { finish(page([link("new", "ACTIVE")])); await flush(); });
  assert.equal(screen.lookup("STUDENT").props.optionState(student("new")).disabled, false);
  assert.equal(screen.button("Tạo liên kết").props.disabled, true);
});

test("server race duplicates stay in the modal, preserve unfinished choices, and refresh validation", async (t) => {
  let changed = false;
  const screen = await setup(t, {
    preflight: () => page(changed ? [link("new", "PENDING")] : []),
    post: () => { changed = true; return { createdStudentIds: ["created"], duplicateStudentIds: ["new"], status: "PENDING" }; },
  });
  await screen.open(); await screen.chooseParent(); await screen.chooseStudent("created"); await screen.chooseStudent("new");
  await screen.submit();
  assert.equal(screen.view.root.findAllByProps({ role: "dialog" }).length, 1);
  assert.match(screen.text(), /đã có liên kết đang hiệu lực hoặc chờ duyệt/);
  assert.equal(screen.button("Tạo liên kết").props.disabled, true);
  assert.ok(screen.button("Bỏ chọn Học sinh new"));
  assert.equal(screen.button("Bỏ chọn Học sinh created"), undefined);
  assert.match(screen.notifications[0], /1 liên kết chờ duyệt/);
});
