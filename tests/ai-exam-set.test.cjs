require('./helpers/register-ui.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
const React=require('react'),{create,act}=require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT=true;
const flush=async()=>{for(let i=0;i<6;i++)await new Promise(setImmediate);};
const text=value=>typeof value==='string'||typeof value==='number'?String(value):Array.isArray(value)?value.map(text).join(''):React.isValidElement(value)?text(value.props.children):value?.children?text(value.children):'';
const subjects=[{id:'history',name:'History',vietnameseName:'Lịch sử',isActive:true},{id:'math',name:'Mathematics',vietnameseName:'Toán học',isActive:true}];
class ApiError extends Error{constructor(message,status){super(message);this.status=status;}}
async function setup(t,options={}){
 const previousWindow=global.window,store=options.store??new Map();
 let intervals=new Set();
 global.window={sessionStorage:{getItem:key=>store.get(key)??null,setItem:(key,value)=>{if(options.storageFailure)throw Error('full');store.set(key,value);}},setInterval:fn=>{intervals.add(fn);return fn;},clearInterval:fn=>intervals.delete(fn)};
 const calls={create:[],reads:[],folders:[],approve:[],print:[],exam:[],routes:[],retry:[],images:[]};
 const jobs=new Map(),sets=new Map();
 const makeJob=(id,input,status='READY')=>({id,input,status,quantity:input.quantity,completed:status==='READY'?input.quantity:0,errorCode:null,questions:status==='READY'?Array.from({length:input.quantity},(_,i)=>({id:`${id}-q${i}`,type:input.questionType,content:`Câu hỏi ${id}-${i}`,difficulty:input.difficulty,options:[{id:'a',label:'A',text:'Đáp án'}],correctOptionIds:['a'],explanation:'Lời giải',figure:options.figure,source:{documentName:'Lịch sử.pdf',page:1}})):[]});
 const filename=path.resolve('components/assessment/ai-exam-set-page.tsx'),loaded=new Module(filename,module);
 loaded.filename=filename;loaded.paths=Module._nodeModulePaths(path.dirname(filename));const original=loaded.require.bind(loaded);
 const mocks={
 './ai-exam-set-template-dialog':{AiExamSetTemplateDialog:({open,onSelect,onClose})=>open?React.createElement('button',{'data-template':true,onClick:()=>{onSelect({id:'school-template',name:'Kiểm tra 45 phút',revision:3,config:{title:'KIỂM TRA 45 PHÚT',durationMinutes:45,sections:[{title:'Trắc nghiệm',type:'SINGLE_CHOICE',count:20,points:5,instruction:''},{title:'Tự luận',type:'ESSAY',count:2,points:5,instruction:''}]}});onClose();}},'Dùng mẫu của trường'):null},
 './ai-exam-set-jobs-dialog':{AiExamSetJobsDialog:({open,jobs,onOpen,onCreate,onClose})=>open?React.createElement('section',{'data-history':true},jobs.map(job=>React.createElement('button',{key:job.id,onClick:()=>onOpen(job.id)},`Mở ${job.id}`)),React.createElement('button',{onClick:()=>{onCreate();onClose();}},'Tạo từ lịch sử')):null},
 '@/lib/ai-exam-set-api':{aiExamSetService:{
  list:async()=>[...sets.values()],
  get:async id=>{calls.reads.push(id);return sets.get(id);},
  create:async(input,key)=>{
   calls.create.push({input,key});if(options.createWait)await options.createWait;if(options.createError)throw options.createError;
   const id=`set${calls.create.length}`,status=options.jobStatus??'READY';
   const units=input.plan.map((unit,index)=>{const section=input.sections.find(s=>s.key===unit.sectionKey),job=makeJob(`${id}-job${index}`,{quantity:unit.count,questionType:section.type,difficulty:unit.difficulty},status);jobs.set(job.id,job);return {...unit,jobId:job.id,job};});
   const set={id,input,units,status,quantity:units.reduce((n,u)=>n+u.count,0),completed:units.reduce((n,u)=>n+u.job.completed,0),items:[],folderId:null,folderName:'',approvedAt:null,createdAt:new Date().toISOString()};sets.set(id,set);return set;
  },
  retry:async id=>{calls.retry.push(id);const next={...sets.get(id),status:'QUEUED'};sets.set(id,next);return next;},
  approve:async id=>{
   calls.approve.push(id);if(options.approveWait)await options.approveWait;if(options.approveFailure&&calls.approve.length===1)throw Error('Lưu thất bại');
   const set=sets.get(id),qs=set.units.flatMap(unit=>unit.job.questions.filter(q=>q.status!=='REJECTED').map(q=>({generatedQuestion:q,question:{id:`bank-${q.id}`}})));
   if(!set.approvedAt)calls.folders.push({name:set.input.title});
   const items=set.units.flatMap(unit=>unit.job.questions.filter(q=>q.status!=='REJECTED').map(q=>({questionId:`bank-${q.id}`,points:set.input.sections.find(s=>s.key===unit.sectionKey).pointsEach})));
   const next={...set,status:'APPROVED',approvedAt:'2026-12-18T10:00:00Z',folderId:'folder',folderName:set.input.title,items};sets.set(id,next);return {set:next,questions:qs};
  },
 }},
 '@/context/auth-context':{useAuth:()=>({user:{id:options.userId??'teacher'}})},
 '@/lib/auth-api':{ApiError},
 '@/lib/portal-navigation':{useRouter:()=>({push:value=>calls.routes.push(value)})},
 '@/components/ui/portal-link':{__esModule:true,default:({children,...props})=>React.createElement('a',props,children)},
 'lucide-react':new Proxy({},{get:()=>()=>null}),
 '@/components/assessment/question-figure-preview':{QuestionFigurePreview:({figure})=>React.createElement('figure',{'data-kind':figure.kind},figure.caption)},
 '@/components/assessment/assessment-shell':{AssessmentShell:({children})=>React.createElement('main',null,children),LoadingPanel:()=>React.createElement('p',null,'Loading'),ErrorPanel:({message})=>React.createElement('p',{role:'alert'},message),PageHeading:()=>null},
 '@/components/ui/button':{Button:({children,permission,variant,size,...props})=>React.createElement('button',props,children)},
 '@/components/ui/confirmation-dialog':{ConfirmationDialog:({open,onConfirm})=>open?React.createElement('button',{'data-confirm':true,onClick:onConfirm},'Xác nhận'):null},
 '@/components/ui/form-control':{
 Input:({label,icon,containerClassName,...props})=>React.createElement('input',{'aria-label':props['aria-label']??label,...props}),
 Textarea:({label,...props})=>React.createElement('textarea',{'aria-label':label,...props}),
 CustomSelect:({label,ariaLabel,value,options,onValueChange,disabled})=>React.createElement('select',{'aria-label':ariaLabel??label,value,disabled,onChange:e=>onValueChange(e.target.value)},options.map(o=>React.createElement('option',{key:o.value,value:o.value},o.label))),
 },
 '@/components/ui/toggle-switch':{ToggleSwitch:({checked,onCheckedChange,...props})=>React.createElement('button',{...props,type:'button',role:'switch','aria-checked':checked,onClick:()=>onCheckedChange(!checked)})},
 '@/lib/ai-question-figures':{attachFigureImages:async results=>{calls.images.push(results);return options.figureFailures??0;}},
 '@/lib/exam-print-draft':{savePrintDraft:d=>calls.print.push(d),saveExamSetDraft:d=>calls.exam.push(d)},
 '@/lib/assessment-api':{
 academicDataService:{getSubjects:async()=>subjects,getTeacherAssignedClasses:async()=>[{subjects:options.assigned??[subjects[0]]}],getMaterialLibrary:async()=>options.materials??[{id:'pdf',originalName:'Lịch sử.pdf',status:'READY',mimeType:'application/pdf'}, {id:'pending',originalName:'Đang tải.pdf',status:'PENDING',mimeType:'application/pdf'}]},
 aiQuestionSettingsService:{getMine:async()=>({maxQuestionsPerGeneration:200,effectiveLevels:[{code:'EASY',label:'Nhận biết'},{code:'MEDIUM',label:'Thông hiểu'},{code:'HARD',label:'Vận dụng'}]})},
 questionBankService:{createFolder:async input=>{calls.folders.push(input);return{id:'folder',name:input.name};}},
 aiQuestionService:{
 createJob:async(input,key)=>{calls.create.push({input,key});if(options.createWait)await options.createWait;if(options.createError)throw options.createError;const job=makeJob(`job${calls.create.length}`,input,options.jobStatus??'READY');jobs.set(job.id,job);return job;},
 getJob:async id=>{calls.reads.push(id);return options.getJob?.(id)??jobs.get(id);},
 retryJob:async id=>{calls.retry.push(id);const job={...jobs.get(id),status:'QUEUED'};return job;},
 reject:async()=>{},regenerate:async id=>{if(options.regenerateWait)await options.regenerateWait;return [...jobs.values()].flatMap(j=>j.questions).find(q=>q.id===id);},
 approveMany:async(ids,folderId)=>{calls.approve.push({ids,folderId});if(options.approveWait)await options.approveWait;if(options.approveFailure&&calls.approve.length===1)throw Error('Lưu thất bại');return ids.map(id=>({generatedQuestion:[...jobs.values()].flatMap(j=>j.questions).find(q=>q.id===id),question:{id:`bank-${id}`}}));},
 }},
 };
 loaded.require=id=>Object.hasOwn(mocks,id)?mocks[id]:original(id);
 loaded._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);
 let view;const mount=async()=>act(async()=>{view=create(React.createElement(loaded.exports.AiExamSetPage));await flush();});await mount();
 t.after(async()=>{await act(async()=>view.unmount());global.window=previousWindow;});
 const button=label=>view.root.findAllByType('button').find(b=>text(b.props.children).includes(label));
 const field=label=>view.root.findByProps({'aria-label':label});
 const click=async b=>act(async()=>{b.props.onClick();await flush();});
 const change=async(label,value)=>act(async()=>{field(label).props.onChange({target:{value}});await flush();});
 const tick=async()=>act(async()=>{for(const fn of [...intervals])fn();await flush();});
 const start=async()=>act(async()=>{view.root.findByType('form').props.onSubmit({preventDefault(){}});await flush();});
 const compact=async()=>{await click(button('Tùy chỉnh cấu trúc'));for(const node of view.root.findAllByType('input').filter(n=>String(n.props['aria-label']).startsWith('Số câu ')))await change(node.props['aria-label'],1);};
 return{get view(){return view;},calls,store,sets,field,button,click,change,tick,start,compact,remount:async()=>{await act(async()=>view.unmount());await mount();},text:()=>text(view.toJSON()),makeJob};
}

