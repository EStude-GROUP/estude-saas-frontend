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

function loadFooter(tenant) {
  const filename = path.resolve("components/auth/login-school-footer.tsx");
  const mod = new Module(filename, module);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(path.dirname(filename));
  const original = mod.require.bind(mod);
  mod.require = (id) => (id === "@/context/tenant-context" ? { useTenant: () => tenant } : original(id));
  mod._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    }).outputText,
    filename,
  );
  return mod.exports.LoginSchoolFooter;
}

async function render(t, branding) {
  const Footer = loadFooter(branding ? { name: "LQĐ", branding: { displayName: "LQĐ", ...branding } } : null);
  let ui;
  await act(async () => { ui = create(React.createElement(Footer, { onCover: true })); });
  t.after(async () => act(async () => ui.unmount()));
  return ui;
}
const text = (ui) => JSON.stringify(ui.toJSON());

test("shows address, a dialable phone and a looping notice", async (t) => {
  const ui = await render(t, { address: "12 Lê Lợi, Quy Nhơn", phone: "0256 3822 123", loginNotice: "Nghỉ lễ 2/9" });
  assert.match(text(ui), /12 Lê Lợi, Quy Nhơn/);
  assert.equal(ui.root.findByType("a").props.href, "tel:02563822123");
  const [track] = ui.root.findAll((node) => node.type === "span" && node.props.className?.includes("login-ticker-track"));
  assert.deepEqual(track.children, ["Nghỉ lễ 2/9"], "one copy enters from the right edge");
  assert.match(text(ui), /Thông báo: /, "screen readers get the notice once");
});

test("renders only the parts that are set, and nothing when empty", async (t) => {
  const noticeOnly = await render(t, { loginNotice: "Chào mừng" });
  assert.equal(noticeOnly.root.findAllByType("a").length, 0);
  assert.doesNotMatch(text(noticeOnly), /Địa chỉ/);
  const contactOnly = await render(t, { phone: "0909" });
  assert.doesNotMatch(text(contactOnly), /Thông báo/);
  assert.equal((await render(t, { address: " ", phone: "", loginNotice: "" })).toJSON(), null);
  assert.equal((await render(t, null)).toJSON(), null);
});
