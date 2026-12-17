const { test } = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { act, create } = require("react-test-renderer");
const { loadTypeScript } = require("./helpers/load-typescript.cjs");
global.IS_REACT_ACT_ENVIRONMENT = true;

const deferred = () => {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
};
const { eligibleExamQuestions } = loadTypeScript("lib/exam-question-picker.ts");

async function mount(t) {
  const requests = [];
  const { useExamQuestionBank } = loadTypeScript("lib/use-exam-question-bank.ts", (id) => {
    if (id === "@/lib/assessment-api") return { questionBankService: {
      getQuestions: (...args) => {
        const request = deferred();
        requests.push({ ...request, args });
        return request.promise;
      },
      getFolders: async () => [{ id: "math-folder", name: "Toán học - 12A8" }],
    } };
    return require(id);
  });
  let state;
  function Probe({ enabled, revision, subject }) {
    state = useExamQuestionBank(enabled, revision);
    return React.createElement("div", null,
      eligibleExamQuestions(state.questions, subject, new Set()).map((q) => q.id).join(","));
  }
  let renderer;
  const view = (props) => React.createElement(Probe, { enabled: true, revision: 0, subject: "math", ...props });
  await act(async () => { renderer = create(view({ enabled: false })); });
  t.after(async () => { await act(async () => renderer.unmount()); });
  return {
    requests, state: () => state,
    render: async (props) => act(async () => renderer.update(view(props))),
    shown: () => renderer.toJSON().children?.join("") ?? "",
  };
}

test("picker loads the same bank as the bank page and switches subjects without another request", async (t) => {
  const page = await mount(t);
  assert.equal(page.requests.length, 0);
  await page.render({});
  assert.deepEqual(page.requests[0].args, []);
  await act(async () => page.requests[0].resolve([
    { id: "math-question", subjectId: "math", disabled: false },
    { id: "history-question", subjectId: "history", disabled: false },
    { id: "disabled-math", subjectId: "math", disabled: true },
  ]));
  assert.equal(page.shown(), "math-question");
  await page.render({ subject: "history" });
  assert.equal(page.shown(), "history-question");
  assert.equal(page.requests.length, 1);
});

test("an older request cannot replace the bank after the picker is reopened", async (t) => {
  const page = await mount(t);
  await page.render({});
  await page.render({ revision: 1 });
  await act(async () => page.requests[1].resolve([{ id: "new", subjectId: "math" }]));
  await act(async () => page.requests[0].resolve([{ id: "old", subjectId: "history" }]));
  assert.equal(page.shown(), "new");
  assert.equal(page.state().loading, false);
});

test("a stale failure cannot clear a newer successful bank load", async (t) => {
  const page = await mount(t);
  await page.render({});
  await page.render({ revision: 1 });
  await act(async () => page.requests[1].resolve([{ id: "math", subjectId: "math" }]));
  await act(async () => page.requests[0].reject(new Error("Old request failed")));
  assert.equal(page.shown(), "math");
  assert.equal(page.state().error, "");
});

test("load failures remain distinct from an empty bank and retry reloads fresh questions", async (t) => {
  const page = await mount(t);
  await page.render({});
  await act(async () => page.requests[0].reject(new Error("Mất kết nối")));
  assert.equal(page.state().error, "Mất kết nối");
  assert.equal(page.state().loading, false);
  await page.render({ revision: 1 });
  assert.equal(page.state().loading, true);
  await act(async () => page.requests[1].resolve([{ id: "created-in-bank", subjectId: "math" }]));
  assert.equal(page.shown(), "created-in-bank");
  assert.equal(page.state().error, "");
});
