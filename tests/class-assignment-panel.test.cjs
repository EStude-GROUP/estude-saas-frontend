require('./helpers/register-ui.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const React=require('react'),{create,act}=require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT=true;
const flush=async()=>{for(let i=0;i<6;i++) await new Promise(setImmediate);};
function load(file,mocks){
 const filename=path.resolve(file),mod=new Module(filename,module);
 mod.filename=filename;mod.paths=Module._nodeModulePaths(path.dirname(filename));
 const original=mod.require.bind(mod);mod.require=id=>Object.hasOwn(mocks,id)?mocks[id]:original(id);
 mod._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);
 return mod.exports;
}
function text(node){return typeof node==='string'?node:node&&typeof node==='object'?(Array.isArray(node)?node.map(text).join(''):(node.children??[]).map(text).join('')):'';}
const student=(id,name)=>({id,fullName:name,accountName:'acc-'+id,role:'STUDENT'});

async function setup(t,{bulk,transfer}={}){
 const calls={bulk:[],removed:[],transfers:[],notices:[]};
 const roster={teachers:[],students:[student('r1','Đang học')]};
 const available=[student('a','An'),student('b','Bình'),student('c','Chi'),student('d','Dũng')];
 let confirm=null;
 const simple=tag=>function Fixture({children}){return React.createElement(tag,null,children);};
 const mocks={
  'lucide-react':new Proxy({},{get:()=>()=>null}),
  '@/components/ui/button':{Button:({children,permission,variant,size,...p})=>{void permission;void variant;void size;return React.createElement('button',p,children);}},
  '@/components/ui/modal':{Modal:({open,title,children,footer})=>open?React.createElement('section',{'aria-label':title},children,footer):null},
  '@/components/ui/confirmation-dialog':{ConfirmationDialog:({open,children,onConfirm})=>{confirm=open?onConfirm:null;return open?React.createElement('dialog',null,children):null;}},
  '@/components/ui/pagination':{Pagination:()=>null},
  '@/components/ui/table-scroll-area':{TableScrollArea:simple('div')},
  '@/components/ui/data-table':Object.fromEntries(['Table','TableBody','TableHead','TableHeader','TableLoadingBarRow'].map(k=>[k,simple('div')]).concat([['TableCell',simple('span')],['TableEmptyRow',({message})=>React.createElement('p',null,message)]])),
  '@/components/ui/form-control':{
   CustomSelect:({label,options,value,onValueChange})=>React.createElement('select',{'aria-label':label,value,options,onChange:e=>onValueChange(e.target.value)}),
   Input:({icon,containerClassName,...p})=>{void icon;void containerClassName;return React.createElement('input',p);},
   Checkbox:({className,...p})=>{void className;return React.createElement('input',{type:'checkbox',...p});},
   Textarea:({label,...p})=>React.createElement('textarea',{'aria-label':label,...p}),
  },
  '@/components/ui/action-notification':{useActionNotification:()=>({notify:message=>calls.notices.push(message)})},
  '@/lib/auth-api':{ApiError:class ApiError extends Error{constructor(m){super(m);this.details=[];}},authenticatedRequest:async()=>({items:[]})},
  '@/lib/assessment-api':{academicDataService:{
   getClassRoster:async()=>structuredClone(roster),
   getAvailableStudents:async()=>({items:structuredClone(available),total:available.length,offset:0}),
   assignClassStudents:async(classId,ids)=>{calls.bulk.push(ids);if(bulk)return bulk(ids);ids.forEach(id=>roster.students.push(available.find(s=>s.id===id)));return{addedCount:ids.length,alreadyInClassCount:0};},
   getClasses:async()=>[{id:'class',academicYearId:'y',name:'10A1',isActive:true},{id:'next',academicYearId:'y',name:'10A2',isActive:true},{id:'old',academicYearId:'last',name:'9A1',isActive:true},{id:'off',academicYearId:'y',name:'10A9',isActive:false}],
   transferClassStudent:async(classId,id,body)=>{
    calls.transfers.push([classId,id,body]);
    if(transfer)return transfer(body);
    if(!body.dryRun)roster.students=roster.students.filter(s=>s.id!==id);
    return{dryRun:Boolean(body.dryRun),carried:[{subjectName:'Toán',termName:'HK1',marks:4}],skipped:[{subjectName:'Tin',termName:'HK1',marks:2,reason:'Lớp mới không có môn này trong học kỳ'}]};
   },
   removeClassStudent:async(classId,id)=>{calls.removed.push(id);roster.students=roster.students.filter(s=>s.id!==id);},
  }},
 };
 const {ClassStudentAssignmentContent}=load('components/admin/class-assignment-panel.tsx',mocks);
 let ui;await act(async()=>{ui=create(React.createElement(ClassStudentAssignmentContent,{classId:'class'}));await flush();});
 t.after(async()=>{await act(async()=>ui.unmount());});
 const button=label=>ui.root.findAll(n=>n.type==='button'&&(n.props['aria-label']===label||text({children:n.children}).trim().startsWith(label)))[0];
 const click=async node=>act(async()=>{node.props.onClick();await flush();});
 return{ui,calls,button,click,confirm:()=>confirm,ApiError:mocks['@/lib/auth-api'].ApiError};
}
const pickerNames=ui=>{const picker=ui.root.findByProps({'aria-label':'Thêm học sinh vào lớp'});return picker.findAll(n=>n.type==='input'&&String(n.props['aria-label']||'').startsWith('Chọn ')&&n.props['aria-label']!=='Chọn tất cả học sinh trên trang này').map(n=>n.props['aria-label'].slice(5));};

