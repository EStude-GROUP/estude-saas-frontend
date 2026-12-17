const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), Module = require("node:module");
const ts = require("typescript"), React = require("react");
const { act, create } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;

async function mount(t, refresh, cached = false) {
  const filename = path.resolve("components/assessment/question-image-viewer.tsx");
  const loaded = new Module(filename, module);
  loaded.filename = filename; loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const original = loaded.require.bind(loaded);
  loaded.require = (id) => {
    if (id === "@/components/ui/button") return { Button: ({ children, ...props }) => React.createElement("button", props, children) };
    if (id === "@/components/ui/modal") return { Modal: ({ open, children, onClose }) => open ? React.createElement("div", { role: "dialog" },
      React.createElement("button", { "aria-label": "Đóng", onClick: onClose }), children) : null };
    return original(id);
  };
  loaded._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText, filename);
  let renderer;
  const props = { src: "https://images.example/expired.png", alt: "Câu hỏi 2", onRefresh: refresh };
  const view = (changes = {}) => React.createElement(loaded.exports.QuestionImageViewer, { ...props, ...changes });
  await act(async () => { renderer = create(view(), { createNodeMock: (element) =>
    cached && element.type === "img" ? { complete: true, naturalWidth: 1600, naturalHeight: 1200 } : null,
  }); });
  t.after(async () => { await act(async () => renderer.unmount()); });
  const buttons = () => renderer.root.findAllByType("button");
  const text = (node) => typeof node === "string" ? node : Array.isArray(node) ? node.map(text).join("") : node?.children ? text(node.children) : "";
  return {
    renderer,
    image: () => renderer.root.findAllByType("img")[0],
    button: (label) => buttons().find((b) => b.props["aria-label"] === label || text(b).includes(label)),
    shown: () => text(renderer.toJSON()),
    render: async (changes) => act(async () => renderer.update(view(changes))),
    loaded: async () => act(async () => renderer.root.findAllByType("img")[0].props.onLoad({ currentTarget: { naturalWidth: 1600, naturalHeight: 1200 } })),
    fail: async () => act(async () => renderer.root.findAllByType("img")[0].props.onError()),
  };
}

test("an already cached image exits loading even if its load event occurred before hydration", async (t) => {
  const page = await mount(t, undefined, true);
  assert.equal(page.button("Xem lớn").props.disabled, false);
  assert.doesNotMatch(page.shown(), /Đang tải ảnh/);
});

test("an expired image URL is renewed automatically once, without reloading the exam page", async (t) => {
  let calls = 0;
  const page = await mount(t, async () => { calls++; return "https://images.example/fresh.png"; });
  await page.fail();
  assert.equal(calls, 1);
  assert.equal(page.image().props.src, "https://images.example/fresh.png");
  await page.loaded();
  assert.equal(page.button("Xem lớn").props.disabled, false);
  assert.doesNotMatch(page.shown(), /Chưa tải được/);
});

test("a second image failure stops automatic retries and offers an explicit retry", async (t) => {
  let calls = 0;
  const page = await mount(t, async () => { calls++; return `https://images.example/fresh-${calls}.png`; });
  await page.fail();
  await page.fail();
  assert.equal(calls, 1);
  assert.match(page.shown(), /Chưa tải được ảnh câu hỏi/);
  await act(async () => page.button("Tải lại ảnh").props.onClick());
  assert.equal(calls, 2);
  await page.loaded();
  assert.doesNotMatch(page.shown(), /Chưa tải được/);
});

test("failed renewal keeps the retry action available", async (t) => {
  let calls = 0;
  const page = await mount(t, async () => {
    if (++calls === 1) throw new Error("Offline");
    return "https://images.example/reconnected.png";
  });
  await page.fail();
  assert.match(page.shown(), /Chưa tải được ảnh câu hỏi/);
  await act(async () => page.button("Tải lại ảnh").props.onClick());
  assert.equal(page.image().props.src, "https://images.example/reconnected.png");
});

test("a late URL renewal cannot replace the image of the next question", async (t) => {
  let finish;
  const pending = new Promise((resolve) => { finish = resolve; });
  const page = await mount(t, () => pending);
  await page.fail();
  await page.render({ src: "https://images.example/question-3.png", alt: "Câu hỏi 3" });
  await act(async () => finish("https://images.example/question-2-renewed.png"));
  assert.equal(page.image().props.src, "https://images.example/question-3.png");
  assert.equal(page.image().props.alt, "Câu hỏi 3");
});

test("large-image zoom stays in the dialog and resets when reopened or switching questions", async (t) => {
  const page = await mount(t);
  await page.loaded();
  await act(async () => page.button("Xem lớn").props.onClick());
  assert.equal(page.renderer.root.findAllByProps({ role: "dialog" }).length, 1);
  await act(async () => page.button("Phóng to ảnh").props.onClick());
  assert.match(page.shown(), /125%/);
  await act(async () => page.button("Đóng").props.onClick());
  await act(async () => page.button("Xem lớn").props.onClick());
  assert.match(page.shown(), /100%/);
  await page.render({ src: "https://images.example/question-3.png" });
  assert.equal(page.renderer.root.findAllByProps({ role: "dialog" }).length, 0);
});
