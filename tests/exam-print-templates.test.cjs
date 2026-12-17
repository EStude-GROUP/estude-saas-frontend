require('./helpers/register-ui.cjs');
const {test}=require('node:test');const assert=require('node:assert/strict');
const React=require('react'),{create,act}=require('react-test-renderer');
const {renderToStaticMarkup}=require('react-dom/server');
const fs=require('node:fs'),path=require('node:path'),Module=require('node:module'),ts=require('typescript');
global.IS_REACT_ACT_ENVIRONMENT=true;
const {defaultExamPrintConfig,examPrintMeta,validExamPrintConfig}=require('../lib/exam-print-templates.ts');
const {ExamPaper}=require('../components/assessment/exam-paper.tsx');
const flush=async()=>{for(let i=0;i<4;i++)await new Promise(setImmediate);};
const text=v=>typeof v==='string'?v:Array.isArray(v)?v.map(text).join(''):v?.children?text(v.children):React.isValidElement(v)?text(v.props.children):'';
const template=(id,name,isDefault=false)=>({id,name,isDefault,config:{...defaultExamPrintConfig},revision:1});

test('template resolves current/custom/hidden schools and uses the tenant timezone at date boundaries',()=>{
 const exam={title:'Giữa kỳ',subjectName:'Toán',minutes:45,startsAt:'2026-12-16T18:30:00Z'};
 const config={...defaultExamPrintConfig,timeMode:'EXAM'};
 const meta=examPrintMeta(config,exam,'Trường hiện tại','Asia/Ho_Chi_Minh');
 assert.equal(meta.schoolName,'Trường hiện tại');assert.equal(meta.title,'Giữa kỳ');assert.equal(meta.examDate,'17/12/2026');assert.equal(meta.examTime,'01:30');assert.equal(meta.minutes,45);
 const hidden=examPrintMeta({...config,schoolMode:'HIDDEN',dateMode:'HIDDEN',timeMode:'HIDDEN'},exam,'Tên không được lộ');
 assert.equal(hidden.schoolName,'');assert.equal(hidden.examDate,'');assert.equal(hidden.examTime,'');
 const custom=examPrintMeta({...config,schoolMode:'CUSTOM',customSchoolName:'Trường riêng',title:'Tên mẫu',dateMode:'CUSTOM',customDate:'2027-01-03',timeMode:'CUSTOM',customTime:'07:15',durationMinutes:60},exam,'Bỏ qua');
 assert.equal(custom.schoolName,'Trường riêng');assert.equal(custom.examDate,'03/01/2027');assert.equal(custom.examTime,'07:15');assert.equal(custom.minutes,60);assert.equal(custom.title,'Tên mẫu');assert.equal(exam.minutes,45);
});
test('empty school removes its column, rather than replacing it with a fallback label',()=>{
 const meta=examPrintMeta({...defaultExamPrintConfig,schoolMode:'HIDDEN',showCandidateInfo:false,showCode:false,showQuestionCount:false,footerText:''},{title:'Giữa kỳ',subjectName:'Toán',minutes:45},'Trường bị ẩn');
 const markup=renderToStaticMarkup(React.createElement(ExamPaper,{versions:[{code:'101',parts:[]}],meta,showKey:false,showSheet:false}));
 assert.doesNotMatch(markup,/Trường bị ẩn|Đề kiểm tra|Họ và tên|Mã đề|Đề có|Thí sinh không được/);assert.match(markup,/grid-cols-1/);
});
test('config validation rejects impossible dates, times, missing custom schools, and out-of-range values',()=>{
 assert.equal(validExamPrintConfig(defaultExamPrintConfig),true);
 for(const change of [{dateMode:'CUSTOM',customDate:'2026-02-30'},{dateMode:'CUSTOM',customDate:''},{timeMode:'CUSTOM',customTime:'24:00'},{schoolMode:'CUSTOM',customSchoolName:''},{fontSize:15},{durationMinutes:-1},{durationMinutes:1.5}])assert.equal(validExamPrintConfig({...defaultExamPrintConfig,...change}),false,JSON.stringify(change));
});

