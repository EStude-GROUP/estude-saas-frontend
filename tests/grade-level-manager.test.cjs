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

test('grade levels can be added and renamed, removal needs confirmation and shows the server refusal',async t=>{
 const calls=[];let reloads=0,confirm=null;
 class ApiError extends Error{}
 const mocks={
  'lucide-react':new Proxy({},{get:()=>()=>null}),
  '@/components/ui/button':{Button:({children,permission,variant,size,...p})=>{void permission;void variant;void size;return React.createElement('button',p,children);}},
  '@/components/ui/modal':{Modal:({open,children,footer})=>open?React.createElement('section',null,children,footer):null},
  '@/components/ui/confirmation-dialog':{ConfirmationDialog:({open,children,onConfirm})=>{if(open)confirm=onConfirm;return open?React.createElement('dialog',null,children):null;}},
  '@/components/ui/form-control':{Input:({label,...p})=>React.createElement('input',{'aria-label':label,...p})},
  '@/lib/auth-api':{ApiError},
  '@/lib/assessment-api':{academicDataService:{
   createGradeLevel:async body=>calls.push(['create',body]),
   updateGradeLevel:async(id,body)=>calls.push(['update',id,body]),
   deleteGradeLevel:async id=>{calls.push(['delete',id]);throw new ApiError('Khối đang có lớp học');},
  }},
 };
 const {GradeLevelManager}=load('components/admin/grade-level-manager.tsx',mocks);
 const props={open:true,levels:[{id:'g10',name:'Khối 10',sortOrder:10}],onClose:()=>{},onChanged:async()=>{reloads++;}};
 let ui;await act(async()=>{ui=create(React.createElement(GradeLevelManager,props));await flush();});
 t.after(async()=>{await act(async()=>ui.unmount());});
 const field=label=>ui.root.findByProps({'aria-label':label});
 const type=async(label,value)=>act(async()=>{field(label).props.onChange({target:{value}});await flush();});
 await type('Tên khối mới','  Khối 9 ');
 await type('Thứ tự','9');
 await act(async()=>{ui.root.findByType('form').props.onSubmit({preventDefault(){}});await flush();});
 await type('Tên khối Khối 10','Khối mười');
 await act(async()=>{field('Lưu khối Khối 10').props.onClick();await flush();});
 await act(async()=>{field('Xóa khối Khối 10').props.onClick();await flush();});
 assert.equal(calls.length,2,'nothing is removed before confirming');
 await act(async()=>{confirm();await flush();});
 assert.deepEqual(calls,[['create',{name:'Khối 9',sortOrder:9}],['update','g10',{name:'Khối mười',sortOrder:10}],['delete','g10']]);
 assert.equal(reloads,2);
 assert.match(JSON.stringify(ui.toJSON()),/Khối đang có lớp học/);
});
