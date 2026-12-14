require("./helpers/register-ui.cjs");
const {test} = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const Module = require("node:module");
const ts = require("typescript");
const React = require("react");
const {create, act} = require("react-test-renderer");
global.IS_REACT_ACT_ENVIRONMENT = true;
const flush = async () => { await new Promise(setImmediate); await new Promise(setImmediate); };
const textOf = (node) => typeof node === "string" || typeof node === "number" ? String(node) : Array.isArray(node) ? node.map(textOf).join("") : node?.props ? textOf(node.props.children) : "";
const deferred = () => { let resolve; const promise = new Promise(done => {resolve = done;}); return {promise,resolve}; };
const rows = [
  {teacherId:"a",fullName:"Nguyễn An",accountName:"gv001",primaryCourses:3,coCourses:0,assignments:3,reviewCourses:0,classes:3,subjects:1},
  {teacherId:"b",fullName:"Trần Bình",accountName:"gv002",primaryCourses:0,coCourses:0,assignments:0,reviewCourses:0,classes:0,subjects:0},
  {teacherId:"c",fullName:"Vũ Chi",accountName:"gv003",primaryCourses:1,coCourses:2,assignments:3,reviewCourses:2,classes:3,subjects:2},
];
async function setup(t, overrides={}) {
  const calls=[];
  const filename=path.resolve("components/admin/teacher-load-panel.tsx");
  const loaded=new Module(filename,module);loaded.filename=filename;loaded.paths=Module._nodeModulePaths(path.dirname(filename));const original=loaded.require.bind(loaded);
  loaded.require=id=>{
    if(id==="@/lib/assessment-api") return {academicDataService:{getAcademicYears:async()=>[{id:"year",name:"2026–2027"}],getTerms:async()=>overrides.terms??[{id:"t1",name:"Học kỳ 1",academicYearId:"year",status:"ACTIVE"},{id:"t2",name:"Học kỳ 2",academicYearId:"year",status:"UPCOMING"}]}};
    if(id==="@/lib/auth-api") return {ApiError:class ApiError extends Error{},authenticatedRequest:async url=>{calls.push(url);return overrides.load?overrides.load(url):structuredClone(overrides.rows??rows);}};
    if(id==="@/lib/course-offering-api") return {courseOfferingApi:{listAll:async filter=>{calls.push(filter);return overrides.courses??[];}}};
    if(id==="@/components/ui/portal-link") return function TestLink({children,...props}) { return React.createElement("a",props,children); };
    if(id==="@/components/ui/button") return {Button:({children,...props})=>React.createElement("button",props,children)};
    if(id==="@/components/ui/modal") return {Modal:({title,children,footer})=>React.createElement("section",{"role":"dialog"},title,children,footer)};
    if(id==="@/components/ui/data-table-footer") return {DataTableFooter:props=>React.createElement("footer",props)};
    if(id==="@/components/ui/form-control") return {
      Input:({icon,containerClassName,...props})=>{void icon;void containerClassName;return React.createElement("input",props);},
      CustomSelect:({options,value,ariaLabel,onValueChange,...props})=>React.createElement("select",{...props,value,"aria-label":ariaLabel,onChange:event=>onValueChange(event.target.value)},options.map(item=>React.createElement("option",{key:item.value,value:item.value},item.label))),
    };
    return original(id);
  };
  loaded._compile(ts.transpileModule(fs.readFileSync(filename,"utf8"),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);
  let renderer;await act(async()=>{renderer=create(React.createElement(loaded.exports.TeacherLoadPanel));await flush();});
  t.after(async()=>act(async()=>renderer.unmount()));
  const text=()=>JSON.stringify(renderer.toJSON());
  const click=async label=>act(async()=>{const button=renderer.root.findAllByType("button").find(item=>textOf(item.props.children).includes(label)||item.props["aria-label"]===label);assert.ok(button,label);button.props.onClick();await flush();});
  const change=async (label,value)=>act(async()=>{renderer.root.findByProps({"aria-label":label}).props.onChange({target:{value}});await flush();});
  const names=()=>renderer.root.findAllByType("tbody")[0]?.findAllByType("tr").map(row=>textOf(row.props.children))??[];
  return {renderer,text,click,change,names,calls};
}

test("summaries and assignment counts follow the selected term, with no co-teaching columns", async t=>{
  const ui=await setup(t);
  assert.match(ui.text(),/Một phân công = một môn học tại một lớp/);
  assert.match(ui.text(),/Cần rà soát/);
  assert.doesNotMatch(ui.text(),/Môn dạy chính|Môn đồng giảng/);
  assert.equal(ui.names().length,3);
  await ui.click("Chưa phân công");assert.equal(ui.names().length,1);assert.match(ui.names()[0],/Trần Bình/);
  await ui.click("Đã phân công");assert.equal(ui.names().length,2);
  await ui.click("Xem danh sách cần rà soát");assert.equal(ui.names().length,1);assert.match(ui.names()[0],/Vũ Chi/);
  await ui.click("Tổng giáo viên");await ui.change("Tìm giáo viên","gv002");assert.equal(ui.names().length,1);assert.match(ui.names()[0],/Trần Bình/);
});

test("sorts all matches before client pagination and resets the page when filtering", async t=>{
  const many=Array.from({length:25},(_,i)=>({...rows[0],teacherId:String(i),fullName:`Giáo viên ${String(i).padStart(2,"0")}`,assignments:i,primaryCourses:i}));
  const ui=await setup(t,{rows:many});
  assert.equal(ui.names().length,20);
  const footer=()=>ui.renderer.root.findByType("footer");
  await act(async()=>{footer().props.onPageChange(2);await flush();});assert.equal(ui.names().length,5);
  await ui.change("Sắp xếp giáo viên","most");assert.match(ui.names()[0],/Giáo viên 24/);assert.equal(footer().props.page,1);
  await ui.click("Chưa phân công");assert.equal(ui.names().length,1);assert.match(ui.names()[0],/Giáo viên 00/);
});

test("ignores a stale term response and clears old values while loading", async t=>{
  const old=deferred(),next=deferred();
  const ui=await setup(t,{load:url=>url.includes("t1")?old.promise:next.promise});
  assert.match(ui.text(),/Đang tải danh sách/);assert.equal(ui.names().some(name=>name.includes("Nguyễn An")),false);
  await ui.change("Chọn học kỳ","t2");
  await act(async()=>{next.resolve([rows[1]]);await flush();});
  await act(async()=>{old.resolve(rows);await flush();});
  assert.equal(ui.names().length,1);assert.match(ui.names()[0],/Trần Bình/);
});

test("a failed request shows an error rather than false zero totals and can retry the chosen term", async t=>{
  let fail=true;const ui=await setup(t,{load:()=>{if(fail)throw Error("private backend error");return rows;}});
  assert.match(ui.text(),/Không thể tải thống kê/);assert.doesNotMatch(ui.text(),/private backend error/);
  fail=false;await ui.click("Thử lại");assert.equal(ui.names().length,3);
});

test("details load actual class-subject assignments and preserve teacher and term in the management link", async t=>{
  const courses=[{id:"course",status:"OPEN",displayName:"Toán 10A1",schoolClass:{name:"10A1"},subject:{name:"Math",vietnameseName:"Toán"},term:{name:"HK1"},activeTeachers:[{teacherId:"a",role:"PRIMARY_TEACHER"}]},{id:"archived",status:"ARCHIVED",activeTeachers:[]}];
  const ui=await setup(t,{courses});await ui.click("Xem phân công của Nguyễn An");
  assert.deepEqual(ui.calls.at(-1),{teacherId:"a",termId:"t1"});
  const dialog=ui.renderer.root.findByProps({role:"dialog"});assert.match(textOf(dialog),/Toán.*10A1/);
  assert.ok(dialog.findAllByType("a").some(a=>a.props.href.includes("teacherId=a")&&a.props.href.includes("termId=t1")));
});

test("handles empty terms and older API data without inventing assignments",async t=>{
  const empty=await setup(t,{terms:[]});assert.match(empty.text(),/Chưa có học kỳ để xem phân công/);assert.equal(empty.calls.length,0);
  const older=await setup(t,{rows:[{...rows[2],assignments:undefined,reviewCourses:undefined}]});assert.match(older.text(),/Cần rà soát/);assert.equal(older.names().length,1);
});
