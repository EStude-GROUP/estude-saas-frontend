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
const course=(id,status,extra={})=>({id,status,displayName:'Toán - 10A1 - HK1',academicYearId:'year',termId:'term',primaryClassId:'class',subjectId:'subject',activeTeachers:[],activeStudentCount:0,...extra});

async function setup(t,{search='',rows=[course('c1','DRAFT')],total=rows.length,allRows,checkCourse,termRows,yearRows,teacherRows}={}){
 const replaced=[],pages=[],cancels=[],bulks=[],creates=[];
 const previousWindow=global.window;
 global.window={location:{search,pathname:'/admin/course-offerings'},history:{state:null,replaceState:(_s,_t,url)=>replaced.push(url)}};
 let confirm=null;
 const simple=tag=>function Fixture({children}){return React.createElement(tag,null,children);};
 const mocks={
  '@/components/ui/responsive-filter-toolbar':{defineToolbarFilter:f=>f,ResponsiveFilterToolbar:({search,filters,actions})=>React.createElement('div',null,search,filters.map(f=>React.createElement('div',{key:f.id,'data-filter':f.id},f.render(f.value,f.onChange,{inPopup:false,setValue(){},values:{}}))),actions)},
  '@/components/ui/subject-inactive-label':{SubjectInactiveLabel:()=>null},
  '@/components/ui/portal-link':{__esModule:true,default:simple('a')},'lucide-react':new Proxy({},{get:()=>()=>null}),
  './course-offering-editor':{CourseOfferingEditor:()=>null},'./course-offering-details':{CourseOfferingDetails:()=>null},
  './course-offering-import':{CourseOfferingImportModal:({open})=>open?React.createElement('section',{'aria-label':'import'}):null},
  './gradebook-policy-fields':{defaultGradePolicy:{regularColumns:2},validGradePolicy:()=>true,GradebookPolicyFields:()=>null},
  '@/components/ui/button':{Button:({children,permission,variant,size,...p})=>{void permission;void variant;void size;return React.createElement('button',p,children);}},
  '@/components/ui/modal':{Modal:({open,children,footer})=>open?React.createElement('section',null,children,footer):null},
  '@/components/ui/confirmation-dialog':{ConfirmationDialog:({open,children,onConfirm})=>{if(open)confirm=onConfirm;return open?React.createElement('dialog',null,children):null;}},
  '@/components/ui/debounced-search-input':{DebouncedSearchInput:({onSearch})=>React.createElement('input',{'aria-label':'search',onChange:e=>onSearch(e.target.value)})},
  '@/components/ui/form-control':{
   CustomSelect:({label,ariaLabel,options,onValueChange,value,disabled})=>React.createElement('select',{'aria-label':label??ariaLabel,value,disabled,onChange:e=>onValueChange(e.target.value)},options.map(o=>React.createElement('option',{key:o.value,value:o.value},o.label))),
   Input:({label,icon,...p})=>{void icon;return React.createElement('input',{'aria-label':label,...p});},
   Textarea:({label,...p})=>React.createElement('textarea',{'aria-label':label,...p}),
   Checkbox:p=>React.createElement('input',{type:'checkbox',...p}),
  },
  './workbook-tools':{ExportExcelButton:({path})=>React.createElement('button',{'data-export':path()}),WorkbookImportModal:({open,title})=>open?React.createElement('section',{'aria-label':title}):null},
  './course-offering-copy':{CourseOfferingCopyModal:({open})=>open?React.createElement('section',{'aria-label':'copy'}):null},
  '@/components/ui/data-table':Object.fromEntries(['Table','TableBody','TableCell','TableEmptyRow','TableHead','TableHeader','TableLoadingBarRow'].map(k=>[k,k==='TableEmptyRow'?({message})=>React.createElement('p',null,message):simple('div')])),
  '@/components/ui/table-scroll-area':{TableScrollArea:simple('div')},
  '@/components/ui/data-table-footer':{DataTableFooter:({totalItems})=>React.createElement('footer',null,`total:${totalItems}`)},
  '@/lib/assessment-api':{academicDataService:{getAcademicYears:async()=>yearRows??[{id:'year',name:'2026–2027',status:'ACTIVE',isActive:true}],getTerms:async()=>(termRows??[{id:'term',academicYearId:'year',name:'HK1',status:'ACTIVE'}]).map(row=>({isActive:true,...row})),getClasses:async()=>[{id:'class',academicYearId:'year',name:'10A1',isActive:true}],getSubjects:async()=>[{id:'subject',name:'Math',vietnameseName:'Toán',isActive:true}],getClassRoster:async()=>({students:[]}),getGradeLevels:async()=>[{id:'g11',name:'Khối 11',sortOrder:11}]}},
  '@/lib/auth-api':{ApiError:Error},'@/lib/account-directory':{loadAccountDirectory:async()=>teacherRows??[{id:'teacher',fullName:'Cô Lan',accountName:'GV001'}]},
  '@/lib/course-offering-api':{courseOfferingApi:{
   page:async(filter,offset,limit)=>{pages.push({filter,offset,limit});if(limit===1&&checkCourse)return checkCourse(filter);return{items:rows,total,offset,limit};},
   create:async input=>{creates.push(input);return course('created','DRAFT');},
   readiness:async()=>({dbPrepared:true}),members:async()=>({teachers:[],enrollments:[]}),
   cancelDraft:async(id,reason)=>{cancels.push({id,reason});},
   listAll:async()=>allRows??rows,
   bulkStatus:async(action,ids)=>{bulks.push({action,ids});return{changedCount:ids.length-1,skippedCount:0,errors:[{courseId:ids[0],name:'Môn lỗi',message:'Cần phân công giáo viên chính'}]};},
  },maxBulkCourses:2,courseExportPath:filter=>`export:${filter.classId??''}`},
 };
 const {CourseOfferingPanel}=load('components/admin/course-offering-panel.tsx',mocks);
 let ui;await act(async()=>{ui=create(React.createElement(CourseOfferingPanel));await flush();});
 t.after(async()=>{await act(async()=>ui.unmount());global.window=previousWindow;});
 const select=label=>ui.root.findByProps({'aria-label':label});
 const change=async(node,value)=>act(async()=>{node.props.onChange({target:{value}});await flush();});
 const fillCreate=async()=>{
  await change(select('Năm học'),'year');
  await change(select('Học kỳ'),'term');
  await change(select('Lớp'),'class');
  await change(select('Môn học'),'subject');
 };
 return{ui,pages,cancels,bulks,creates,replaced,select,change,fillCreate,confirm:()=>confirm,click:async node=>act(async()=>{node.props.onClick();await flush();})};
}

