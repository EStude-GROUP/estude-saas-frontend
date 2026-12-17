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
 const jobs=new Map();
 const makeJob=(id,input,status='READY')=>({id,input,status,quantity:input.quantity,completed:status==='READY'?input.quantity:0,errorCode:null,questions:status==='READY'?Array.from({length:input.quantity},(_,i)=>({id:`${id}-q${i}`,type:input.questionType,content:`Câu hỏi ${id}-${i}`,difficulty:input.difficulty,options:[{id:'a',label:'A',text:'Đáp án'}],correctOptionIds:['a'],explanation:'Lời giải',figure:options.figure,source:{documentName:'Lịch sử.pdf',page:1}})):[]});
 const filename=path.resolve('components/assessment/ai-exam-set-page.tsx'),loaded=new Module(filename,module);
 loaded.filename=filename;loaded.paths=Module._nodeModulePaths(path.dirname(filename));const original=loaded.require.bind(loaded);
 const mocks={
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
 academicDataService:{getSubjects:async()=>subjects,getTeacherAssignedClasses:async()=>[{subjects:options.assigned??[subjects[0]]}],getMaterialLibrary:async()=>[{id:'pdf',originalName:'Lịch sử.pdf',status:'READY',mimeType:'application/pdf'}, {id:'pending',originalName:'Đang tải.pdf',status:'PENDING',mimeType:'application/pdf'}]},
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
 return{get view(){return view;},calls,store,field,button,click,change,tick,start,compact,remount:async()=>{await act(async()=>view.unmount());await mount();},text:()=>text(view.toJSON()),makeJob};
}

