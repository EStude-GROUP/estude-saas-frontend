require('./helpers/register-ui.cjs');
const {test}=require('node:test'),assert=require('node:assert/strict');
const {EXAM_TEMPLATE_PRESETS,presetConfig}=require('../lib/exam-template-presets.ts');
const {templateSampleVersions}=require('../lib/exam-template-sample.ts');
const {defaultExamPrintConfig,validExamPrintConfig}=require('../lib/exam-print-templates.ts');

test('every seeded format has a complete realistic preview with its configured question counts and ten points',()=>{
 assert.equal(EXAM_TEMPLATE_PRESETS.length,16);
 for(const p of EXAM_TEMPLATE_PRESETS){
  const config={...defaultExamPrintConfig,subjectName:p.subjectName,structureCode:p.code,structureNote:p.note,durationMinutes:p.minutes,sections:p.sections};assert.equal(validExamPrintConfig(config),true,p.code);
  const parts=templateSampleVersions(config)[0].parts;
  assert.deepEqual(parts.map(x=>x.questions.length),p.sections.map(x=>x.count),p.code);
  assert.equal(Math.round(parts.flatMap(p=>p.questions).reduce((n,q)=>n+q.points,0)*1000)/1000,10,p.code);
  assert.ok(parts.flatMap(p=>p.questions).every(q=>q.content.length>15 && (q.type==='ESSAY'||q.correctOptionIds.length)),p.code);
 }
});
test('THPT profiles distinguish Geography, Informatics directions, and Literature reading/writing',()=>{
 assert.deepEqual(presetConfig('THPT_MATH').sections.map(s=>s.count),[12,4,6]);
 assert.deepEqual(presetConfig('THPT_GEOGRAPHY').sections.map(s=>s.count),[18,4,6]);
 assert.deepEqual(presetConfig('THPT_HISTORY').sections.map(s=>s.count),[24,4]);
 assert.equal(presetConfig('THPT_ENGLISH').sections[0].count,40);
 for(const code of ['THPT_IT_CS','THPT_IT_APPLIED'])assert.match(presetConfig(code).note,/2 câu chung/);
 const p=presetConfig('THPT_LITERATURE'),parts=templateSampleVersions({...defaultExamPrintConfig,subjectName:p.subjectName,sections:p.sections})[0].parts;
 assert.deepEqual(parts.map(p=>p.questions.length),[5,2]);assert.deepEqual(parts[0].questions.map(q=>q.points),[0.5,0.5,1,1,1]);assert.deepEqual(parts[1].questions.map(q=>q.points),[2,4]);assert.match(parts[0].instruction,/Đọc văn bản sau/);
});
test('short classroom formats are explicit editable suggestions and invalid structures cannot be saved',()=>{
 assert.deepEqual(presetConfig('CHECK_15').sections.map(s=>s.count),[10]);assert.deepEqual(presetConfig('CHECK_30').sections.map(s=>s.count),[12,2]);assert.match(presetConfig('CHECK_30').note,/không phải số câu bắt buộc/);
 const s=presetConfig('CHECK_15').sections[0];
 for(const change of [{count:201},{count:1.5},{points:0},{points:NaN},{type:'UNKNOWN'}])assert.equal(validExamPrintConfig({...defaultExamPrintConfig,sections:[{...s,...change}]}),false);
});
