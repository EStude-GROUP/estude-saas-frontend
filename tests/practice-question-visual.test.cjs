require("./helpers/register-ui.cjs");
const {test}=require("node:test"), assert=require("node:assert/strict");
const fs=require("node:fs"),path=require("node:path"),Module=require("node:module"),ts=require("typescript");
const React=require("react"),{act,create}=require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT=true;

async function mount(t,question){
  const draws=[],reads=[];
  const previous=global.document;
  global.document={...previous,createElement:()=>({getContext:()=>({fillRect(){}}),toDataURL:()=>"data:image/png;base64,graph"})};
  const filename=path.resolve("components/assessment/practice-question-visual.tsx"), loaded=new Module(filename,module);
  loaded.filename=filename;loaded.paths=Module._nodeModulePaths(path.dirname(filename));const original=loaded.require.bind(loaded);
  loaded.require=id=>{
    if(id==="@/components/assessment/question-image-viewer")return {QuestionImageViewer:props=>React.createElement("viewer",props)};
    if(id==="@/lib/question-image")return {drawQuestionFigure:(_ctx,graph)=>draws.push(graph)};
    if(id==="@/lib/assessment-api")return {examAttemptService:{getStudyPracticeAttempt:async(...args)=>{reads.push(args);return {questions:[{id:"other",imageUrl:"wrong"},{id:"q",imageUrl:"fresh"}]};}}};
    return original(id);
  };
  loaded._compile(ts.transpileModule(fs.readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,filename);
  let ui;await act(async()=>{ui=create(React.createElement(loaded.exports.PracticeQuestionVisual,{question,practiceSetId:"set",attemptId:"attempt"}));});
  t.after(async()=>{await act(async()=>ui.unmount());global.document=previous;});
  return {ui,draws,reads};
}

test("old text-only practice sets get a graph from their actual formula without another AI call",async t=>{
  const page=await mount(t,{id:"q",content:"Cho f(x)=(3x-2)/(x+1). Tìm giao điểm hai tiệm cận."});
  assert.equal(page.draws[0].functions[0].expr,"(3x-2)/(x+1)");
  assert.equal(page.ui.root.findByType("viewer").props.src,"data:image/png;base64,graph");
  assert.deepEqual(page.reads,[]);
});
test("an original image takes priority; signed URL renewal reads only the same practice attempt",async t=>{
  const q={id:"q",content:"Cho f(x)=x².",imageEnabled:true,imageLayout:"FIGURE",imageUrl:"expired",selectedOptionIds:["b"]};
  const page=await mount(t,q);
  assert.equal(page.draws.length,0);
  const viewer=page.ui.root.findByType("viewer");
  assert.equal(viewer.props.src,"expired");
  assert.equal(await viewer.props.onRefresh(),"fresh");
  assert.deepEqual(page.reads,[["set","attempt"]]);
  assert.deepEqual(q.selectedOptionIds,["b"]);
});
