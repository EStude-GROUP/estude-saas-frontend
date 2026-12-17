require('./helpers/register-ui.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const React=require('react');
const {renderToStaticMarkup}=require('react-dom/server');
const {ExamPaper}=require('../components/assessment/exam-paper.tsx');
const {paintQuestionCard}=require('../lib/question-image.ts');
const {isLegacyQuestionCard,prepareQuestionImageForPrint}=require('../lib/print-question-image.ts');

test('paper uses school and exam metadata without claiming every exam is a THPT graduation paper',()=>{
 const markup=renderToStaticMarkup(React.createElement(ExamPaper,{versions:[{code:'101',parts:[{part:1,title:'PHẦN I',instruction:'Chọn một đáp án',questions:[{id:'q',type:'SINGLE_CHOICE',content:'Câu mẫu',options:[{id:'a',label:'A',text:'4'}],correctOptionIds:['a'],points:2,imageEnabled:true,imageUrl:'https://fixture/image.png'}]}]}],meta:{title:'Kiểm tra giữa học kỳ I',subjectName:'Toán học',minutes:45,schoolName:'Trường THPT Mẫu'},showKey:false,showSheet:false}));
 assert.match(markup,/Trường THPT Mẫu/);assert.match(markup,/Kiểm tra giữa học kỳ I/);assert.match(markup,/Lớp:/);assert.match(markup,/Mã đề: <!-- -->101|Mã đề: 101/);assert.doesNotMatch(markup,/thi tốt nghiệp THPT/);assert.match(markup,/class="print-question-image"/);
});
test('new question images have white paper and serif text with no app label or decorative sidebar',()=>{
 const fills=[],words=[],fonts=[];
 const ctx={measureText:value=>({width:value.length*16}),fillRect:(...r)=>fills.push({color:ctx.fillStyle,rect:r}),fillText:(...args)=>words.push(args)};
 Object.defineProperty(ctx,'font',{set:value=>fonts.push(value)});
 const canvas={getContext:()=>ctx};
 assert.equal(paintQuestionCard(canvas,'Nội dung câu hỏi mẫu'),true);
 assert.equal(canvas.width,1200);assert.ok(canvas.height<420);
 assert.equal(fills[0].color,'#ffffff');assert.equal(fills.some(f=>f.rect[2]===14),false);
 assert.equal(words.some(w=>w[0].includes('EStude')),false);assert.equal(words[0][0],'Nội dung câu hỏi mẫu');assert.ok(fonts.every(font=>font.includes('Times New Roman')));
});
test('only the exact legacy card framing is recognized; ordinary uploaded images remain untouched',()=>{
 const pixels=(x,y)=>x===5?[29,78,216,255]:[248,250,252,255];
 assert.equal(isLegacyQuestionCard(1200,800,pixels),true);
 assert.equal(isLegacyQuestionCard(800,800,pixels),false);
 assert.equal(isLegacyQuestionCard(1200,800,()=>[255,255,255,255]),false);
 assert.equal(isLegacyQuestionCard(1200,800,(x,y)=>x===5&&y===792?[255,255,255,255]:pixels(x,y)),false);
});
test('legacy print cleanup crops only the known decoration and leaves the stored source unchanged',async t=>{
 const oldImage=global.Image,oldDocument=global.document;
 t.after(()=>{global.Image=oldImage;global.document=oldDocument;});
 global.Image=class{naturalWidth=1200;naturalHeight=800;async decode(){}};
 const pixels=new Uint8ClampedArray(1200*800*4);
 for(const [x,y,rgb] of [[5,8,[29,78,216]],[5,400,[29,78,216]],[5,792,[29,78,216]],[40,40,[248,250,252]],[1160,40,[248,250,252]]])pixels.set([...rgb,255],(y*1200+x)*4);
 let creations=0,draw;
 const ctx={drawImage(){},getImageData:()=>({data:pixels}),putImageData(){}};
 global.document={createElement:()=>++creations===1?{getContext:()=>ctx}:{getContext:()=>({drawImage:(...args)=>draw=args}),toDataURL:()=> 'data:image/png;base64,clean'}};
 assert.equal(await prepareQuestionImageForPrint('https://fixture/original.png'),'data:image/png;base64,clean');
 assert.deepEqual(draw.slice(1),[40,128,1120,652,0,0,1120,652]);
 global.Image=class{async decode(){throw Error('CORS blocked');}};
 assert.equal(await prepareQuestionImageForPrint('https://fixture/photo.png'),'https://fixture/photo.png');
});
