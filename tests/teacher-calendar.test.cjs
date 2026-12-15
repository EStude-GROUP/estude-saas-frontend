require('./helpers/register-ui.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
const React = require('react'), { create, act } = require('react-test-renderer');
const { teacherCalendarEntries } = require('../lib/teacher-calendar-view.ts');
const { calendarDay, calendarMonth, calendarZone } = require('../lib/calendar-view.ts');
global.IS_REACT_ACT_ENVIRONMENT = true;
const flat = node => typeof node === 'string' ? node : (Array.isArray(node) ? node : node?.children ?? []).map(flat).join('');
const zone = 'Asia/Ho_Chi_Minh';
const event = (id, type, startAt, endAt, subjectId = 'history') => ({ type, sourceId: id, title: id, startAt, endAt, status: 'UPCOMING', subject: { id: subjectId, name: subjectId }, schoolClass: { id: '11a1', name: '11A1', code: '11A1' }, sourceUrl: type === 'EXAM' ? `/teacher/exams/${id}` : `/teacher/online-sessions/${id}` });

test('exam windows show opening and closing milestones, including a month boundary, without repeating between dates', () => {
  const exam = event('exam', 'EXAM', '2026-12-29T19:00:00Z', '2026-12-31T17:00:00Z');
  assert.deepEqual(teacherCalendarEntries([exam], '2026-12-30', zone).map(v => [v.time, v.label]), [['02:00', 'Mở bài kiểm tra']]);
  assert.equal(teacherCalendarEntries([exam], '2026-12-31', zone).length, 0);
  assert.deepEqual(teacherCalendarEntries([exam], '2027-01-01', zone).map(v => [v.time, v.label]), [['00:00', 'Đóng bài kiểm tra']]);
  const oneDay = event('short', 'EXAM', '2026-12-15T12:00:00Z', '2026-12-15T12:20:00Z');
  assert.equal(teacherCalendarEntries([oneDay], '2026-12-15', zone).length, 1);
});

test('online duration excludes the ending midnight and daily entries are sorted by local time', () => {
  const online = event('online', 'ONLINE_SESSION', '2026-12-15T16:00:00Z', '2026-12-15T17:00:00Z');
  const exam = event('exam', 'EXAM', '2026-12-15T12:00:00Z', '2026-12-15T12:20:00Z');
  assert.deepEqual(teacherCalendarEntries([online, exam], '2026-12-15', zone).map(v => v.time), ['19:00', '23:00']);
  assert.equal(teacherCalendarEntries([online], '2026-12-16', zone).length, 0);
});

async function setup(t, load) {
  const requests = [], focus = {};
  const oldWindow = global.window;
  global.window = { addEventListener: (key, fn) => { focus[key] = fn; }, removeEventListener() {} };
  const filename = path.resolve('components/dashboard/monthly-timetable.tsx'), loaded = new Module(filename, module);
  loaded.filename = filename; loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const original = loaded.require.bind(loaded);
  const mocks = {
    '@/lib/calendar-api': { calendarService: { teacherMonth: async (from, to) => { requests.push({ from, to }); return load(from, to, requests.length); } } },
    '@/components/teacher/assigned-courses-panel': { TeacherAssignedCoursesPanel: () => null },
    '@/components/ui/portal-link': { __esModule: true, default: ({ prefetch, children, ...props }) => { void prefetch; return React.createElement('a', props, children); } },
    '@/components/ui/button': { Button: ({ children, variant, size, ...props }) => { void variant; void size; return React.createElement('button', props, children); } },
    '@/components/ui/form-control': { CustomSelect: ({ ariaLabel, value, options, onValueChange }) => React.createElement('select', { 'aria-label': ariaLabel, value, onChange: e => onValueChange(e.target.value) }, options.map(o => React.createElement('option', { key: o.value, value: o.value }, o.label))) },
    '@/components/dashboard/month-calendar': { MonthCalendar: props => React.createElement('section', { 'data-calendar': props.month }, props.toolbar, React.createElement('button', { onClick: () => props.onChangeMonth('2027-02') }, 'Tháng khác'), React.createElement('button', { onClick: () => props.onSelectDay(`${props.month}-15`) }, 'Ngày 15'), calendarMonth(props.month).weeks.flat().filter(Boolean).map(day => React.createElement('div', { key: day }, props.renderDay(day)))) },
  };
  loaded.require = id => Object.hasOwn(mocks, id) ? mocks[id] : original(id);
  loaded._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename);
  let ui;
  await act(async () => { ui = create(React.createElement(loaded.exports.MonthlyTimetable)); });
  t.after(async () => { await act(async () => ui.unmount()); global.window = oldWindow; });
  const button = label => ui.root.findAllByType('button').find(n => flat(n.children) === label || n.props['aria-label'] === label);
  return { ui, requests, focus, button, click: async label => act(async () => { button(label).props.onClick(); }), text: () => flat(ui.toJSON()), filter: async (label, value) => act(async () => { ui.root.findByProps({ 'aria-label': label }).props.onChange({ target: { value } }); }) };
}
const response = (from, to, events) => ({ from, to, timeZone: zone, serverNow: new Date().toISOString(), events });