test('paper generation accepts ready Word and PowerPoint documents and excludes pending or unsupported sources',async t=>{
 const f=await setup(t,{materials:[
  {id:'doc',originalName:'Bài học.doc',status:'READY',mimeType:'application/msword'},
  {id:'docx',originalName:'Bài học.docx',status:'READY',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'},
  {id:'ppt',originalName:'Bài học.ppt',status:'READY',mimeType:'application/vnd.ms-powerpoint'},
  {id:'pptx',originalName:'Bài học.pptx',status:'READY',mimeType:'application/vnd.openxmlformats-officedocument.presentationml.presentation'},
  {id:'pending',originalName:'Đang tải.docx',status:'PENDING',mimeType:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'},
  {id:'image',originalName:'Ảnh.png',status:'READY',mimeType:'image/png'},
 ]});
 assert.deepEqual(f.field('Tài liệu nguồn (PDF, Word, PowerPoint)').findAllByType('option').map(o=>o.props.value),['doc','docx','ppt','pptx']);
 await f.change('Tài liệu nguồn (PDF, Word, PowerPoint)','pptx');await f.compact();await f.start();
 assert.equal(f.calls.create[0].input.materialId,'pptx');
});

test('setup shows only assigned subjects, requires explicit ready PDF, and hides advanced inputs',async t=>{
 const f=await setup(t);
 assert.deepEqual(f.field('Môn học').findAllByType('option').map(o=>o.props.value),['history']);
 assert.equal(f.field('Môn học').props.value,'history');assert.equal(f.field('Tài liệu nguồn (PDF, Word, PowerPoint)').props.value,'');
 assert.deepEqual(f.field('Tài liệu nguồn (PDF, Word, PowerPoint)').findAllByType('option').map(o=>o.props.value),['pdf']);
 assert.equal(f.button('Tạo bộ đề').props.disabled,true);
 assert.equal(f.view.root.findAllByType('input').filter(n=>n.props.type==='number').length,0);
 assert.doesNotMatch(f.text(),/Toán —|Vật lí \/ Hóa học|Cấu trúc đề Toán/);
 await f.change('Tài liệu nguồn (PDF, Word, PowerPoint)','pdf');assert.equal(f.button('Tạo bộ đề').props.disabled,false);
});
test('switching subjects updates the suggested title and resets PDF; custom titles survive',async t=>{
 const f=await setup(t,{assigned:subjects});assert.equal(f.field('Môn học').props.value,'');
 await f.change('Môn học','history');await f.change('Tài liệu nguồn (PDF, Word, PowerPoint)','pdf');await f.change('Môn học','math');
 assert.equal(f.field('Tên bộ đề').props.value,'Đề luyện tập Toán học');assert.equal(f.field('Tài liệu nguồn (PDF, Word, PowerPoint)').props.value,'');
 await f.change('Tên bộ đề','Đề riêng');await f.change('Môn học','history');assert.equal(f.field('Tên bộ đề').props.value,'Đề riêng');
});

test('durable paper queues all sections in one request; refresh reopens the same record',async t=>{
 const f=await setup(t,{jobStatus:'QUEUED'});await f.change('Tài liệu nguồn (PDF, Word, PowerPoint)','pdf');await f.compact();await f.start();
 assert.equal(f.calls.create.length,1);assert.equal(f.calls.create[0].input.plan.length,2);await f.tick();assert.deepEqual(f.calls.reads,['set1']);
 await f.remount();assert.match(f.text(),/AI đang tạo câu hỏi/);assert.equal(f.calls.create.length,1);assert.equal(f.store.get('estude:ai-exam-set:v1:teacher:selected'),'set1');
});
test('new paper can start while previous one is queued, then previous paper reopens from history',async t=>{
 const f=await setup(t,{jobStatus:'QUEUED'});await f.change('Tài liệu nguồn (PDF, Word, PowerPoint)','pdf');await f.compact();await f.start();
 await f.click(f.button('Tạo bộ đề khác'));await f.click(f.view.root.findByProps({'data-confirm':true}));await f.change('Tên bộ đề','Đề thứ hai');await f.change('Tài liệu nguồn (PDF, Word, PowerPoint)','pdf');await f.compact();await f.start();
 assert.equal(f.sets.size,2);await f.click(f.button('Tiến trình bộ đề'));await f.click(f.button('Mở set1'));assert.equal(f.store.get('estude:ai-exam-set:v1:teacher:selected'),'set1');
});
test('create retries preserve idempotency; polling never creates section jobs',async t=>{
 const f=await setup(t,{createError:new ApiError('Hàng đợi đang đầy',429)});await f.change('Tài liệu nguồn (PDF, Word, PowerPoint)','pdf');await f.compact();await f.start();assert.match(f.text(),/Hàng đợi đang đầy/);await f.start();assert.equal(f.calls.create[0].key,f.calls.create[1].key);await f.tick();assert.equal(f.calls.create.length,2);
});
test('approval retries are atomic; saved paper reopens questions and keeps order, points and print handoff',async t=>{
 const f=await setup(t,{approveFailure:true});await f.change('Tài liệu nguồn (PDF, Word, PowerPoint)','pdf');await f.compact();await f.start();await f.click(f.button('Duyệt cả bộ'));assert.match(f.text(),/Lưu thất bại/);assert.equal(f.calls.folders.length,0);
 await f.click(f.button('Duyệt cả bộ'));assert.equal(f.calls.folders.length,1);assert.match(f.text(),/Đã lưu 2 câu/);await f.click(f.button('Tạo bài kiểm tra'));await f.click(f.button('In đề'));assert.equal(f.calls.exam[0].subjectId,'history');assert.equal(f.calls.exam[0].minutes,50);assert.deepEqual(f.calls.exam[0].items.map(q=>q.points),[0.25,1]);assert.deepEqual(f.calls.print[0],f.calls.exam[0]);
 await f.remount();assert.match(f.text(),/Đã lưu 2 câu/);assert.equal(f.view.root.findAllByType('article').length,2);assert.equal(f.calls.create.length,1);
});
test('regeneration blocks approval and double click approves once',async t=>{
 let release;const f=await setup(t,{regenerateWait:new Promise(r=>release=r)});await f.change('Tài liệu nguồn (PDF, Word, PowerPoint)','pdf');await f.compact();await f.start();await f.click(f.button('Tạo lại'));assert.equal(f.button('Duyệt cả bộ').props.disabled,true);await f.click(f.button('Duyệt cả bộ'));assert.equal(f.calls.approve.length,0);await act(async()=>{release();await flush();});await act(async()=>{const submit=f.button('Duyệt cả bộ').props.onClick;submit();submit();await flush();});assert.equal(f.calls.approve.length,1);
});
test('unassigned teachers cannot start and malformed storage is ignored',async t=>{
 const f=await setup(t,{store:new Map([['estude:ai-exam-set:v1:teacher','invalid']]),assigned:[]});assert.match(f.text(),/chưa được phân công/);assert.equal(f.button('Tạo bộ đề').props.disabled,true);
});
test('invalid question counts cannot enqueue a paper',async t=>{
 const f=await setup(t);await f.change('Tài liệu nguồn (PDF, Word, PowerPoint)','pdf');await f.compact();const label=f.view.root.findAllByType('input').find(n=>String(n.props['aria-label']).startsWith('Số câu ')).props['aria-label'];for(const count of [0,201]){await f.change(label,count);await f.start();assert.equal(f.calls.create.length,0);}
});
const graph={kind:'GRAPH',functions:[{expr:'x^2',label:'y = x²'}],xMin:-3,xMax:3,yMin:-1,yMax:9,caption:'Đồ thị y = x²'};
test('figures survive server reload and attach after approval',async t=>{
 const f=await setup(t,{figure:graph,figureFailures:1});await f.change('Tài liệu nguồn (PDF, Word, PowerPoint)','pdf');await f.compact();await f.start();assert.equal(f.calls.create[0].input.preferFigures,true);await f.remount();assert.equal(f.view.root.findAllByType('figure').length,2);await f.click(f.button('Duyệt cả bộ'));assert.deepEqual(f.calls.images[0][0].generatedQuestion.figure,graph);assert.match(f.text(),/1 câu có hình chưa gắn được ảnh/);assert.match(f.text(),/Đã lưu 2 câu/);
});
test('school template applies section counts and total points, persists duration and hands its layout to printing',async t=>{
 const f=await setup(t);await f.change('Tài liệu nguồn (PDF, Word, PowerPoint)','pdf');await f.change('Tên bộ đề','Đề riêng');await f.click(f.button('Chọn mẫu bộ đề'));await f.click(f.view.root.findByProps({'data-template':true}));
 assert.equal(f.field('Môn học').props.value,'history');assert.equal(f.field('Tên bộ đề').props.value,'Đề riêng');assert.equal(f.field('Tài liệu nguồn (PDF, Word, PowerPoint)').props.value,'pdf');assert.match(f.text(),/Kiểm tra 45 phút/);assert.match(f.text(),/45 phút/);
 await f.remount();assert.match(f.text(),/Kiểm tra 45 phút/);await f.start();const input=f.calls.create[0].input;
 assert.equal(input.minutes,45);assert.deepEqual(input.sections.map(s=>[s.type,s.count,s.pointsEach]),[['SINGLE_CHOICE',20,0.25],['ESSAY',2,2.5]]);assert.equal(input.template.revision,3);
 await f.click(f.button('Duyệt cả bộ'));await f.click(f.button('In đề'));assert.equal(f.calls.print[0].templateConfig.title,'KIỂM TRA 45 PHÚT');assert.equal(f.calls.print[0].minutes,45);
});