test('lists courses from the server page with URL filters and sends every filter to the API',async t=>{
 const {ui,pages,replaced,select,change}=await setup(t,{search:'?academicYearId=year&classId=class&status=OPEN',total:345});
 assert.equal(pages.length,1,'the list must wait for URL filters before the first request');
 assert.deepEqual({year:pages[0].filter.academicYearId,cls:pages[0].filter.classId,status:pages[0].filter.status},{year:'year',cls:'class',status:'OPEN'});
 assert.match(text(ui.toJSON()),/total:345/);
 await change(select('Lọc theo khối'),'g11');
 await change(select('Lọc theo môn học'),'subject');
 await change(select('Lọc theo giáo viên'),'teacher');
 await change(select('Lọc theo phân công'),'NO_PRIMARY');
 await change(select('Lọc theo trạng thái'),'CANCELLED');
 await change(ui.root.findByProps({'aria-label':'search'}),'lan');
 const last=pages.at(-1).filter;
 assert.equal(last.gradeLevelId,'g11');
 assert.deepEqual({s:last.subjectId,t:last.teacherId,np:last.noPrimaryTeacher,c:last.cancelled,st:last.status,q:last.search},{s:'subject',t:'teacher',np:true,c:true,st:'',q:'lan'});
 assert.equal(pages.at(-1).offset,0);
 assert.ok(replaced.at(-1).startsWith('/admin/course-offerings?academicYearId=year'));
});

