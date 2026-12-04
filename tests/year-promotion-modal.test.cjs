require('./helpers/register-ui.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const React=require('react'),{create,act}=require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT=true;
const flush=async()=>{for(let i=0;i<8;i++) await new Promise(setImmediate);};
function load(file,mocks){
 const filename=path.resolve(file),mod=new Module(filename,module);
 mod.filename=filename;mod.paths=Module._nodeModulePaths(path.dirname(filename));
 const original=mod.require.bind(mod);mod.require=id=>Object.hasOwn(mocks,id)?mocks[id]:original(id);
 mod._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);
 return mod.exports;
}
function text(node){return typeof node==='string'?node:node&&typeof node==='object'?(Array.isArray(node)?node.map(text).join(''):(node.children??[]).map(text).join('')):'';}
const plan={sourceYearId:'y',name:'2027–2028',startsAt:'2027-08-01',endsAt:'2028-05-31',terms:[{startsAt:'2027-08-01',endsAt:'2027-12-31'},{startsAt:'2028-01-01',endsAt:'2028-05-31'}]};
const result={plan,yearExists:false,createdClasses:1,movedStudents:30,graduatedStudents:25,skippedStudents:4,classes:[
 {fromName:'10A1',toName:'11A1',action:'PROMOTE',students:30,moved:30,alreadyPlaced:0,inactive:0},
 {fromName:'Tự do',action:'SKIP',reason:'Lớp chưa được gán khối',students:4,moved:0,alreadyPlaced:0,inactive:0}]};

async function setup(t,history=[]){
 const calls=[];let confirm=null,items=history;
 const mocks={
  'lucide-react':new Proxy({},{get:()=>()=>null}),
  '@/components/ui/button':{Button:({children,permission,variant,size,...p})=>{void permission;void variant;void size;return React.createElement('button',p,children);}},
  '@/components/ui/modal':{Modal:({children,footer})=>React.createElement('section',null,children,footer)},
  '@/components/ui/confirmation-dialog':{ConfirmationDialog:({open,children,onConfirm})=>{if(open)confirm=onConfirm;return open?React.createElement('dialog',null,children):null;}},
  '@/components/ui/form-control':{Input:({label,...p})=>React.createElement('input',{'aria-label':label,...p})},
  '@/components/ui/date-range-picker':{DateInput:({label,...p})=>React.createElement('input',{'aria-label':label,...p})},
  '@/lib/auth-api':{ApiError:class extends Error{}},
  '@/lib/assessment-api':{academicDataService:{
   getYearPromotions:async()=>structuredClone(items),
   previewYearPromotion:async body=>{calls.push(['preview',body]);return structuredClone({...result,plan:{...plan,...body,name:body.name||plan.name,terms:body.terms||plan.terms}});},
   scheduleYearPromotion:async body=>{calls.push(['schedule',body]);items=[{id:'p',sourceYearId:'y',plan:body,runAt:body.runAt,status:'SCHEDULED',result:null,errorMessage:''}];},
   cancelYearPromotion:async id=>{calls.push(['cancel',id]);items=[{...items[0],status:'CANCELLED'}];},
  }},
 };
 const {YearPromotionModal}=load('components/admin/year-promotion-modal.tsx',mocks);
 let ui;await act(async()=>{ui=create(React.createElement(YearPromotionModal,{year:{id:'y',name:'2026–2027'},onClose:()=>{}}));await flush();});
 t.after(async()=>{await act(async()=>ui.unmount());});
 const button=label=>ui.root.findAllByType('button').find(n=>text({children:n.children})===label);
 const press=async label=>act(async()=>{button(label).props.onClick();await flush();});
 const type=async(label,value)=>act(async()=>{ui.root.findByProps({'aria-label':label}).props.onChange({target:{value}});await flush();});
 return {ui,calls,button,press,type,confirm:()=>act(async()=>{confirm();await flush();}),view:()=>text(ui.toJSON())};
}

test('previews the filled plan, schedules after confirmation and can cancel',async t=>{
 const s=await setup(t);
 assert.deepEqual(s.calls,[['preview',{sourceYearId:'y'}]]);
 assert.match(s.view(),/Lên lớp · 1 lớp10A111A130 học sinh/);
 assert.match(s.view(),/Lớp chưa được gán khối/);
 assert.equal(s.button('Hẹn giờ').props.disabled,true,'a run time is required');
 await s.type('Thời điểm chạy','2027-07-01T01:30');
 assert.equal(s.button('Hẹn giờ').props.disabled,false);
 await s.type('Tên năm học mới','2027-2028 mới');
 assert.equal(s.button('Hẹn giờ').props.disabled,true,'an edited plan needs a new preview');
 await s.press('Xem trước');
 await s.press('Hẹn giờ');
 assert.equal(s.calls.filter(c=>c[0]==='schedule').length,0,'nothing is scheduled before confirming');
 await s.confirm();
 const sent=s.calls.find(c=>c[0]==='schedule')[1];
 assert.equal(sent.name,'2027-2028 mới');
 assert.equal(sent.runAt,new Date('2027-07-01T01:30').toISOString());
 assert.match(s.view(),/Đã hẹn chạy lúc/);
 await s.press('Hủy lịch');
 await s.confirm();
 assert.deepEqual(s.calls.find(c=>c[0]==='cancel'),['cancel','p']);
});

test('a finished promotion only shows its result',async t=>{
 const s=await setup(t,[{id:'p',sourceYearId:'y',plan,runAt:'2027-07-01T00:00:00Z',status:'COMPLETED',result,errorMessage:'',finishedAt:'2027-07-01T00:00:10Z'}]);
 assert.match(s.view(),/Đã lên lớp sang năm học 2027–2028/);
 assert.match(s.view(),/30Học sinh đã chuyển/);
 assert.equal(s.button('Hẹn giờ'),undefined);
 assert.deepEqual(s.calls,[]);
});
