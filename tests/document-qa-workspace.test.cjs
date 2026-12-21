require('./helpers/register-ui.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const { DocumentQaWorkspace, DocumentQaButton } = require('../components/student/document-qa-workspace.tsx');
const { documentQaService } = require('../lib/document-qa-api.ts');
global.IS_REACT_ACT_ENVIRONMENT = true;
const own = { kind: 'own', id: 'own-doc', name: 'Tài liệu mẫu.pdf' };
const course = { kind: 'course', id: 'course-doc', name: 'Tài liệu môn học.pptx' };
const limits = { limit: 20, used: 0, remaining: 20, resetsAt: null };
async function mount(t) {
  const calls = [];
  documentQaService.history = async (kind, id) => { calls.push({ kind, id }); return { messages: [], limits }; };
  documentQaService.ask = async () => { throw new Error('opening must never ask'); };
  let r;
  await act(async () => { r = create(React.createElement(DocumentQaWorkspace, { source: own },
    React.createElement(DocumentQaButton, { draft: { text: 'Giải thích nội dung được chọn', label: 'Kiến thức mẫu' } }, 'Context'),
    React.createElement(DocumentQaButton, { source: course }, 'Course'))); });
  t.after(() => act(async () => r.unmount()));
  return { r, calls, trigger: (label) => r.root.findAllByType('button').find((b) => b.props.children?.includes?.(label)), field: () => r.root.findByType('textarea') };
}
test('the workspace loads nothing until explicitly opened; minimizing preserves an edited draft', async (t) => {
  const { r, calls, trigger, field } = await mount(t);
  assert.equal(calls.length, 0);
  await act(async () => trigger('Context').props.onClick());
  assert.deepEqual(calls, [{ kind: 'own', id: own.id }]);
  assert.equal(field().props.value, 'Giải thích nội dung được chọn');
  await act(async () => field().props.onChange({ target: { value: 'Câu hỏi đã sửa' } }));
  await act(async () => r.root.findAllByType('button').find((b) => b.props['aria-label'] === 'Đóng khung hỏi AI').props.onClick());
  assert.equal(r.root.findByType('dialog').props.className.includes('hidden'), true);
  await act(async () => r.root.findAllByType('button').find((b) => b.props['aria-expanded'] === false && b.props.className.includes('fixed')).props.onClick());
  assert.equal(field().props.value, 'Câu hỏi đã sửa');
  assert.equal(calls.length, 2);
});
test('changing to a course document resets the draft and requests only the selected source', async (t) => {
  const { r, calls, trigger, field } = await mount(t);
  await act(async () => trigger('Context').props.onClick());
  await act(async () => trigger('Course').props.onClick());
  assert.equal(field().props.value, '');
  assert.deepEqual(calls, [{ kind: 'own', id: own.id }, { kind: 'course', id: course.id }]);
  assert.equal(r.root.findByType('dialog').props['aria-label'], `Hỏi AI về ${course.name}`);
});