test('setup shows only assigned subjects, requires explicit ready PDF, and hides advanced inputs',async t=>{
 const f=await setup(t);
 assert.deepEqual(f.field('Môn học').findAllByType('option').map(o=>o.props.value),['history']);
 assert.equal(f.field('Môn học').props.value,'history');assert.equal(f.field('Tài liệu nguồn (PDF)').props.value,'');
 assert.deepEqual(f.field('Tài liệu nguồn (PDF)').findAllByType('option').map(o=>o.props.value),['pdf']);
 assert.equal(f.button('Tạo bộ đề').props.disabled,true);
 assert.equal(f.view.root.findAllByType('input').filter(n=>n.props.type==='number').length,0);
 assert.doesNotMatch(f.text(),/Toán —|Vật lí \/ Hóa học|Cấu trúc đề Toán/);
 await f.change('Tài liệu nguồn (PDF)','pdf');assert.equal(f.button('Tạo bộ đề').props.disabled,false);
});
test('switching subjects updates the suggested title and resets PDF; custom titles survive',async t=>{
 const f=await setup(t,{assigned:subjects});assert.equal(f.field('Môn học').props.value,'');
 await f.change('Môn học','history');await f.change('Tài liệu nguồn (PDF)','pdf');await f.change('Môn học','math');
 assert.equal(f.field('Tên bộ đề').props.value,'Đề luyện tập Toán học');assert.equal(f.field('Tài liệu nguồn (PDF)').props.value,'');
 await f.change('Tên bộ đề','Đề riêng');await f.change('Môn học','history');assert.equal(f.field('Tên bộ đề').props.value,'Đề riêng');
});
test('generation progresses without duplicate jobs; refresh resumes the same pending jobs',async t=>{
 const f=await setup(t,{jobStatus:'QUEUED'});await f.change('Tài liệu nguồn (PDF)','pdf');await f.compact();await f.start();
 assert.equal(f.calls.create.length,2);
 await f.tick();assert.equal(f.calls.create.length,2);assert.equal(f.calls.reads.length,2);
 await f.remount();assert.match(f.text(),/AI đang tạo câu hỏi/);assert.equal(f.calls.create.length,2);assert.equal(f.calls.reads.length,4);
 const snapshot=JSON.parse(f.store.get('estude:ai-exam-set:v1:teacher'));assert.equal(Object.keys(snapshot.jobIds).length,2);
});
test('permission failures are shown immediately; capacity errors wait and keep their idempotency keys',async t=>{
 const f=await setup(t,{createError:new ApiError('Không có quyền',403)});await f.change('Tài liệu nguồn (PDF)','pdf');await f.compact();await f.start();
 assert.match(f.text(),/Không có quyền/);assert.equal(f.view.root.findAllByType('button').filter(b=>text(b.props.children).includes('Thử lại')).length,2);
 await f.tick();assert.equal(f.calls.create.length,2);
});
test('review approval retries reuse the folder and the completed set hands off to exam and print',async t=>{
 const f=await setup(t,{approveFailure:true});await f.change('Tài liệu nguồn (PDF)','pdf');await f.compact();await f.start();
 assert.match(f.text(),/câu đã sẵn sàng/);assert.equal(f.calls.create.length,2);
 await f.click(f.button('Duyệt cả bộ'));assert.match(f.text(),/Lưu thất bại/);await f.click(f.button('Duyệt cả bộ'));
 assert.equal(f.calls.folders.length,1);assert.equal(f.calls.approve.length,2);assert.match(f.text(),/Đã lưu 2 câu/);
 await f.click(f.button('Tạo bài kiểm tra'));await f.click(f.button('In đề'));
 assert.equal(f.calls.exam[0].subjectId,'history');assert.equal(f.calls.exam[0].minutes,50);assert.deepEqual(f.calls.exam[0].items.map(q=>q.points),[0.25,1]);assert.deepEqual(f.calls.print[0],f.calls.exam[0]);
 await f.remount();assert.match(f.text(),/Đã lưu 2 câu/);assert.equal(f.calls.create.length,2);
});
test('approval is blocked while a question regenerates and double clicks cannot submit twice',async t=>{
 let release;const wait=new Promise(r=>release=r);const f=await setup(t,{regenerateWait:wait});await f.change('Tài liệu nguồn (PDF)','pdf');await f.compact();await f.start();
 await f.click(f.button('Tạo lại'));assert.equal(f.button('Duyệt cả bộ').props.disabled,true);await f.click(f.button('Duyệt cả bộ'));assert.equal(f.calls.approve.length,0);
 await act(async()=>{release();await flush();});
 await act(async()=>{const submit=f.button('Duyệt cả bộ').props.onClick;submit();submit();await flush();});assert.equal(f.calls.approve.length,1);
});
test('state is scoped to the teacher, malformed storage is ignored, and empty assignments prevent start',async t=>{
 const store=new Map([['estude:ai-exam-set:v1:other','{"version":1}'],['estude:ai-exam-set:v1:teacher','invalid']]);
 const f=await setup(t,{store,assigned:[]});assert.match(f.text(),/chưa được phân công/);assert.equal(f.button('Tạo bộ đề').props.disabled,true);assert.equal(f.calls.create.length,0);
});

test('capacity errors retry only on the polling interval and reuse their original request keys',async t=>{
 let now=Date.now();t.mock.method(Date,'now',()=>now);
 const f=await setup(t,{createError:new ApiError('Đang đủ lượt tạo',429)});await f.change('Tài liệu nguồn (PDF)','pdf');await f.compact();await f.start();
 assert.match(f.text(),/Đang chờ lượt tạo còn trống/);assert.equal(f.calls.create.length,2);
 const keys=f.calls.create.map(c=>c.key);await f.tick();assert.equal(f.calls.create.length,2);now+=9000;await f.tick();assert.equal(f.calls.create.length,4);assert.deepEqual(f.calls.create.slice(2).map(c=>c.key),keys);
});
test('editing structure updates the summary and blocks invalid question counts',async t=>{
 const f=await setup(t);await f.change('Tài liệu nguồn (PDF)','pdf');await f.compact();
 const label=f.view.root.findAllByType('input').find(n=>String(n.props['aria-label']).startsWith('Số câu ')).props['aria-label'];
 await f.change(label,0);assert.equal(f.button('Tạo bộ đề').props.disabled,true);await f.start();assert.equal(f.calls.create.length,0);
 await f.change(label,201);assert.equal(f.button('Tạo bộ đề').props.disabled,true);await f.start();assert.equal(f.calls.create.length,0);
});
test('corrupted and unavailable browser storage do not prevent a usable setup screen',async t=>{
 const f=await setup(t,{storageFailure:true});assert.match(f.text(),/Trình duyệt không lưu được trạng thái/);await f.change('Tài liệu nguồn (PDF)','pdf');assert.equal(f.button('Tạo bộ đề').props.disabled,false);
});

