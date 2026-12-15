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

const students = [
  { id: "student/an", name: "Nguyễn Đặng An", account: "hs10101" },
  { id: "binh", name: "Trần Bình", account: "BINH_02" },
  { id: "missing-account", name: "Lê Minh" },
];

async function setup(t, selection = false) {
  const filename = path.resolve("components/admin/course-student-table.tsx");
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const original = loaded.require.bind(loaded);
  loaded.require = (id) => {
    if (id === "@/components/ui/portal-link") return { __esModule: true, default: function TestLink({ prefetch, ...props }) { void prefetch; return React.createElement("a", props); } };
    return original(id);
  };
  loaded._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename);
  const { CourseStudentTable } = loaded.exports;
  const changes = [];
  function Harness() {
    const [ids, setIds] = React.useState(["student/an"]);
    return React.createElement("form", null, React.createElement(CourseStudentTable, { students, selection: selection ? {
      ids, disabled: false, onChange: (id, checked) => { changes.push({ id, checked }); setIds((current) => checked ? [...current, id] : current.filter((value) => value !== id)); },
    } : undefined }));
  }
  let view;
  await act(async () => { view = create(React.createElement(Harness)); });
  t.after(async () => { await act(async () => view.unmount()); });
  const search = () => view.root.findByProps({ "aria-label": "Tìm học sinh theo tên hoặc tên tài khoản" }).findByType("input");
  const filter = async (value) => act(async () => { search().props.onChange({ target: { value } }); });
  return { view, search, filter, changes, links: () => view.root.findAllByType("a"), text: () => JSON.stringify(view.toJSON()) };
}

test("filters names without accents or case and finds account names", async (t) => {
  const ui = await setup(t);
  await ui.filter("  NGUYEN DANG  ");
  assert.equal(ui.links().length, 1);
  assert.equal(ui.links()[0].props.href, "/admin/users/students/student%2Fan");
  await ui.filter("binh_02");
  assert.equal(ui.links().length, 1);
  assert.equal(ui.links()[0].props.href, "/admin/users/students/binh");
  await ui.filter("hs10101");
  assert.equal(ui.links()[0].props["aria-label"], "Xem chi tiết học sinh Nguyễn Đặng An");
  await ui.filter("không tồn tại");
  assert.equal(ui.links().length, 0);
  assert.match(ui.text(), /Không tìm thấy học sinh phù hợp/);
  await ui.filter("");
  assert.equal(ui.links().length, 3);
});

test("search Enter never submits the course editor and does not create a nested form", async (t) => {
  const ui = await setup(t);
  let prevented = false;
  ui.search().props.onKeyDown({ key: "Enter", preventDefault() { prevented = true; } });
  assert.equal(prevented, true);
  assert.equal(ui.view.root.findAllByType("form").length, 1);
});

test("filtering preserves manual enrollment selections and checkboxes remain separate from profile links", async (t) => {
  const ui = await setup(t, true);
  await ui.filter("binh");
  const checkbox = () => ui.view.root.findAllByType("input").find((node) => node.props.type === "checkbox");
  assert.equal(checkbox().props.checked, false);
  await act(async () => { checkbox().props.onChange({ target: { checked: true } }); });
  assert.equal(checkbox().props.checked, true);
  assert.deepEqual(ui.changes, [{ id: "binh", checked: true }]);
  assert.equal(ui.links()[0].findAllByType("input").length, 0);
  await ui.filter("");
  const checked = ui.view.root.findAllByType("input").filter((node) => node.props.type === "checkbox" && node.props.checked);
  assert.equal(checked.length, 2);
});
