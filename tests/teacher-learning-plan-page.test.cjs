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

const visibleText = (node) =>
  typeof node === "string" || typeof node === "number"
    ? String(node)
    : Array.isArray(node)
      ? node.map(visibleText).join("")
      : node?.children
        ? visibleText(node.children)
        : "";

const draftPlan = {
  id: "plan",
  cohortId: "cohort",
  examId: "exam",
  studentId: "student",
  teacherId: "teacher",
  studentName: "Học sinh kiểm thử",
  teacherName: "Giáo viên kiểm thử",
  classId: "class",
  subjectId: "subject",
  objectiveId: "objective",
  title: "Ôn tập Chủ đề chương I",
  summary: "Củng cố kiến thức nền tảng.",
  successCriteria: "Đọc tài liệu và đạt ít nhất 70% ở bài luyện.",
  targetAccuracyPercent: 70,
  dueAt: "2036-09-30T16:37:00.000Z",
  status: "DRAFT",
  version: 2,
  baselineEvidenceId: null,
  approvedAt: null,
  objective: { id: "objective", title: "Chủ đề chương I" },
  tasks: [
    {
      id: "material-task",
      planId: "plan",
      order: 1,
      kind: "MATERIAL",
      title: "Đọc tài liệu Chủ đề chương I",
      description: "Đọc tài liệu đã gắn.",
      materialId: "material",
      practiceSetId: null,
      actionUrl: null,
      dueAt: null,
      status: "DRAFT",
      version: 1,
      overdue: false,
      progress: null,
    },
    {
      id: "practice-task",
      planId: "plan",
      order: 2,
      kind: "PRACTICE",
      title: "Luyện tập Chủ đề chương I",
      description: "Làm bộ câu luyện riêng.",
      materialId: null,
      practiceSetId: null,
      actionUrl: null,
      dueAt: null,
      status: "DRAFT",
      version: 1,
      overdue: false,
      progress: null,
    },
  ],
  history: [],
};

const assignedPlan = {
  ...draftPlan,
  status: "IN_PROGRESS",
  tasks: draftPlan.tasks.map((task) => ({
    ...task,
    status: "ASSIGNED",
    practiceSetId: task.kind === "PRACTICE" ? "practice-set" : null,
  })),
};

const practicePreview = {
  planId: "plan",
  taskId: "practice-task",
  practiceSetId: "practice-set",
  totalQuestions: 1,
  questions: [
    {
      id: "question-1",
      type: "SINGLE_CHOICE",
      topicName: "Chủ đề chương I",
      sourceType: "COURSE_MATERIAL",
      content: "Thủ đô của Việt Nam là thành phố nào?",
      options: [
        { id: "a", label: "A", text: "Hà Nội" },
        { id: "b", label: "B", text: "Huế" },
      ],
      correctOptionIds: ["a"],
      explanation: "Hà Nội là thủ đô của Việt Nam.",
    },
  ],
};

async function renderPage(
  t,
  { plan = draftPlan, preview = practicePreview, save, publish, getTeacher } = {},
) {
  const publishCalls = [];
  const updateCalls = [];
  let current = structuredClone(plan);
  const previewCalls = [];
  const filename = path.resolve(
    "components/assessment/teacher-learning-plan-page.tsx",
  );
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const originalRequire = loaded.require.bind(loaded);
  loaded.require = (id) => {
    if (id === "@/components/assessment/learning-plan-draft-editor") {
      const filename = path.resolve("components/assessment/learning-plan-draft-editor.tsx");
      const child = new Module(filename, loaded);
      child.filename = filename;
      child.paths = loaded.paths;
      child.require = loaded.require;
      child._compile(ts.transpileModule(fs.readFileSync(filename, "utf8"), {
        compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX },
      }).outputText, filename);
      return child.exports;
    }
    if (id === "next/link")
      return { default: (props) => React.createElement("a", props) };
    if (id === "next/navigation") return { useParams: () => ({ id: "plan" }) };
    if (id === "lucide-react") {
      const Icon = (props) => React.createElement("icon", props);
      return {
        ArrowLeft: Icon,
        BookOpen: Icon,
        CalendarDays: Icon,
        CheckCircle2: Icon,
        ChevronDown: Icon,
        FileText: Icon,
        Send: Icon,
        Target: Icon,
      };
    }
    if (id === "@/components/assessment/assessment-shell")
      return {
        AssessmentShell: ({ children }) =>
          React.createElement("main", null, children),
        ErrorPanel: ({ message }) =>
          React.createElement("error-panel", null, message),
        LoadingPanel: () => React.createElement("loading-panel"),
      };
    if (id === "@/components/assessment/learning-improvement-panel")
      return {
        TeacherImprovementPanel: () => React.createElement("improvement-panel"),
      };
    if (id === "@/components/ui/button")
      return { Button: (props) => React.createElement("button", props) };
    if (id === "@/components/ui/action-notification")
      return { useActionNotification: () => ({ notify: () => {} }) };
    if (id === "@/lib/assessment-api")
      return {
        learningPlanService: {
          getTeacher: async () => getTeacher ? getTeacher(current) : current,
          updatePlan: async (planId, input) => {
            updateCalls.push({ planId, input });
            if (save) await save(input);
            current = { ...current, ...input, version: current.version + 1,
              tasks: current.tasks.map(task => ({ ...task, ...input.tasks.find(edit => edit.id === task.id), version: task.version + 1 })) };
            return current;
          },
          getTeacherPracticePreview: async (planId) => {
            previewCalls.push(planId);
            return preview;
          },
          publish: async (planId, version) => {
            publishCalls.push({ planId, version });
            if (publish) return publish(current);
            current = {
              ...current,
              status: "ASSIGNED",
              approvedAt: "2036-01-01T00:00:00Z",
              version: version + 1,
              tasks: current.tasks.map((task) => ({
                ...task,
                status: "ASSIGNED",
              })),
            };
            return current;
          },
        },
      };
    return originalRequire(id);
  };
  loaded._compile(
    ts.transpileModule(fs.readFileSync(filename, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        jsx: ts.JsxEmit.ReactJSX,
      },
    }).outputText,
    filename,
  );

  let renderer;
  await act(async () => {
    renderer = create(
      React.createElement(loaded.exports.TeacherLearningPlanPage),
    );
    await Promise.resolve();
  });
  t.after(async () => {
    await act(async () => renderer.unmount());
  });
  return { renderer, publishCalls, previewCalls, updateCalls };
}

