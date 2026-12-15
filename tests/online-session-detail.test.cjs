require('./helpers/register-ui.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Module = require('node:module');
const ts = require('typescript');
const React = require('react');
const { create, act } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
const flush = () => new Promise(setImmediate);
const text = node => typeof node === 'string' ? node : (Array.isArray(node) ? node : node?.children ?? []).map(text).join('');
const session = (overrides = {}) => ({
  id: 'meeting', revision: 1, title: 'Ôn tập Lịch sử cuối kỳ', courseName: 'Lịch sử · 12A3 · Học kỳ 1',
  organizerName: 'Nguyễn Thùy Trang', description: 'Ôn tập kiến thức và giải đáp câu hỏi.',
  platform: 'ZOOM', status: 'SCHEDULED', courseOfferingId: 'course',
  startsAt: new Date(Date.now() - 60000).toISOString(), endsAt: new Date(Date.now() + 3600000).toISOString(),
  joinOpensAt: new Date(Date.now() - 900000).toISOString(), serverNow: new Date().toISOString(),
  ...overrides,
});

async function setup(t, role = 'teacher', overrides = {}) {
  let id = 'meeting';
  const detailCalls = [], joinCalls = [], navigation = [], opened = [];
  const oldWindow = global.window;
  const focus = {};
  global.window = {
    setInterval: () => 1, clearInterval() {},
    addEventListener: (name, cb) => { focus[name] = cb; }, removeEventListener() {},
    open: () => { const tab = { opener: {}, location: {}, close() { this.closed = true; } }; opened.push(tab); return tab; },
  };
  const file = path.resolve('components/online-sessions/student-session-page.tsx');
  const loaded = new Module(file, module);
  loaded.filename = file; loaded.paths = Module._nodeModulePaths(path.dirname(file));
  const original = loaded.require.bind(loaded);
  const mocks = {
    '@/lib/portal-navigation': { useParams: () => ({ id }), useRouter: () => ({ push: href => navigation.push(href) }) },
    '@/components/student/student-shell': { StudentShell: ({ children }) => React.createElement('main', { 'data-role': 'student' }, children) },
    '@/components/assessment/assessment-shell': { AssessmentShell: ({ children }) => React.createElement('main', { 'data-role': 'teacher' }, children) },
    '@/components/ui/button': { Button: ({ children, variant, ...props }) => { void variant; return React.createElement('button', props, children); } },
    './meeting-passcode': { MeetingPasscode: ({ value }) => React.createElement('code', null, value) },
    '@/lib/online-sessions-api': { onlineSessionApi: {
      detail: async (...args) => { detailCalls.push(args); return overrides.detail ? overrides.detail(...args) : session(); },
      join: async (...args) => { joinCalls.push(args); return overrides.join ? overrides.join(...args) : { url: 'https://zoom.us/j/123', meetingPasscode: '007Class#A' }; },
    } },
  };
  loaded.require = request => Object.hasOwn(mocks, request) ? mocks[request] : original(request);
  loaded._compile(ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText, file);
  const Component = role === 'teacher' ? loaded.exports.TeacherOnlineSessionPage : loaded.exports.StudentOnlineSessionPage;
  let ui;
  await act(async () => { ui = create(React.createElement(Component)); await flush(); });
  t.after(async () => { await act(async () => ui.unmount()); global.window = oldWindow; });
  return {
    ui, detailCalls, joinCalls, navigation, opened, focus,
    text: () => text(ui.toJSON()),
    button: label => ui.root.findAllByType('button').find(node => text(node.children).trim() === label),
    changeId: async nextId => { id = nextId; await act(async () => { ui.update(React.createElement(Component)); await flush(); }); },
  };
}

test('teacher calendar destination reads the teacher API, joins after authorization and returns to the teaching calendar', async t => {
  const page = await setup(t);
  assert.deepEqual(page.detailCalls, [['teacher', 'meeting']]);
  assert.equal(page.ui.root.findByType('main').props['data-role'], 'teacher');
  assert.match(page.text(), /Ôn tập Lịch sử cuối kỳ/);
  assert.doesNotMatch(page.text(), /007Class#A/);
  assert.equal(page.button('Vào học').props.disabled, false);
  await act(async () => page.button('Vào học').props.onClick());
  await act(flush);
  assert.deepEqual(page.joinCalls, [['teacher', 'meeting']]);
  assert.equal(page.opened[0].location.href, 'https://zoom.us/j/123');
  assert.equal(page.opened[0].opener, null);
  assert.match(page.text(), /007Class#A/);
  await act(async () => page.button('Lịch giảng dạy').props.onClick());
  assert.deepEqual(page.navigation, ['/teacher/dashboard']);
});

test('student detail keeps its own API and calendar destination', async t => {
  const page = await setup(t, 'student');
  assert.deepEqual(page.detailCalls, [['student', 'meeting']]);
  assert.equal(page.ui.root.findByType('main').props['data-role'], 'student');
  await act(async () => page.button('Vào học').props.onClick());
  await act(flush);
  assert.deepEqual(page.joinCalls, [['student', 'meeting']]);
  await act(async () => page.button('Lịch học tập').props.onClick());
  assert.deepEqual(page.navigation, ['/student/calendar']);
});

test('ended and cancelled meetings cannot be joined', async t => {
  let row = session({ endsAt: new Date(Date.now() - 1000).toISOString() });
  const page = await setup(t, 'teacher', { detail: async () => row });
  assert.equal(page.button('Vào học').props.disabled, true);
  assert.match(page.text(), /Buổi học đã kết thúc/);
  row = session({ status: 'CANCELLED', cancelReason: 'Đổi lịch ôn tập' });
  await act(async () => { page.focus.focus(); await flush(); });
  assert.equal(page.button('Vào học'), undefined);
  assert.match(page.text(), /Đổi lịch ôn tập/);
  assert.deepEqual(page.joinCalls, []);
});

test('unavailable meeting shows a recoverable error without exposing a stale detail', async t => {
  let unavailable = true;
  const page = await setup(t, 'teacher', { detail: async () => {
    if (unavailable) throw new Error('Tài nguyên không khả dụng');
    return session();
  } });
  assert.match(page.text(), /Tài nguyên không khả dụng/);
  assert.equal(page.button('Vào học'), undefined);
  unavailable = false;
  await act(async () => { page.button('Tải lại').props.onClick(); await flush(); });
  assert.match(page.text(), /Ôn tập Lịch sử cuối kỳ/);
  assert.doesNotMatch(page.text(), /Tài nguyên không khả dụng/);
});

test('late detail from a previously selected meeting cannot replace the new meeting', async t => {
  const pending = [];
  const page = await setup(t, 'teacher', { detail: (...args) => new Promise(resolve => pending.push({ args, resolve })) });
  await page.changeId('next-meeting');
  await act(async () => { pending[1].resolve(session({ id: 'next-meeting', title: 'Buổi mới' })); await flush(); });
  await act(async () => { pending[0].resolve(session({ title: 'Buổi cũ' })); await flush(); });
  assert.match(page.text(), /Buổi mới/);
  assert.doesNotMatch(page.text(), /Buổi cũ/);
});
