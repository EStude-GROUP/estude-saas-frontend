require('./helpers/register-ui.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react'), { create, act } = require('react-test-renderer');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
global.IS_REACT_ACT_ENVIRONMENT = true;
const flush = () => new Promise(setImmediate);
async function setup(t, {blocked=false, fail=false, gradebookPolicy}={}) {
  const subject={gradebookPolicy,id:'fixture-subject',code:'FIX',name:'Fixture Math',vietnameseName:'Toán mẫu',description:'',isActive:true,canDeactivate:!blocked,deactivationBlockedReason:blocked?'Học kỳ chưa hoàn tất':''};
  const writes=[];
  class ApiError extends Error { constructor(message) {super(message);this.details=[];} }
  const filename=path.resolve('components/admin/subject-management-panel.tsx'), loaded=new Module(filename,module);
  loaded.filename=filename;loaded.paths=Module._nodeModulePaths(path.dirname(filename));const original=loaded.require.bind(loaded);
  const mocks={
    '@/lib/auth-api':{ApiError},
    '@/lib/assessment-api':{academicDataService:{getSubjects:async()=>[{...subject}],createSubject:async(input)=>{writes.push({input});return {...subject,...input};},updateSubject:async(id,input)=>{writes.push({id,input});if(fail)throw new ApiError('Học kỳ chưa hoàn tất');Object.assign(subject,input);return {...subject};}}},
    '@/components/ui/action-notification':{useActionNotification:()=>({notify(){}})},
    '@/components/ui/button':{Button:({permission,children,...props})=>React.createElement('button',props,children)},
    '@/components/ui/toggle-switch':{ToggleSwitch:({checked,onCheckedChange,permission,loading,...props})=>React.createElement('button',{...props,role:'switch','aria-checked':checked,onClick:()=>onCheckedChange(!checked)})},
    '@/components/ui/modal':{Modal:({open,children})=>open?React.createElement('section',null,children):null},
    '@/components/ui/confirmation-dialog':{ConfirmationDialog:({open,children,onConfirm,confirmLabel})=>open?React.createElement('section',{'aria-label':'Xác nhận trạng thái'},children,React.createElement('button',{onClick:onConfirm},confirmLabel)):null},
    '@/components/ui/responsive-filter-toolbar':{defineToolbarFilter:v=>v,ResponsiveFilterToolbar:({actions})=>React.createElement(React.Fragment,null,actions)},
    '@/components/ui/table-scroll-area':{TableScrollArea:({children})=>React.createElement('div',null,children)},
    '@/components/ui/data-table-footer':{DataTableFooter:()=>null},
  };
  loaded.require=id=>Object.hasOwn(mocks,id)?mocks[id]:original(id);
  loaded._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,filename);
  let view;await act(async()=>{view=create(React.createElement(loaded.exports.SubjectManagementPanel));await flush();});
  t.after(async()=>act(async()=>view.unmount()));
  const toggle=()=>view.root.findByProps({role:'switch'});
  const confirm=async()=>act(async()=>{view.root.findAllByType('button').find(b=>b.children.includes(subject.isActive?'Tắt hoạt động':'Bật hoạt động')).props.onClick();await flush();});
  return {view,writes,toggle,confirm,subject};
}
test('catalogue has no deletion action; pending terms disable the status switch and explain why',async t=>{
  const f=await setup(t,{blocked:true});
  assert.equal(f.toggle().props.disabled,true);
  assert.equal(f.toggle().props.title,'Học kỳ chưa hoàn tất');
  assert.equal(f.view.root.findAllByType('button').some(b=>String(b.props['aria-label']).startsWith('Xóa')),false);
  assert.equal(f.writes.length,0);
});
test('status change requires confirmation, preserves the row with an inactive label, and can be reversed',async t=>{
  const f=await setup(t);
  await act(async()=>f.toggle().props.onClick());assert.equal(f.writes.length,0);
  await f.confirm();assert.deepEqual(f.writes,[{id:'fixture-subject',input:{isActive:false}}]);
  assert.equal(f.toggle().props['aria-checked'],false);
  assert.match(JSON.stringify(f.view.toJSON()),/Không hoạt động/);
  await act(async()=>f.toggle().props.onClick());await f.confirm();
  assert.deepEqual(f.writes[1].input,{isActive:true});assert.equal(f.toggle().props['aria-checked'],true);
});
test('a stale allowed switch cannot hide a server refusal; the confirmation stays open with its reason',async t=>{
  const f=await setup(t,{fail:true});await act(async()=>f.toggle().props.onClick());await f.confirm();
  assert.equal(f.toggle().props['aria-checked'],true);
  assert.equal(f.view.root.findByProps({role:'alert'}).children.join(''),'Học kỳ chưa hoàn tất');
  assert.ok(f.view.root.findByProps({'aria-label':'Xác nhận trạng thái'}));
});

const policy={assessmentMode:'NUMERIC',specialized:false,regularColumns:2,regularWeight:1,midtermWeight:2,finalWeight:3};
async function submitSubject(f) { await act(async()=>{await f.view.root.findByProps({id:'subject-form'}).props.onSubmit({preventDefault(){}});await flush();}); }
test('subject creation has ready-to-use grade defaults and saves them with the subject',async t=>{
 const f=await setup(t);
 await act(async()=>f.view.root.findAllByType('button').find(b=>b.children.includes('Thêm môn học')).props.onClick());
 const fields=f.view.root.findByType(require('../components/admin/gradebook-policy-fields.tsx').GradebookPolicyFields);
 assert.equal(fields.props.subjectDefaults,true);
 assert.equal(fields.props.policy.regularColumns,2);
 await submitSubject(f);
 assert.deepEqual(f.writes[0].input.gradebookPolicy,policy);
});
test('subject editing loads its saved grading template and rejects invalid values before saving',async t=>{
 const saved={...policy,regularColumns:4,regularWeight:2};
 const f=await setup(t,{gradebookPolicy:saved});
 await act(async()=>f.view.root.findAllByType('button').find(b=>b.props['aria-label']==='Sửa Toán mẫu').props.onClick());
 const fields=()=>f.view.root.findByType(require('../components/admin/gradebook-policy-fields.tsx').GradebookPolicyFields);
 assert.equal(fields().props.policy.regularColumns,4);
 await act(async()=>fields().props.onChange({...fields().props.policy,regularColumns:0}));
 await submitSubject(f);assert.equal(f.writes.length,0);
 await act(async()=>fields().props.onChange({...fields().props.policy,regularColumns:5}));
 await submitSubject(f);
 assert.deepEqual(f.writes[0].input.gradebookPolicy,{...saved,regularColumns:5});
});