test('available students keep the server order on every load',async t=>{
 const {ui,button,click}=await setup(t);
 for(let i=0;i<3;i++){
  await click(button('Thêm học sinh'));
  assert.deepEqual(pickerNames(ui),['An','Bình','Chi','Dũng']);
 }
});

test('selected students are added with one bulk request and the picker closes',async t=>{
 const {ui,calls,button,click}=await setup(t);
 await click(button('Thêm học sinh'));
 await act(async()=>{ui.root.findByProps({'aria-label':'Chọn tất cả học sinh trên trang này'}).props.onChange();await flush();});
 await click(ui.root.findByProps({'aria-label':'Thêm học sinh vào lớp'}).findAll(n=>n.type==='button'&&text({children:n.children}).includes('học sinh')).at(-1));
 assert.deepEqual(calls.bulk,[['a','b','c','d']]);
 assert.equal(ui.root.findAllByProps({'aria-label':'Thêm học sinh vào lớp'}).length,0);
 assert.match(calls.notices[0],/Đã thêm 4 học sinh/);
});

test('a blocked batch keeps the picker open with the server message and adds nobody',async t=>{
 let ApiErrorRef;
 const ctx=await setup(t,{bulk:()=>{throw new ApiErrorRef('Chưa thêm học sinh nào. Không thể thêm: Chi (acc-c) đã thuộc lớp 10A2');}});
 ApiErrorRef=ctx.ApiError;
 const {ui,calls,button,click}=ctx;
 await click(button('Thêm học sinh'));
 await act(async()=>{ui.root.findByProps({'aria-label':'Chọn Chi'}).props.onChange();await flush();});
 await click(ui.root.findByProps({'aria-label':'Thêm học sinh vào lớp'}).findAll(n=>n.type==='button'&&text({children:n.children}).includes('học sinh')).at(-1));
 assert.equal(calls.bulk.length,1);
 const alert=ui.root.findByProps({'aria-label':'Thêm học sinh vào lớp'}).findByProps({role:'alert'});
 assert.match(text({children:alert.children}),/đã thuộc lớp 10A2/);
 assert.equal(calls.notices.length,0);
});

test('removing a student asks for confirmation first',async t=>{
 const {ui,calls,button,click,confirm}=await setup(t);
 await click(button('Xóa Đang học khỏi lớp'));
 assert.deepEqual(calls.removed,[],'nothing is removed before confirming');
 assert.match(text(ui.toJSON()),/rời danh sách học sinh của các môn/);
 await act(async()=>{confirm()();await flush();});
 assert.deepEqual(calls.removed,['r1']);
 assert.match(text(ui.toJSON()),/Lớp chưa có học sinh/);
});

const dialogButton=(ui,label)=>ui.root.findByProps({'aria-label':'Chuyển lớp'}).findAll(n=>n.type==='button'&&text({children:n.children}).trim()===label)[0];

test('transfer previews the marks first, then moves and lists what must be entered by hand',async t=>{
 const {ui,calls,button,click}=await setup(t);
 await click(button('Chuyển lớp cho Đang học'));
 const target=()=>ui.root.findByProps({'aria-label':'Lớp chuyển đến'});
 assert.deepEqual(target().props.options.map(o=>o.value),['next'],'other years, inactive and current classes are excluded');
 assert.equal(dialogButton(ui,'Chuyển lớp').props.disabled,true);
 await act(async()=>{target().props.onChange({target:{value:'next'}});await flush();});
 assert.deepEqual(calls.transfers,[['class','r1',{targetClassId:'next',reason:'',dryRun:true}]]);
 assert.match(text(ui.toJSON()),/Toán · HK1: 4 đầu điểm/);
 assert.match(text(ui.toJSON()),/Lớp mới không có môn này/);
 await act(async()=>{ui.root.findByProps({'aria-label':'Lý do (không bắt buộc)'}).props.onChange({target:{value:' Đổi tổ hợp '}});await flush();});
 await click(dialogButton(ui,'Chuyển lớp'));
 assert.deepEqual(calls.transfers[1],['class','r1',{targetClassId:'next',reason:'Đổi tổ hợp'}]);
 assert.match(calls.notices[0],/sang 10A2/);
 assert.match(text(ui.toJSON()),/Cần nhập tay/);
 await click(dialogButton(ui,'Đóng'));
 assert.equal(ui.root.findAllByProps({'aria-label':'Chuyển lớp'}).length,0);
});

test('unpublished marks block the transfer with the server explanation',async t=>{
 let ApiErrorRef;
 const ctx=await setup(t,{transfer:()=>{throw new ApiErrorRef('Chưa chuyển lớp. Còn điểm hoặc nhận xét chưa công bố: Toán (HK1)');}});
 ApiErrorRef=ctx.ApiError;
 const {ui,calls,button,click}=ctx;
 await click(button('Chuyển lớp cho Đang học'));
 await act(async()=>{ui.root.findByProps({'aria-label':'Lớp chuyển đến'}).props.onChange({target:{value:'next'}});await flush();});
 assert.match(text(ui.toJSON()),/chưa công bố: Toán/);
 assert.equal(dialogButton(ui,'Chuyển lớp').props.disabled,true);
 assert.equal(calls.transfers.length,1);
});