test('rate-limited progress reads back off rather than generating a burst of requests',async t=>{
 let now=Date.now();t.mock.method(Date,'now',()=>now);
 const f=await setup(t,{jobStatus:'QUEUED',getJob:()=>{throw new ApiError('Quá nhiều yêu cầu, đang chờ cập nhật',429);}});
 await f.change('Tài liệu nguồn (PDF)','pdf');await f.compact();await f.start();await f.tick();assert.equal(f.calls.reads.length,2);
 await f.tick();await f.tick();assert.equal(f.calls.reads.length,2);assert.match(f.text(),/Quá nhiều yêu cầu/);
 now+=31000;await f.tick();assert.equal(f.calls.reads.length,4);
});

const figureToggle=f=>f.view.root.findAllByType('button').find(b=>b.props['aria-label']==='Ưu tiên hình minh họa');
const graph={kind:'GRAPH',functions:[{expr:'x^2',label:'y = x²'}],xMin:-3,xMax:3,yMin:-1,yMax:9,caption:'Đồ thị y = x²'};
test('exam sets prefer figures by default and preserve previews and attachment through refresh and approval',async t=>{
 const f=await setup(t,{figure:graph});assert.equal(figureToggle(f).props['aria-checked'],true);
 await f.change('Tài liệu nguồn (PDF)','pdf');await f.compact();await f.start();
 assert.ok(f.calls.create.every(c=>c.input.preferFigures===true));
 assert.equal(f.view.root.findAllByType('figure').length,2);await f.remount();
 assert.equal(f.view.root.findAllByType('figure').length,2);assert.match(f.text(),/Đồ thị y = x²/);
 await f.click(f.button('Duyệt cả bộ'));assert.equal(f.calls.images[0].length,2);
 assert.deepEqual(f.calls.images[0][0].generatedQuestion.figure,graph);
 assert.match(f.text(),/Đã lưu 2 câu/);
});
test('figure preference can be turned off and stays off after refresh',async t=>{
 const f=await setup(t);await f.click(figureToggle(f));await f.remount();
 assert.equal(figureToggle(f).props['aria-checked'],false);
 await f.change('Tài liệu nguồn (PDF)','pdf');await f.compact();await f.start();
 assert.ok(f.calls.create.every(c=>c.input.preferFigures===false));
 assert.equal(f.view.root.findAllByType('figure').length,0);
});
test('old in-progress work keeps its original generation request when resuming',async t=>{
 const f=await setup(t,{createError:new ApiError('Đang đủ lượt tạo',429)});
 await f.change('Tài liệu nguồn (PDF)','pdf');await f.compact();await f.start();
 const saved=JSON.parse(f.store.get('estude:ai-exam-set:v1:teacher'));delete saved.preferFigures;
 f.store.set('estude:ai-exam-set:v1:teacher',JSON.stringify(saved));
 await f.remount();assert.equal(f.calls.create.length,4);
 assert.ok(f.calls.create.slice(2).every(c=>c.input.preferFigures===false));
});
test('image upload failures are reported without losing the approved set',async t=>{
 const f=await setup(t,{figure:graph,figureFailures:1});await f.change('Tài liệu nguồn (PDF)','pdf');await f.compact();await f.start();
 await f.click(f.button('Duyệt cả bộ'));assert.match(f.text(),/1 câu có hình chưa gắn được ảnh/);assert.match(f.text(),/Đã lưu 2 câu/);
});