test("teacher sees draft tasks and can approve the plan", async (t) => {
  const { renderer, publishCalls } = await renderPage(t);
  const initialText = visibleText(renderer.toJSON());

  assert.match(initialText, /Nội dung cần hoàn thành/);
  assert.match(initialText, /Đọc tài liệu Chủ đề chương I/);
  assert.match(initialText, /Luyện tập Chủ đề chương I/);
  assert.match(initialText, /Học sinh chưa nhìn thấy lộ trình này/);
  assert.equal(renderer.root.findAllByType("improvement-panel").length, 0);

  const approve = renderer.root
    .findAllByType("button")
    .find((button) => visibleText(button).includes("Công bố kế hoạch"));
  assert.ok(approve);

  await act(async () => {
    approve.props.onClick();
    await Promise.resolve();
  });

  assert.deepEqual(publishCalls, [{ planId: "plan", version: 2 }]);
  assert.match(visibleText(renderer.toJSON()), /Đã công bố kế hoạch học tập cá nhân/);
  assert.match(visibleText(renderer.toJSON()), /Học sinh đang thực hiện/);
});

test("teacher can review practice questions, correct answers, and explanations", async (t) => {
  const { renderer, previewCalls } = await renderPage(t, {
    plan: assignedPlan,
  });

  await act(async () => {
    await Promise.resolve();
    await Promise.resolve();
  });

  const text = visibleText(renderer.toJSON());
  assert.deepEqual(previewCalls, ["plan"]);
  assert.match(text, /Xem trước bộ câu luyện · 1 câu/);
  assert.match(text, /Thủ đô của Việt Nam là thành phố nào/);
  assert.match(text, /Hà Nội/);
  assert.match(text, /Hà Nội là thủ đô của Việt Nam/);
});

const button = (renderer, text) => renderer.root.findAllByType("button").find(node => visibleText(node).includes(text));
const change = async (renderer, label, value) => {
  await act(async () => renderer.root.findByProps({ label }).props.onChange({ target: { value } }));
};
const saveDraft = async (renderer) => {
  await act(async () => {
    renderer.root.findByType("form").props.onSubmit({ preventDefault() {} });
    await new Promise(setImmediate);
  });
};

test("UC03 saves plan and tasks before allowing a separate publish with the saved version", async (t) => {
  const { renderer, updateCalls, publishCalls } = await renderPage(t);
  assert.match(visibleText(renderer.toJSON()), /Học sinh kiểm thử/);
  await change(renderer, "Tên kế hoạch", "Kế hoạch đã điều chỉnh");
  await change(renderer, "Tên nhiệm vụ 1", "Đọc lại phần mục tiêu");
  assert.equal(button(renderer, "Công bố kế hoạch").props.disabled, true);
  assert.equal(publishCalls.length, 0);
  await saveDraft(renderer);
  assert.equal(updateCalls.length, 1);
  assert.equal(updateCalls[0].input.expectedVersion, 2);
  assert.equal(updateCalls[0].input.tasks[0].title, "Đọc lại phần mục tiêu");
  assert.equal(updateCalls[0].input.tasks[0].expectedVersion, 1);
  assert.equal(publishCalls.length, 0);
  assert.match(visibleText(renderer.toJSON()), /Đã lưu các điều chỉnh vào bản nháp/);
  assert.equal(button(renderer, "Công bố kế hoạch").props.disabled, false);
  await act(async () => { await button(renderer, "Công bố kế hoạch").props.onClick(); });
  assert.deepEqual(publishCalls, [{ planId: "plan", version: 3 }]);
  assert.match(visibleText(renderer.toJSON()), /Đã công bố lúc/);
  assert.match(visibleText(renderer.toJSON()), /Giáo viên kiểm thử/);
  assert.equal(renderer.root.findAllByType("form").length, 0);
});