test('calendar loads server schedules, filters both sources and opens their teacher detail links', async t => {
  const month = calendarDay(new Date(), calendarZone).slice(0, 7);
  const rows = [event('Ôn tập Lịch sử', 'ONLINE_SESSION', `${month}-15T12:00:00Z`, `${month}-15T12:45:00Z`), event('Luyện tập', 'EXAM', `${month}-15T13:00:00Z`, `${month}-16T13:00:00Z`, 'math')];
  const page = await setup(t, (from, to) => response(from, to, rows));
  assert.deepEqual(page.requests, [{ from: `${month}-01`, to: calendarMonth(month).to }]);
  await page.click('Ngày 15');
  assert.equal(page.requests.length, 1, 'selecting a day should not refetch the month');
  const hrefs = page.ui.root.findAllByType('a').map(a => a.props.href);
  assert.ok(hrefs.includes('/teacher/online-sessions/Ôn tập Lịch sử'));
  assert.ok(hrefs.includes('/teacher/exams/Luyện tập'));
  await page.filter('Lọc loại lịch', 'EXAM');
  assert.ok(page.ui.root.findAllByType('a').every(a => a.props.href.includes('/exams/')));
  await page.filter('Lọc môn học', 'history');
  assert.equal(page.ui.root.findAllByType('a').length, 0);
  assert.match(page.text(), /Không có hoạt động trong tháng/);
});

test('month changes ignore late responses and never show data from the old month', async t => {
  const pending = [];
  const page = await setup(t, (from, to) => new Promise(resolve => pending.push({ from, to, resolve })));
  await page.click('Tháng khác');
  assert.equal(pending.length, 2);
  const old = pending[0], fresh = pending[1];
  await act(async () => fresh.resolve(response(fresh.from, fresh.to, [event('new', 'EXAM', '2027-02-15T12:00:00Z', '2027-02-15T13:00:00Z')])));
  await act(async () => old.resolve(response(old.from, old.to, [event('old', 'EXAM', `${old.from.slice(0, 7)}-15T12:00:00Z`, `${old.from.slice(0, 7)}-15T13:00:00Z`)])));
  assert.ok(page.ui.root.findAllByType('a').some(a => a.props.href.endsWith('/new')));
  assert.ok(page.ui.root.findAllByType('a').every(a => !a.props.href.endsWith('/old')));
});

test('a failed request shows an error and can be retried instead of masquerading as an empty calendar', async t => {
  const page = await setup(t, (from, to, call) => { if (call === 1) throw new Error('Tạm thời không tải được'); return response(from, to, []); });
  assert.match(page.text(), /Tạm thời không tải được/);
  assert.match(page.text(), /Chưa tải được dữ liệu lịch/);
  await page.click('Tải lại lịch giảng dạy');
  assert.equal(page.requests.length, 2);
  assert.doesNotMatch(page.text(), /Tạm thời không tải được/);
  assert.match(page.text(), /Không có hoạt động trong tháng/);
});
