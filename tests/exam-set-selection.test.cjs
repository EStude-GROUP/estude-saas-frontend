require('./helpers/register-ui.cjs');
const {test}=require('node:test');
const assert=require('node:assert/strict');
const {selectSavedExamSet}=require('../lib/exam-set-selection.ts');
const questions=[{id:'b',subjectId:'math',disabled:false},{id:'a',subjectId:'math',disabled:false}];
const saved=()=>({approvedAt:'2026-12-18',folderId:'folder',input:{subjectId:'math'},items:[{questionId:'a',points:2},{questionId:'b',points:8}]});
test('saved set selection preserves the paper order and points, independent of bank order',()=>{
 assert.deepEqual(selectSavedExamSet(saved(),'math',questions),[{questionId:'a',points:2,order:0},{questionId:'b',points:8,order:1}]);
});
test('unapproved sets, other subjects and missing/disabled questions cannot silently form an incomplete exam',()=>{
 assert.throws(()=>selectSavedExamSet({...saved(),approvedAt:null},'math',questions));
 assert.throws(()=>selectSavedExamSet(saved(),'history',questions));
 assert.throws(()=>selectSavedExamSet(saved(),'math',questions.slice(0,1)));
 assert.throws(()=>selectSavedExamSet(saved(),'math',questions.map(q=>({...q,disabled:q.id==='a'}))));
 assert.throws(()=>selectSavedExamSet({...saved(),items:[{questionId:'a',points:2},{questionId:'a',points:8}]},'math',questions));
});
