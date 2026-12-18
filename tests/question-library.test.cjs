require('./helpers/register-ui.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {standaloneQuestions,standaloneFolders,savedSetPrintDraft}=require('../lib/question-library.ts');
const React=require('react'),{act,create}=require('react-test-renderer');
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
global.IS_REACT_ACT_ENVIRONMENT=true;
const {defaultExamPrintConfig}=require('../lib/exam-print-templates.ts');
const saved=(id='set-a')=>({id,approvedAt:'2026-12-18T10:00:00Z',folderId:'folder-'+id,createdAt:'2026-12-18',input:{title:id,subjectId:'math',minutes:45,template:{id:'school-template',name:'Mẫu trường',revision:2,config:{...defaultExamPrintConfig,title:'KIỂM TRA 45 PHÚT',dateMode:'HIDDEN',fontSize:14}},sections:[{key:'mc',title:'Trắc nghiệm',type:'SINGLE_CHOICE',count:1,pointsEach:10,enabled:true}]},items:[{questionId:id+'-q',points:10}]});
test('set membership excludes questions from individual list even after a rename or folder move',()=>{
 const set=saved(),q=[{id:'set-a-q',folderId:'another-folder'},{id:'individual',folderId:null}];
 assert.deepEqual(standaloneQuestions(q,[set]).map(q=>q.id),['individual']);
 const folders=[{id:set.folderId,parentId:null,name:'Đã đổi tên'},{id:'ordinary',parentId:null}];
 assert.deepEqual(standaloneFolders(folders,q.slice(1),[set]).map(f=>f.id),['ordinary']);
 assert.equal(standaloneFolders(folders,[{id:'independent',folderId:set.folderId}],[set]).length,2);
 assert.equal(standaloneFolders([...folders,{id:'child',parentId:set.folderId}],[],[set]).length,3);
});
test('print handoff keeps saved template, ordered questions, points and duration',()=>{
 const set=saved(),draft=savedSetPrintDraft(set,'Toán học');
 assert.deepEqual(draft.items,set.items);assert.equal(draft.templateConfig.title,'KIỂM TRA 45 PHÚT');assert.equal(draft.templateConfig.fontSize,14);assert.equal(draft.minutes,45);
 assert.throws(()=>savedSetPrintDraft({...set,approvedAt:null},'Toán học'));
});
const text=node=>typeof node==='string'||typeof node==='number'?String(node):Array.isArray(node)?node.map(text).join(''):node?.children?text(node.children):React.isValidElement(node)?text(node.props.children):'';
async function panel(t,{waitFirst}={}){
 const sets=[saved(),saved('set-b')],calls={prints:[],routes:[],exams:[]};
 const bank=sets.map(set=>({id:set.items[0].questionId,subjectId:'math',subjectName:'Toán học',type:'SINGLE_CHOICE',content:'Câu hỏi thật '+set.id,options:[{id:'a',text:'Đúng'}],correctOptionIds:['a'],disabled:false}));
 let reads=0;
 const filename=path.resolve('components/assessment/saved-exam-sets-panel.tsx'),loaded=new Module(filename,module);loaded.filename=filename;loaded.paths=Module._nodeModulePaths(path.dirname(filename));
 const mocks={
  '@/lib/assessment-api':{academicDataService:{getSubjects:async()=>[{id:'math',name:'Mathematics',vietnameseName:'Toán học'}]},questionBankService:{getQuestions:async()=>{if(++reads===1&&waitFirst)await waitFirst;return bank;}}},
  '@/context/tenant-context':{useTenant:()=>({name:'Lê Quý Đôn',branding:{displayName:'THPT Chuyên Lê Quý Đôn'}})},
  '@/context/permissions-context':{usePermissions:()=>({can:()=>true})},
  '@/lib/portal-navigation':{useRouter:()=>({push:route=>calls.routes.push(route)})},
  '@/components/ui/portal-link':{__esModule:true,default:({children,...props})=>React.createElement('a',props,children)},
  '@/components/ui/button':{Button:({children,permission,variant,size,...props})=>React.createElement('button',props,children)},
  '@/components/ui/form-control':{Input:({icon,...props})=>React.createElement('input',props)},
  '@/components/assessment/exam-paper':{ExamPaper:({versions,meta})=>React.createElement('div',{'data-paper':true,'data-title':meta.title,'data-school':meta.schoolName,'data-font':meta.fontSize},versions.flatMap(v=>v.parts.flatMap(p=>p.questions.map(q=>q.content))))},
  '@/lib/print-question-image':{prepareQuestionForPrint:async q=>q},
  '@/lib/exam-print-draft':{savePrintDraft:draft=>calls.prints.push(draft),saveExamSetDraft:draft=>calls.exams.push(draft)},
 };
 loaded.require=id=>Object.hasOwn(mocks,id)?mocks[id]:require(id);
 loaded._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);
 let view;await act(async()=>{view=create(React.createElement(loaded.exports.SavedExamSetsPanel,{sets,loading:false,error:'',onReload(){}}));});
 t.after(async()=>{await act(async()=>view.unmount());});
 const button=label=>view.root.findAllByType('button').find(b=>text(b.props.children).includes(label));
 return {view,calls,button,click:async label=>act(async()=>button(label).props.onClick())};
}
test('library preview uses real questions and saved school style; print and exam buttons use the selected set',async t=>{
 const f=await panel(t),paper=f.view.root.findByProps({'data-paper':true});
 assert.equal(paper.props['data-title'],'KIỂM TRA 45 PHÚT');assert.equal(paper.props['data-school'],'THPT Chuyên Lê Quý Đôn');assert.equal(paper.props['data-font'],14);assert.match(text(paper.toJSON?.()??paper.props.children),/Câu hỏi thật set-a/);
 await f.click('In đề');assert.equal(f.calls.prints[0].items[0].questionId,'set-a-q');assert.equal(f.calls.prints[0].templateConfig.fontSize,14);
 await f.click('set-b');await f.click('Tạo bài kiểm tra');assert.equal(f.calls.exams[0].items[0].questionId,'set-b-q');assert.equal(f.calls.routes.at(-1),'/teacher/exams/new?fromSet=1');
 await act(async()=>f.view.root.findByProps({'aria-label':'Tìm bộ đề'}).props.onChange({target:{value:'không có'}}));assert.match(text(f.view.toJSON()),/Không tìm thấy bộ đề/);assert.equal(f.button('In đề'),undefined);
});
test('switching sets ignores a late preview response and cannot print the old questions',async t=>{
 let release;const f=await panel(t,{waitFirst:new Promise(resolve=>release=resolve)});
 assert.equal(f.button('In đề').props.disabled,true);
 await f.click('set-b');await act(async()=>release());await f.click('In đề');assert.equal(f.calls.prints[0].items[0].questionId,'set-b-q');
});
