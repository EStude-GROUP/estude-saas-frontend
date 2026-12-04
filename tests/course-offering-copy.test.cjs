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

test('copy defaults from the first term to the next one and reports the result',async t=>{
 const copies=[],done=[];
 const mocks={
  'lucide-react':new Proxy({},{get:()=>()=>null}),
  '@/components/ui/button':{Button:({children,permission,variant,...p})=>{void permission;void variant;return React.createElement('button',p,children);}},
  '@/components/ui/modal':{Modal:({open,children,footer})=>open?React.createElement('section',null,children,footer):null},
  '@/components/ui/form-control':{CustomSelect:({label,value})=>React.createElement('select',{'aria-label':label,value,readOnly:true}),Checkbox:p=>React.createElement('input',{type:'checkbox',...p})},
  '@/lib/auth-api':{ApiError:Error},
  '@/lib/course-offering-api':{courseOfferingApi:{copy:async input=>{copies.push(input);return{sourceCount:3,createdCount:2,skippedCount:1,errors:[],warnings:[{courseId:'w',name:'Toán - 10A1',message:'Giáo viên không còn hoạt động'}]};}}},
 };
 const {CourseOfferingCopyModal}=load('components/admin/course-offering-copy.tsx',mocks);
 const props={open:true,years:[{id:'y',name:'2026–2027',status:'ACTIVE'}],terms:[{id:'t1',academicYearId:'y',name:'HK1',status:'ACTIVE'},{id:'t2',academicYearId:'y',name:'HK2',status:'UPCOMING'}],classes:[],onClose:()=>{},onCopied:(result,term)=>done.push(term.id)};
 let ui;await act(async()=>{ui=create(React.createElement(CourseOfferingCopyModal,props));await flush();});
 t.after(async()=>{await act(async()=>ui.unmount());});
 await act(async()=>{ui.root.findByType('form').props.onSubmit({preventDefault(){}});await flush();});
 assert.deepEqual(copies,[{sourceTermId:'t1',targetTermId:'t2',classId:undefined,copyTeachers:true}]);
 assert.deepEqual(done,['t2']);
 const shown=JSON.stringify(ui.toJSON());
 assert.match(shown,/Giáo viên không còn hoạt động/);
});