test("UC03 incomplete fields show corrections and never save or publish", async (t) => {
  const { renderer, updateCalls, publishCalls } = await renderPage(t);
  await change(renderer, "Tên kế hoạch", " ");
  await change(renderer, "Tiêu chí hoàn thành", " ");
  await change(renderer, "Tên nhiệm vụ 1", " ");
  await saveDraft(renderer);
  assert.match(visibleText(renderer.toJSON()), /Bổ sung tên kế hoạch/);
  assert.match(visibleText(renderer.toJSON()), /Bổ sung tiêu chí hoàn thành/);
  assert.match(visibleText(renderer.toJSON()), /Bổ sung tên nhiệm vụ 1/);
  assert.equal(updateCalls.length, 0);
  assert.equal(publishCalls.length, 0);
  assert.equal(button(renderer, "Công bố kế hoạch").props.disabled, true);
});

test("UC03 failed save preserves input and allows retry without publishing", async (t) => {
  let tries = 0;
  const { renderer, updateCalls, publishCalls } = await renderPage(t, {
    save: async () => { if (++tries === 1) throw new Error("Chưa lưu được các điều chỉnh"); },
  });
  await change(renderer, "Tên kế hoạch", "Nội dung cần giữ lại");
  await saveDraft(renderer);
  assert.match(visibleText(renderer.toJSON()), /Chưa lưu được các điều chỉnh/);
  assert.equal(renderer.root.findByProps({ label: "Tên kế hoạch" }).props.value, "Nội dung cần giữ lại");
  assert.equal(button(renderer, "Công bố kế hoạch").props.disabled, true);
  await saveDraft(renderer);
  assert.equal(updateCalls.length, 2);
  assert.equal(publishCalls.length, 0);
  assert.equal(button(renderer, "Công bố kế hoạch").props.disabled, false);
});

test("UC03 can leave and reopen a saved draft without publishing", async (t) => {
  const reopened = { ...draftPlan, title: "Bản nháp đã lưu trước đó", version: 5 };
  const { renderer, publishCalls } = await renderPage(t, { plan: reopened });
  assert.equal(renderer.root.findByProps({ label: "Tên kế hoạch" }).props.value, reopened.title);
  assert.match(visibleText(renderer.toJSON()), /Bản nháp đã lưu. Bạn có thể quay lại danh sách/);
  assert.equal(publishCalls.length, 0);
});

test("UC03 reconciles a lost publish response with the server publication", async (t) => {
  let published = false;
  const { renderer, publishCalls } = await renderPage(t, {
    publish: async () => { published = true; throw new Error("Mất kết nối"); },
    getTeacher: async (plan) => published ? { ...plan, status: "ASSIGNED", approvedAt: "2036-01-01T00:00:00Z", version: 3 } : plan,
  });
  await act(async () => { await button(renderer, "Công bố kế hoạch").props.onClick(); });
  assert.equal(publishCalls.length, 1);
  assert.match(visibleText(renderer.toJSON()), /Kế hoạch đã được công bố/);
  assert.equal(button(renderer, "Công bố kế hoạch"), undefined);
});

test("UC03 publication rejection keeps the saved draft and can be retried", async (t) => {
  let tries = 0;
  const { renderer, publishCalls } = await renderPage(t, {
    publish: async (plan) => {
      if (++tries === 1) throw new Error("Không còn quyền công bố");
      return { ...plan, status: "ASSIGNED", approvedAt: "2036-01-01T00:00:00Z", version: 3 };
    },
  });
  await act(async () => { await button(renderer, "Công bố kế hoạch").props.onClick(); });
  assert.match(visibleText(renderer.toJSON()), /Không còn quyền công bố/);
  assert.equal(button(renderer, "Công bố kế hoạch").props.disabled, false);
  assert.equal(renderer.root.findByProps({ label: "Tên kế hoạch" }).props.value, draftPlan.title);
  await act(async () => { await button(renderer, "Công bố kế hoạch").props.onClick(); });
  assert.equal(publishCalls.length, 2);
  assert.match(visibleText(renderer.toJSON()), /Đã công bố kế hoạch học tập cá nhân/);
});