async function render(t,{denied=false,fail=false}={}){
 const oldWindow=global.window;global.window={addEventListener(){},removeEventListener(){}};
 let rows=[template('general','Mẫu đề chung',true),template('mid','Giữa kỳ')];const writes=[];
 const filename=path.resolve('components/admin/exam-print-templates-panel.tsx'),loaded=new Module(filename,module);loaded.filename=filename;loaded.paths=Module._nodeModulePaths(path.dirname(filename));const original=loaded.require.bind(loaded);
 const service={
 list:async()=>structuredClone(rows),
 create:async input=>{writes.push({create:input});if(fail)throw Error('Không lưu được');const row={...structuredClone(input),id:'new',revision:1};rows.push(row);return row;},
 update:async(id,input)=>{writes.push({id,input});if(fail)throw Error('Mẫu đề vừa thay đổi');const row={...structuredClone(input),id,revision:input.revision+1};if(input.isDefault)rows=rows.map(r=>({...r,isDefault:false}));rows=rows.map(r=>r.id===id?row:r);return row;},
 remove:async(id,revision)=>{writes.push({remove:id,revision});rows=rows.filter(r=>r.id!==id);},
 };
 const mocks={
 '@/lib/exam-print-templates':{...require('../lib/exam-print-templates.ts'),examPrintTemplateService:service},
 '@/context/permissions-context':{usePermissions:()=>({can:()=>!denied})},
 '@/context/tenant-context':{useTenant:()=>({name:'Trường mẫu',branding:{displayName:'Trường mẫu'}})},
 '@/components/ui/action-notification':{useActionNotification:()=>({notify(){}})},
 './exam-print-template-preview':{ExamPrintTemplatePreview:()=>null},
 './exam-print-config-fields':{ExamPrintConfigFields:({value,onChange,disabled})=>React.createElement('section',{'data-config':true,value,onChange,disabled})},
 '@/components/ui/button':{Button:({children,permission,variant,size,...props})=>React.createElement('button',props,children)},
 '@/components/ui/form-control':{Input:({label,hint,icon,...props})=>React.createElement('input',{'aria-label':label,...props}),Checkbox:props=>React.createElement('input',{type:'checkbox',...props})},
 '@/components/ui/confirmation-dialog':{ConfirmationDialog:({open,title,onConfirm,onClose})=>open?React.createElement('dialog',{'aria-label':title},React.createElement('button',{onClick:onConfirm},'Đồng ý'),React.createElement('button',{onClick:onClose},'Hủy')):null},
 };
 loaded.require=id=>Object.hasOwn(mocks,id)?mocks[id]:original(id);
 loaded._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);
 let view;await act(async()=>{view=create(React.createElement(loaded.exports.ExamPrintTemplatesPanel));await flush();});
 t.after(async()=>{await act(async()=>view.unmount());global.window=oldWindow;});
 const button=label=>view.root.findAllByType('button').find(b=>text(b.props.children)===label);
 const click=async label=>act(async()=>{button(label).props.onClick();await flush();});
 const change=async value=>act(async()=>{view.root.findByProps({'aria-label':'Tên mẫu đề'}).props.onChange({target:{value}});await flush();});
 const config=()=>view.root.findByProps({'data-config':true});
 const submit=async()=>act(async()=>{await view.root.findByType('form').props.onSubmit({preventDefault(){}});await flush();});
 return{view,writes,button,click,change,config,submit};
}
test('Admin can create a named template with hidden school, custom date, and a live default config',async t=>{
 const f=await render(t);assert.equal(f.config().props.value.schoolMode,'CURRENT');
 await f.click('Thêm mẫu đề');await f.change('Mẫu thi thử');
 await act(async()=>f.config().props.onChange({...f.config().props.value,schoolMode:'HIDDEN',dateMode:'CUSTOM',customDate:'2026-12-20'}));
 await f.submit();assert.equal(f.writes.length,1);assert.equal(f.writes[0].create.config.schoolMode,'HIDDEN');assert.equal(f.writes[0].create.config.customDate,'2026-12-20');assert.equal(f.writes[0].create.revision,0);assert.ok(f.writes[0].create.config.sections.length>0);
});
test('unsaved edits require explicit discard and failures preserve edits with their revision',async t=>{
 const f=await render(t,{fail:true});await f.change('Tên mới');await f.click('Thêm mẫu đề');assert.equal(f.writes.length,0);assert.ok(f.view.root.findByProps({'aria-label':'Bỏ thay đổi chưa lưu?'}));await f.click('Hủy');
 await f.submit();assert.equal(f.writes[0].input.revision,1);assert.equal(f.view.root.findByProps({'aria-label':'Tên mẫu đề'}).props.value,'Tên mới');assert.match(text(f.view.toJSON()),/Mẫu đề vừa thay đổi/);
});
test('default template cannot be deleted and a duplicate starts as a new nondefault record',async t=>{
 const f=await render(t);assert.equal(f.button('Xóa').props.disabled,true);await f.click('Nhân bản');assert.equal(f.view.root.findByProps({'aria-label':'Tên mẫu đề'}).props.value,'Mẫu đề chung (bản sao)');await f.submit();assert.equal(f.writes[0].create.isDefault,false);assert.equal(f.writes[0].create.revision,0);assert.ok(f.writes[0].create.config.sections.length>0);
});
test('read-only administrators cannot submit modifications even if the handler is invoked',async t=>{
 const f=await render(t,{denied:true});assert.equal(f.config().props.disabled,true);await f.change('Tên khác');await f.submit();assert.deepEqual(f.writes,[]);
});


