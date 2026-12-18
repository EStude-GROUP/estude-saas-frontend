require('./helpers/register-ui.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const React=require('react');
const {act,create}=require('react-test-renderer');
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
function loadComponent(file,resolve){const filename=path.resolve(file),loaded=new Module(filename,module);loaded.filename=filename;loaded.paths=Module._nodeModulePaths(path.dirname(filename));loaded.require=resolve;loaded._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX}}).outputText,filename);return loaded.exports;}
const {examSetTemplateStructure}=require('../lib/ai-exam-set-template.ts');
global.IS_REACT_ACT_ENVIRONMENT=true;
const template={id:'template',name:'Mẫu trường tùy chỉnh',revision:2,isDefault:false,config:{durationMinutes:45,sections:[{title:'Trắc nghiệm',type:'SINGLE_CHOICE',count:20,points:5,instruction:''},{title:'Tự luận',type:'ESSAY',count:2,points:5,instruction:''}]}};
test('template section points are totals, zero duration inherits the current paper and empty layouts are rejected',()=>{
 const result=examSetTemplateStructure(template,90);assert.equal(result.minutes,45);assert.deepEqual(result.sections.map(s=>s.pointsEach),[0.25,2.5]);assert.equal(examSetTemplateStructure({...template,config:{...template.config,durationMinutes:0}},50).minutes,50);
 assert.throws(()=>examSetTemplateStructure({...template,config:{sections:[]}},90),/chưa có cấu trúc/);
 assert.throws(()=>examSetTemplateStructure({...template,config:{...template.config,durationMinutes:1000}},90),/600 phút/);
});
test('template dialog loads school API on opening and only allows structured school templates',async t=>{
 let reads=0;const selected=[];
 const {AiExamSetTemplateDialog}=loadComponent('components/assessment/ai-exam-set-template-dialog.tsx',id=>{
  if(id==='@/lib/exam-print-templates')return{examPrintTemplateService:{list:async()=>{reads++;return[template,{...template,id:'layout',name:'Chỉ bố cục',config:{sections:[]}}];}}};
  if(id==='@/components/ui/modal')return{Modal:({open,children})=>open?React.createElement('section',null,children):null};
  if(id==='@/components/ui/button')return{Button:({children,variant,size,...props})=>React.createElement('button',props,children)};
  if(id==='@/components/ui/form-control')return{Input:props=>React.createElement('input',props)};
  return require(id);
 });
 let view;const render=open=>React.createElement(AiExamSetTemplateDialog,{open,fallbackMinutes:90,onClose(){},onSelect:item=>selected.push(item)});
 await act(async()=>{view=create(render(false));});t.after(async()=>{await act(async()=>view.unmount());});assert.equal(reads,0);
 await act(async()=>{view.update(render(true));});assert.equal(reads,1);
 const button=view.root.findByProps({'aria-label':'Dùng mẫu Mẫu trường tùy chỉnh'});assert.equal(button.props.disabled,false);
 assert.equal(view.root.findByProps({'aria-label':'Dùng mẫu Chỉ bố cục'}).props.disabled,true);
 await act(async()=>button.props.onClick());assert.equal(selected[0].id,'template');assert.equal(selected[0].revision,2);
 await act(async()=>view.update(render(false)));await act(async()=>view.update(render(true)));assert.equal(reads,2);
});
