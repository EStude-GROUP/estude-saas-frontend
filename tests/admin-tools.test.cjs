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

function ui(calls,respond){
 let confirm=null;
 const mocks={
  'lucide-react':new Proxy({},{get:()=>()=>null}),
  '@/components/ui/button':{Button:({children,permission,variant,size,...p})=>{void permission;void variant;void size;return React.createElement('button',p,children);}},
  '@/components/ui/modal':{Modal:({open,title,children,footer})=>open?React.createElement('section',{'aria-label':title},children,footer):null},
  '@/components/ui/confirmation-dialog':{ConfirmationDialog:({open,children,onConfirm})=>{if(open)confirm=onConfirm;return open?React.createElement('dialog',null,children):null;}},
  '@/components/ui/form-control':{
   CustomSelect:({label,options,onValueChange,value})=>React.createElement('select',{'aria-label':label,value,options,onChange:e=>onValueChange(e.target.value)}),
   Input:({label,...p})=>React.createElement('input',{'aria-label':label,...p}),
  },
  '@/context/permissions-context':{usePermissions:()=>({can:()=>true})},
  '@/lib/cn':{cn:(...v)=>v.filter(Boolean).join(' ')},
  '@/lib/assessment-api':{academicDataService:{
   getClasses:async()=>[{id:'c1',academicYearId:'y',name:'10A1',isActive:true}],getAcademicYears:async()=>[{id:'y',name:'2026-2027'}],
   assignClassStudents:async(classId,ids)=>{calls.push(['assign',classId,ids]);return{addedCount:ids.length,alreadyInClassCount:0};},
  }},
  '@/lib/auth-api':{ApiError:class extends Error{},authenticatedRequest:async(url,init)=>{calls.push([url,init?.body&&JSON.parse(init.body)]);return respond(url);}},
 };
 return{mocks,confirm:()=>confirm};
}
const find=(r,label)=>r.root.findAll(n=>n.type==='button'&&(n.props['aria-label']===label||text({children:n.children}).trim()===label))[0];
const click=node=>act(async()=>{node.props.onClick();await flush();});

test('bulk lock asks first, sends every selected id and lists the refused accounts',async t=>{
 const calls=[];const env=ui(calls,()=>({changedCount:1,errors:[{id:'b',name:'Bình (b)',message:'Không được phép'}]}));
 const {BulkAccountBar}=load('components/admin/bulk-account-actions.tsx',env.mocks);
 let cleared=0,changed=0,r;
 await act(async()=>{r=create(React.createElement(BulkAccountBar,{users:[{id:'a',role:'TEACHER'},{id:'b',role:'STUDENT'}],onClear:()=>cleared++,onChanged:()=>changed++}));});
 t.after(()=>act(async()=>r.unmount()));
 assert.equal(find(r,'Gán lớp'),undefined,'only a pure student selection can be assigned to a class');
 await click(find(r,'Khóa'));
 assert.equal(calls.length,0);
 await act(async()=>{env.confirm()();await flush();});
 assert.deepEqual(calls,[['/users/bulk',{ids:['a','b'],action:'status',status:'LOCKED'}]]);
 assert.equal(cleared,1);assert.equal(changed,1);
 assert.match(text(r.toJSON()),/Đã khóa 1\/2 tài khoản/);
 assert.match(text(r.toJSON()),/Bình \(b\): Không được phép/);
});

test('students are assigned to the chosen class in one request',async t=>{
 const calls=[];const env=ui(calls,()=>({}));
 const {BulkAccountBar}=load('components/admin/bulk-account-actions.tsx',env.mocks);
 let r;await act(async()=>{r=create(React.createElement(BulkAccountBar,{users:[{id:'a',role:'STUDENT'},{id:'b',role:'STUDENT'}],onClear(){},onChanged(){}}));});
 t.after(()=>act(async()=>r.unmount()));
 await click(find(r,'Gán lớp'));
 const select=r.root.findByProps({'aria-label':'Lớp'});
 assert.deepEqual(select.props.options,[{value:'c1',label:'10A1 · 2026-2027'}]);
 await act(async()=>{select.props.onChange({target:{value:'c1'}});await flush();});
 await click(find(r,'Gán vào lớp'));
 assert.deepEqual(calls,[['assign','c1',['a','b']]]);
 assert.match(text(r.toJSON()),/Đã thêm 2 học sinh/);
});

test('a deleted class can be restored from the trash list',async t=>{
 const calls=[];let items=[{id:'c9',kind:'class',name:'10A9 (10A9)',context:'2026-2027',deletedAt:'2026-12-01T00:00:00Z'}];
 const env=ui(calls,url=>{if(url==='/academic-trash')return items;items=[];return{restored:true};});
 const {AcademicTrashButton}=load('components/admin/academic-trash.tsx',env.mocks);
 let restored=0,r;await act(async()=>{r=create(React.createElement(AcademicTrashButton,{onRestored:()=>restored++}));});
 t.after(()=>act(async()=>r.unmount()));
 await click(find(r,'Dữ liệu đã xóa'));
 await click(find(r,'Khôi phục 10A9 (10A9)'));
 assert.equal(calls[1][0],'/classes/c9/restore');
 assert.equal(restored,1);
 assert.match(text(r.toJSON()),/Không có mục nào đã xóa/);
});