test('a draft can be cancelled with a reason and the list reloads; open courses cannot',async t=>{
 const {ui,pages,cancels,click,confirm}=await setup(t,{rows:[course('d','DRAFT'),course('o','OPEN')]});
 const cancelButtons=ui.root.findAll(n=>n.type==='button'&&typeof n.props['aria-label']==='string'&&n.props['aria-label'].startsWith('Hủy bản nháp'));
 assert.equal(cancelButtons.length,1);
 await click(cancelButtons[0]);
 const reason=ui.root.findByProps({'aria-label':'Lý do (không bắt buộc)'});
 await act(async()=>{reason.props.onChange({target:{value:'  Tạo nhầm '}});await flush();});
 const before=pages.length;
 await act(async()=>{confirm()();await flush();});
 assert.deepEqual(cancels,[{id:'d',reason:'Tạo nhầm'}]);
 assert.ok(pages.length>before,'list must reload after cancelling');
 assert.match(text(ui.toJSON()),/Đã hủy môn học bản nháp/);
});

test('cancelled drafts are labelled as cancelled and import opens from the toolbar',async t=>{
 const {ui,click}=await setup(t,{rows:[course('x','ARCHIVED',{cancelled:true})]});
 assert.match(text(ui.toJSON()),/Đã hủy/);
 await click(ui.root.findAll(n=>n.type==='button'&&n.children.includes('Import Excel'))[0]);
 assert.ok(ui.root.findByProps({'aria-label':'import'}));
});

test('selecting all matching courses opens the drafts in batches and reports the ones that failed',async t=>{
 const all=[course('d1','DRAFT'),course('d2','DRAFT'),course('d3','DRAFT'),course('o','OPEN'),course('z','CLOSED')];
 const {ui,bulks,select,click,confirm}=await setup(t,{rows:[all[0],all[4]],total:5,allRows:all});
 assert.equal(select('Chọn tất cả môn trên trang này').props.checked,false);
 await act(async()=>{select('Chọn tất cả môn trên trang này').props.onChange();await flush();});
 assert.match(text(ui.toJSON()),/Đã chọn 1 môn/,'closed courses cannot be selected');
 const named=label=>ui.root.findAll(n=>n.type==='button'&&text({children:n.children}).includes(label))[0];
 await click(named('Chọn tất cả theo bộ lọc'));
 assert.match(text(ui.toJSON()),/Đã chọn 4 môn/);
 await click(named('Bắt đầu giảng dạy (3)'));
 assert.equal(bulks.length,0,'nothing changes before confirming');
 await act(async()=>{confirm()();await flush();});
 assert.deepEqual(bulks,[{action:'open',ids:['d1','d2']},{action:'open',ids:['d3']}]);
 assert.match(text(ui.toJSON()),/Đã bắt đầu giảng dạy 1 môn học/);
 assert.match(text(ui.toJSON()),/Cần phân công giáo viên chính/);
 assert.doesNotMatch(text(ui.toJSON()),/Đã chọn/);
});

test('creation hides completed and inactive years while historical filters retain old years',async t=>{
 const page=await setup(t,{yearRows:[
  {id:'year',name:'2026–2027',status:'ACTIVE',isActive:true},
  {id:'future',name:'2027–2028',status:'UPCOMING',isActive:true},
  {id:'old',name:'2025–2026',status:'COMPLETED',isActive:true},
  {id:'inactive',name:'2024–2025',status:'ACTIVE',isActive:false},
  {id:'deleted',name:'Đã xóa',status:'ACTIVE',isActive:true,deletedAt:'2026-01-01'},
 ]});
 const open=page.ui.root.findAllByType('button').find(node=>text(node)==='Thêm môn cho lớp');
 await page.click(open);
 const values=label=>page.select(label).findAllByType('option').map(option=>option.props.value);
 assert.deepEqual(values('Năm học'),['','year','future']);
 assert.ok(values('Lọc theo năm học').includes('old'));
 assert.equal(page.select('Năm học').props.value,'');
 await page.change(page.select('Năm học'),'old');
 assert.equal(page.select('Năm học').props.value,'','an unavailable year must not remain selected');
 assert.equal(page.ui.root.findAllByType('button').find(node=>node.props.form==='course-offering-create-form').props.disabled,true);
});

