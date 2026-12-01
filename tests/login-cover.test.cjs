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
global.window = { location: { search: "" } };

function loadForm(tenant) {
  const filename = path.resolve("components/auth/admin-login-form.tsx");
  const mod = new Module(filename, module);
  mod.filename = filename;
  mod.paths = Module._nodeModulePaths(path.dirname(filename));
  const mocks = {
    "@/context/tenant-context": { useTenant: () => tenant },
    "@/context/auth-context": { useAuth: () => ({ user: null, isInitializing: false, signIn: async () => ({}) }) },
    "@/lib/portal-navigation": { useRouter: () => ({ replace() {}, push() {} }) },
    "@/lib/auth-api": { ApiError: Error },
    "@/lib/role-routes": { getRoleHome: () => "/" },
    "@/components/brand-logo": { BrandLogo: () => null },
    "@/components/auth/auth-notice": { AuthNotice: () => null },
    "@/components/auth/form-field": { FormField: () => null },
    "@/components/ui/button": { Button: (props) => React.createElement("button", props) },
  };
  const original = mod.require.bind(mod);
  mod.require = (id) => (Object.hasOwn(mocks, id) ? mocks[id] : original(id));
  mod._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
    }).outputText,
    filename,
  );
  return mod.exports.StaffLoginForm;
}

const coverUrl = "/api/v1/tenant/cover?v=3";
const tenantWith = (branding) => ({ name: "Lê Quý Đôn", branding: { displayName: "Lê Quý Đôn", ...branding } });

async function render(t, tenant, role) {
  const Form = loadForm(tenant);
  let ui;
  await act(async () => { ui = create(React.createElement(Form, { role })); });
  t.after(async () => act(async () => ui.unmount()));
  return ui;
}

test("school portals show the cover photo behind the sign-in card", async (t) => {
  for (const role of ["STUDENT", "TEACHER", "PARENT"]) {
    const ui = await render(t, tenantWith({ coverUrl }), role);
    const [cover] = ui.root.findAllByType("img");
    assert.equal(cover.props.src, coverUrl, role);
  }
});

test("admin sign-in and schools without a cover keep the plain background", async (t) => {
  assert.equal((await render(t, tenantWith({ coverUrl }), "ADMIN")).root.findAllByType("img").length, 0);
  assert.equal((await render(t, tenantWith({ coverUrl: "" }), "STUDENT")).root.findAllByType("img").length, 0);
  assert.equal((await render(t, tenantWith({ coverUrl: "https://evil.test/x.jpg" }), "STUDENT")).root.findAllByType("img").length, 0);
  assert.equal((await render(t, null, "STUDENT")).root.findAllByType("img").length, 0);
});

test("a cover that fails to load falls back to the plain background", async (t) => {
  const ui = await render(t, tenantWith({ coverUrl }), "STUDENT");
  await act(async () => ui.root.findByType("img").props.onError());
  assert.equal(ui.root.findAllByType("img").length, 0);
});
