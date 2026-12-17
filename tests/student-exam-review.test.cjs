require("./helpers/register-ui.cjs");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs"), path = require("node:path"), Module = require("node:module"), ts = require("typescript");
const React = require("react");
const { act, create } = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;
const flush = () => new Promise(setImmediate);
const text = node => typeof node === "string" ? node : Array.isArray(node) ? node.map(text).join("") : text(node?.children ?? []);
const item = (id, percentage, canReview = true) => ({ id, examId:id, title:`Bài ${id}`, status:"SUBMITTED",percentage,canReview,
  reviewMessage:canReview ? "" : "Đáp án sẽ mở sau giờ kết thúc bài thi.",subjectId:"math",subjectName:"Toán học",className:"12A8",termName:"Học kỳ 1",academicYearName:"2026–2027",submittedAt:"2026-12-17T06:00:00Z" });

async function mount(t, items) {
  const routes=[],calls=[];
  const filename=path.resolve("components/student/student-review-page.tsx"), loaded=new Module(filename,module);
  loaded.filename=filename; loaded.paths=Module._nodeModulePaths(path.dirname(filename));
  const original=loaded.require.bind(loaded);
  loaded.require=id=>{
    if(id==="@/lib/portal-navigation")return {useRouter:()=>({push:route=>routes.push(route)})};
    if(id==="@/components/student/student-shell")return {StudentShell:({children})=>children};
    if(id==="@/lib/assessment-api")return {studentOverviewService:{getExamReviews:async()=>{calls.push("reviews");return items;},getMyOverview:async()=>{throw Error("review must not depend on official grade publication");}}};
    return original(id);
  };
  loaded._compile(ts.transpileModule(fs.readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,filename);
  let ui; await act(async()=>{ui=create(React.createElement(loaded.exports.StudentExamReviewPanel,{embedded:true}));await flush();});
  t.after(async()=>act(async()=>ui.unmount()));
  return {ui,routes,calls,shown:()=>text(ui.toJSON())};
}

test("review tab includes a visible 4/10 attempt and opens its exact practice page",async t=>{
  const page=await mount(t,[item("forty",40),item("eighty",80)]);
  assert.deepEqual(page.calls,["reviews"]);
  assert.match(page.shown(),/Bài forty/);assert.match(page.shown(),/4\/10/);
  assert.match(page.shown(),/Học kỳ 1/);assert.match(page.shown(),/2026–2027/);
  const button=page.ui.root.findAllByType("button").find(node=>text(node.toJSON?.()??{children:node.children}).trim()==="Luyện tập");
  assert.ok(button);
  await act(async()=>button.props.onClick());
  assert.deepEqual(page.routes,["/student/attempts/forty/study?tab=practice"]);
});

test("unreleased AI reviews are hidden from the list, counts and lowest score",async t=>{
  const page=await mount(t,[item("locked-low",10,false),item("locked-optional",70,false),item("open",40)]);
  assert.doesNotMatch(page.shown(),/Bài locked|Đáp án sẽ mở|Xem kết quả/);
  assert.match(page.shown(),/Có 1 bài kiểm tra cần được ôn lại/);
  assert.match(page.shown(),/Lộ trình cần ôn1/);
  assert.match(page.shown(),/Bài tự chọn ôn thêm0/);
  assert.match(page.shown(),/Điểm thấp nhất4/);
  assert.match(page.shown(),/Bài open/);
});

test("only locked reviews show the empty state and no score",async t=>{
  const page=await mount(t,[item("locked",40,false)]);
  assert.doesNotMatch(page.shown(),/Bài locked|4\/10|Xem kết quả/);
  assert.match(page.shown(),/Bạn chưa có bài kiểm tra cần ôn thêm/);
  assert.match(page.shown(),/Điểm thấp nhất--/);
});

test("a locked attempt does not replace an open attempt of the same exam",async t=>{
  const open=item("open",40), locked={...item("locked",80,false),examId:open.examId};
  const page=await mount(t,[locked,open]);
  assert.match(page.shown(),/Bài open/);
  assert.doesNotMatch(page.shown(),/Bài locked/);
});
