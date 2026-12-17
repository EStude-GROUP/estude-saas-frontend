const {test}=require('node:test');
const assert=require('node:assert/strict');
const {loadTypeScript}=require('./helpers/load-typescript.cjs');

test('approved drawings render and upload to the matching bank questions; failures do not skip later images',async()=>{
 const rendered=[],uploaded=[];
 const {attachFigureImages}=loadTypeScript('lib/ai-question-figures.ts',name=>{
  if(name==='@/lib/question-image')return{renderQuestionImage:async(content,figure)=>{rendered.push({content,figure});return new Blob([content],{type:'image/png'});}};
  if(name==='@/lib/assessment-api')return{questionBankService:{uploadQuestionImage:async(id,blob)=>{uploaded.push({id,text:await blob.text()});if(id==='bank-failed')throw Error('upload unavailable');}}};
  throw Error(name);
 });
 const figure={kind:'GRAPH',functions:[{expr:'x^2'}]};
 const item=(id,f)=>({generatedQuestion:{id:`generated-${id}`,content:`Câu ${id}`,figure:f},question:{id:`bank-${id}`}});
 assert.equal(await attachFigureImages([item('text'),item('none',{kind:'NONE'}),item('failed',figure),item('good',figure)]),1);
 assert.deepEqual(rendered,[{content:'Câu failed',figure},{content:'Câu good',figure}]);
 assert.deepEqual(uploaded,[{id:'bank-failed',text:'Câu failed'},{id:'bank-good',text:'Câu good'}]);
});


test('reopening an exam-set job in the question workspace retains its figure preference in drafts',()=>{
 const {normalizeAiQuestionForm,aiQuestionWorkspaceSnapshot}=loadTypeScript('lib/ai-question-workspace.ts');
 const form={materialId:'pdf',subjectId:'math',questionType:'SINGLE_CHOICE',difficulty:'MEDIUM',quantity:5,includeExplanation:true,preferFigures:true};
 assert.equal(normalizeAiQuestionForm(form).preferFigures,true);
 assert.equal(JSON.parse(aiQuestionWorkspaceSnapshot({form,questionIds:[],edits:[]})).form.preferFigures,true);
 const plain={...form};delete plain.preferFigures;
 assert.equal(aiQuestionWorkspaceSnapshot({form:{...form,preferFigures:false},questionIds:[],edits:[]}),aiQuestionWorkspaceSnapshot({form:plain,questionIds:[],edits:[]}));
});