async function renderPrint(t){
 const oldDocument=global.document,oldWindow=global.window;let printCalls=0;
 global.document={fonts:{ready:Promise.resolve()},querySelectorAll:()=>[]};global.window={print:()=>printCalls++};
 const filename=path.resolve('components/assessment/exam-print-page.tsx'),loaded=new Module(filename,module);loaded.filename=filename;loaded.paths=Module._nodeModulePaths(path.dirname(filename));const original=loaded.require.bind(loaded);
 const mocks={
 '@/context/tenant-context':{useTenant:()=>({name:'Trường mẫu',branding:{displayName:'Trường mẫu',timezone:'Asia/Ho_Chi_Minh'}})},
 '@/lib/exam-print-templates':{...require('../lib/exam-print-templates.ts'),examPrintTemplateService:{list:()=>{throw Error('Print must not request a template')}}},
 '@/lib/assessment-api':{examService:{getExamById:async()=>({title:'Đề gốc',subjectName:'Mathematics',settings:{startsAt:'2026-12-16T18:30:00Z',durationMinutes:45},questions:[{questionId:'q',order:0,points:10,type:'ESSAY',content:'Câu tự luận',options:[],correctOptionIds:[]}]})}},
 '@/components/assessment/assessment-shell':{AssessmentShell:({children})=>React.createElement('main',null,children),LoadingPanel:()=>null,ErrorPanel:({message})=>React.createElement('p',null,message)},
 '@/components/ui/date-input':{DateInput:({label,...props})=>React.createElement('input',{'aria-label':label,...props})},
 '@/components/assessment/exam-paper':{ExamPaper:props=>React.createElement('article',{'data-paper':true,...props})},
 '@/components/ui/button':{Button:({children,permission,variant,size,...props})=>React.createElement('button',props,children)},
 '@/components/ui/form-control':{CustomSelect:({label,value,options,onValueChange})=>React.createElement('select',{'aria-label':label,value,onChange:e=>onValueChange(e.target.value)},options.map(o=>React.createElement('option',{key:o.value,value:o.value},o.label))),Input:({label,...props})=>React.createElement('input',{'aria-label':label,...props}),Textarea:({label,...props})=>React.createElement('textarea',{'aria-label':label,...props})},
 };
 loaded.require=id=>Object.hasOwn(mocks,id)?mocks[id]:original(id);loaded._compile(ts.transpileModule(fs.readFileSync(filename,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,jsx:ts.JsxEmit.ReactJSX,esModuleInterop:true}}).outputText,filename);
 let view;await act(async()=>{view=create(React.createElement(loaded.exports.ExamPrintPage,{examId:'exam'}));await flush();});t.after(async()=>{await act(async()=>view.unmount());global.document=oldDocument;global.window=oldWindow;});
 const button=label=>view.root.findAllByType('button').find(b=>text(b.props.children)===label);
 return{view,paper:()=>view.root.findByProps({'data-paper':true}),button,printCalls:()=>printCalls,toggle:async label=>act(async()=>{button(label).props.onClick();await flush();}),change:async(label,value)=>act(async()=>{view.root.findByProps({'aria-label':label}).props.onChange({target:{value}});await flush();})};
}
test('teacher print has direct optional fields and no template request or selector',async t=>{
 const f=await renderPrint(t);assert.equal(f.paper().props.meta.schoolName,'Trường mẫu');assert.equal(f.paper().props.meta.examDate,'');assert.equal(f.paper().props.meta.minutes,45);
 assert.doesNotMatch(text(f.view.toJSON()),/Mẫu đề của trường|Chỉnh thông tin bản in/);
 for(const label of ['Tên trường','Môn học','Loại kiểm tra','Thời lượng','Mã đề','Thông tin HS','Số câu / điểm'])await f.toggle(label);
 const meta=f.paper().props.meta;assert.equal(meta.schoolName,'');assert.equal(meta.showTitle,false);assert.equal(meta.showSubject,false);assert.equal(meta.showDuration,false);assert.equal(meta.showCode,false);assert.equal(meta.showCandidateInfo,false);assert.equal(meta.showQuestionCount,false);
 await f.toggle('Tên trường');assert.equal(f.paper().props.meta.schoolName,'Trường mẫu');
});
test('optional dates inherit the exam in the tenant timezone and local changes update the preview',async t=>{
 const f=await renderPrint(t);await f.toggle('Ngày kiểm tra');await f.toggle('Giờ bắt đầu');
 assert.equal(f.paper().props.meta.examDate,'17/12/2026');assert.equal(f.paper().props.meta.examTime,'01:30');
 await f.change('Ngày kiểm tra trên đề','2027-01-02');await f.change('Thời gian làm bài (phút)',90);await f.change('Loại kiểm tra / tiêu đề','KIỂM TRA 30 PHÚT');await f.change('Mã đề bắt đầu',301);await f.change('Số phiên bản đề','2');
 assert.equal(f.paper().props.meta.examDate,'02/01/2027');assert.equal(f.paper().props.meta.minutes,90);assert.equal(f.paper().props.meta.title,'KIỂM TRA 30 PHÚT');assert.deepEqual(f.paper().props.versions.map(v=>v.code),['301','302']);
 await f.toggle('Kèm đáp án và hướng dẫn giải');assert.equal(f.paper().props.showKey,false);await f.toggle('Kèm phiếu trả lời');assert.equal(f.paper().props.showSheet,false);
 await f.toggle('Ngày kiểm tra');assert.equal(f.paper().props.meta.examDate,'');
});
test('invalid print inputs block printing while hidden fields do not block the paper',async t=>{
 const f=await renderPrint(t);await f.change('Thời gian làm bài (phút)',-1);assert.equal(f.button('In đề / Lưu PDF').props.disabled,true);
 await f.toggle('Thời lượng');assert.equal(f.button('In đề / Lưu PDF').props.disabled,false);
 await f.toggle('In đề / Lưu PDF');assert.equal(f.printCalls(),1);
});