test('creation only offers active and upcoming semesters in the selected year',async t=>{
 const page=await setup(t,{termRows:[
  {id:'term',academicYearId:'year',name:'HK1',status:'ACTIVE'},
  {id:'next',academicYearId:'year',name:'HK2',status:'UPCOMING'},
  {id:'completed',academicYearId:'year',name:'Đã kết thúc',status:'COMPLETED'},
  {id:'locked',academicYearId:'year',name:'Đã khóa',status:'LOCKED'},
  {id:'inactive',academicYearId:'year',name:'Không hoạt động',status:'ACTIVE',isActive:false},
 ]});
 await page.click(page.ui.root.findAllByType('button').find(node=>text(node)==='Thêm môn cho lớp'));
 await page.change(page.select('Năm học'),'year');
 assert.deepEqual(page.select('Học kỳ').findAllByType('option').map(option=>option.props.value),['','term','next']);
});

test('new course creation starts blank and resets prior selections when reopened',async t=>{
 const page=await setup(t,{search:'?academicYearId=year&classId=class&subjectId=subject',checkCourse:()=>({items:[],total:0})});
 const button=label=>page.ui.root.findAllByType('button').find(node=>text(node)===label);
 await page.click(button('Thêm môn cho lớp'));
 for(const label of ['Năm học','Học kỳ','Lớp','Môn học','Giáo viên'])assert.equal(page.select(label).props.value,'',label);
 assert.equal(page.select('Học kỳ').props.disabled,true);
 assert.equal(page.select('Lớp').props.disabled,true);
 assert.equal(page.pages.filter(call=>call.limit===1).length,0,'opening a blank form must not check an arbitrary course');
 assert.doesNotMatch(text(page.ui.toJSON()),/Không thể thêm trùng|Đang kiểm tra môn học/);
 await page.fillCreate();
 await page.change(page.select('Giáo viên'),'teacher');
 await page.click(button('Hủy'));
 await page.click(button('Thêm môn cho lớp'));
 for(const label of ['Năm học','Học kỳ','Lớp','Môn học','Giáo viên'])assert.equal(page.select(label).props.value,'',label);
 assert.equal(page.ui.root.findAllByType('input').find(node=>node.props.maxLength===120).props.value,'');
 assert.deepEqual(page.creates,[]);
});

test('creates a course only with the selections explicitly made in the blank form',async t=>{
 const page=await setup(t,{checkCourse:()=>({items:[],total:0})});
 const button=label=>page.ui.root.findAllByType('button').find(node=>text(node)===label);
 await page.click(button('Thêm môn cho lớp'));
 await page.fillCreate();
 await page.change(page.select('Giáo viên'),'teacher');
 await act(async()=>{await page.ui.root.findByProps({id:'course-offering-create-form'}).props.onSubmit({preventDefault(){}});await flush();});
 assert.deepEqual(page.creates,[{termId:'term',primaryClassId:'class',subjectId:'subject',displayNameOverride:'',teachers:[{teacherId:'teacher',role:'PRIMARY_TEACHER'}]}]);
});

test('changing the year clears dependent choices and never selects replacements',async t=>{
 const page=await setup(t,{checkCourse:()=>({items:[],total:0})});
 const button=label=>page.ui.root.findAllByType('button').find(node=>text(node)===label);
 await page.click(button('Thêm môn cho lớp'));
 await page.fillCreate();
 await page.change(page.select('Giáo viên'),'teacher');
 await page.change(page.select('Năm học'),'');
 for(const label of ['Năm học','Học kỳ','Lớp','Giáo viên'])assert.equal(page.select(label).props.value,'',label);
 assert.equal(page.ui.root.findAllByType('button').find(node=>node.props.form==='course-offering-create-form').props.disabled,true);
});

