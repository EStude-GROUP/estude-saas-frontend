require("./helpers/register-ui.cjs");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { act, create } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;
require("react-dom").createPortal = (children) => children;
global.document = { visibilityState: "visible", addEventListener() {}, removeEventListener() {}, body: { style: {} } };
const { useConfirmation } = require("../components/ui/use-confirmation.tsx");

const flush = () => new Promise((resolve) => setTimeout(resolve, 0));
const text = (node) => typeof node === "string" ? node : Array.isArray(node) ? node.map(text).join("") : React.isValidElement(node) ? text(node.props.children) : "";

async function mount(t) {
  let ask;
  function Host() {
    const { confirm, confirmDialog } = useConfirmation();
    ask = confirm;
    return React.createElement("div", null, confirmDialog);
  }
  let renderer;
  await act(async () => { renderer = create(React.createElement(Host)); await flush(); });
  t.after(async () => { await act(async () => renderer.unmount()); });
  const button = (label) => renderer.root.findAllByType("button").find((node) => text(node.props.children).includes(label));
  return { ask: (options) => ask(options), button, shown: () => JSON.stringify(renderer.toJSON()), renderer };
}

test("the dialog shows the title and message and resolves true on confirm", async (t) => {
  const page = await mount(t);
  let answer;
  await act(async () => { page.ask({ title: "Xóa thư mục", message: "Có 24 câu hỏi", confirmLabel: "Xóa", tone: "danger" }).then((value) => { answer = value; }); await flush(); });
  assert.match(page.shown(), /Xóa thư mục/);
  assert.match(page.shown(), /Có 24 câu hỏi/);
  assert.equal(answer, undefined, "waits for the user");
  await act(async () => { page.button("Xóa").props.onClick(); await flush(); });
  assert.equal(answer, true);
  assert.doesNotMatch(page.shown(), /Có 24 câu hỏi/, "the dialog closes after answering");
});

test("cancel resolves false", async (t) => {
  const page = await mount(t);
  let answer;
  await act(async () => { page.ask({ title: "Hủy", message: "Chắc chắn?" }).then((value) => { answer = value; }); await flush(); });
  await act(async () => { page.button("Hủy").props.onClick(); await flush(); });
  assert.equal(answer, false);
});

test("asking again answers the unanswered question with false", async (t) => {
  const page = await mount(t);
  const answers = [];
  await act(async () => {
    page.ask({ title: "A", message: "một" }).then((value) => answers.push(["a", value]));
    page.ask({ title: "B", message: "hai" }).then((value) => answers.push(["b", value]));
    await flush();
  });
  assert.deepEqual(answers, [["a", false]]);
});