test('checks the exact class/subject/term before enabling create and names the assigned teacher',async t=>{
 let finish;
 const page=await setup(t,{checkCourse:()=>new Promise(resolve=>{finish=resolve;})});
 const button=label=>page.ui.root.findAllByType('button').find(node=>text(node).includes(label));
 await page.click(button('Thêm môn cho lớp'));
 await page.fillCreate();
 const submit=()=>page.ui.root.findAllByType('button').find(node=>node.props.form==='course-offering-create-form');
 assert.equal(submit().props.disabled,true);
 assert.match(text(page.ui.toJSON()),/Đang kiểm tra môn học và phân công/);
 await act(async()=>{await page.ui.root.findByProps({id:'course-offering-create-form'}).props.onSubmit({preventDefault(){}});await flush();});
 assert.deepEqual(page.creates,[]);
 await act(async()=>{finish({items:[course('existing','OPEN',{activeTeachers:[{teacherId:'teacher',role:'PRIMARY_TEACHER'}]})],total:1});await flush();});
 assert.match(text(page.ui.toJSON()),/Giáo viên Cô Lan đã được gán dạy môn Toán của lớp 10A1 trong HK1/);
 assert.equal(submit().props.disabled,true);
 assert.equal(page.select('Giáo viên').props.disabled,true);
 assert.equal(page.select('Giáo viên').props.value,'','the duplicate teacher must not fill the new assignment');
});

test('a failed duplicate check blocks creation until a successful retry',async t=>{
 let fail=true;
 const page=await setup(t,{checkCourse:()=>{if(fail)throw Error('offline');return{items:[],total:0};}});
 const button=label=>page.ui.root.findAllByType('button').find(node=>text(node).includes(label));
 await page.click(button('Thêm môn cho lớp'));
 await page.fillCreate();
 const submit=()=>page.ui.root.findAllByType('button').find(node=>node.props.form==='course-offering-create-form');
 assert.equal(submit().props.disabled,true);
 assert.match(text(page.ui.toJSON()),/Không thể kiểm tra môn học đã có/);
 fail=false;
 await page.click(button('Thử lại'));
 assert.equal(submit().props.disabled,false);
});

test('changing semester invalidates prior checks and stale responses cannot permit duplicates',async t=>{
 let finishFirst,finishSecond;
 const page=await setup(t,{termRows:[{id:'term',academicYearId:'year',name:'HK1',status:'ACTIVE'},{id:'term2',academicYearId:'year',name:'HK2',status:'UPCOMING'}],checkCourse:filter=>new Promise(resolve=>{if(filter.termId==='term')finishFirst=resolve;else finishSecond=resolve;})});
 const open=page.ui.root.findAllByType('button').find(node=>text(node).includes('Thêm môn cho lớp'));
 await page.click(open);
 await page.fillCreate();
 await page.change(page.select('Học kỳ'),'term2');
 const submit=()=>page.ui.root.findAllByType('button').find(node=>node.props.form==='course-offering-create-form');
 await act(async()=>{finishFirst({items:[],total:0});await flush();});
 assert.equal(submit().props.disabled,true);
 await act(async()=>{finishSecond({items:[],total:0});await flush();});
 assert.equal(submit().props.disabled,false,'the same class/subject can be created in a different semester');
 const checked=page.pages.filter(call=>call.limit===1).at(-1).filter;
 assert.deepEqual(checked,{termId:'term2',classId:'class',subjectId:'subject'});
});


test('new course hides grade controls and distinguishes teachers with the same name by code',async t=>{
 const page=await setup(t,{rows:[],total:0,teacherRows:[{id:'teacher',fullName:'Nguyễn An',accountName:'GV001'},{id:'teacher2',fullName:'Nguyễn An',accountName:'GV002'}]});
 await page.click(page.ui.root.findAllByType('button').find(b=>text(b.children).includes('Thêm môn cho lớp')));
 await page.fillCreate();
 const options=page.select('Giáo viên').findAllByType('option').map(o=>({value:o.props.value,label:text(o.children)}));
 assert.deepEqual(options.slice(1),[{value:'teacher',label:'Nguyễn An · GV001'},{value:'teacher2',label:'Nguyễn An · GV002'}]);
 assert.equal(page.ui.root.findAllByProps({'aria-label':'Cấu hình sổ điểm'}).length,0);
 await page.change(page.select('Giáo viên'),'teacher2');
 await act(async()=>{page.ui.root.findByType('form').props.onSubmit({preventDefault(){}});await flush();});
 assert.equal(page.creates[0].teachers[0].teacherId,'teacher2');
 assert.equal(Object.hasOwn(page.creates[0],'gradebook'),false);
});
