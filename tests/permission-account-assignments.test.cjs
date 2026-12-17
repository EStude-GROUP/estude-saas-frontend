require('./helpers/register-ui.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
const React = require('react'), { create, act } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
global.window = { setTimeout, clearTimeout, matchMedia: () => ({ matches: false }) };
const text = node => typeof node === 'string' ? node : (Array.isArray(node) ? node : node?.children ?? []).map(text).join('');
const groups = [
  { id: 'teacher', name: 'Giáo viên', defaultFor: 'TEACHER', permissions: ['questions.read', 'questions.create'] },
  { id: 'student', name: 'Học sinh', defaultFor: 'STUDENT', permissions: ['questions.read'] },
  { id: 'custom', name: 'Giáo vụ', permissions: ['users.read'] },
];
const accounts = [
  { id: 'a', fullName: 'Nguyễn Thùy Trang', accountName: 'gv001', role: 'TEACHER', groupIds: ['teacher'], custom: false },
  { id: 'b', fullName: 'Bùi Gia Hân', accountName: 'hs001', role: 'STUDENT', groupIds: ['student'], custom: false },
];
async function setup(t) {
  let allow = true, fail = false;
  const queries = [], saves = [], dirty = [], pending = [];
  const filename = path.resolve('components/admin/permission-account-assignments.tsx');
  const loaded = new Module(filename, module); loaded.filename = filename; loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const original = loaded.require.bind(loaded);
  const mocks = {
    '@/components/ui/button': { Button: ({ children, variant, size, ...props }) => { void variant; void size; return React.createElement('button', { type: 'button', ...props }, children); } },
    '@/components/ui/pagination': { Pagination: ({ onChange, page }) => React.createElement('button', { onClick: () => onChange(page + 1) }, 'Trang sau') },
    '@/components/ui/use-confirmation': { useConfirmation: () => ({ confirmDialog: null, confirm: async () => allow }) },
    '@/lib/auth-api': { authenticatedRequest: route => {
      const params = new URL(route, 'http://fixture').searchParams;
      queries.push(params);
      if (params.get('search') === 'pending') return new Promise(resolve => pending.push(resolve));
      return Promise.resolve({ items: accounts.filter(a => (!params.get('role') || a.role === params.get('role')) && params.get('search') !== 'empty'), meta: { total: 65, totalPages: 4, limit: 20, page: Number(params.get('page')) } });
    } },
  };
  loaded.require = id => Object.hasOwn(mocks, id) ? mocks[id] : original(id);
  loaded._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename);
  let view;
  await act(async () => { view = create(React.createElement(loaded.exports.PermissionAccountAssignments, { groups, revision: 7, busy: false, onDirtyChange: value => dirty.push(value), onSave: async (id, groupIds) => {
    saves.push({ id, groupIds });
    if (fail) return undefined;
    return { policy: { groups, assignments: groupIds === null ? {} : { [id]: groupIds } } };
  } })); });
  t.after(async () => { await act(async () => view.unmount()); });
  const button = label => view.root.findAllByType('button').find(n => text(n.children) === label);
  const account = name => view.root.findAllByType('button').find(n => n.props['aria-pressed'] !== undefined && text(n.children).includes(name));
  const click = async node => { assert.ok(node && !node.props.disabled); await act(async () => node.props.onClick()); };
  const select = async (label, value) => act(async () => view.root.findAll(n => n.props.ariaLabel === label)[0].props.onValueChange(value));
  const search = async value => act(async () => { const n = view.root.findAll(n => n.props.id === 'permission-account-search' && n.props.onSearch)[0]; n.props.onValueChange(value); n.props.onSearch(value); });
  const check = async name => act(async () => { const box = view.root.findAll(n => n.type === 'label' && text(n.children).includes(name))[0].findByType('input'); box.props.onChange({ target: { checked: !box.props.checked } }); });
  return { view, queries, saves, dirty, pending, button, account, click, select, search, check, allow: v => { allow = v; }, fail: v => { fail = v; } };
}

test('Vietnamese roles, server filters and pagination work across the account list', async t => {
  const ui = await setup(t);
  const screen = () => text(ui.view.toJSON());
  assert.doesNotMatch(screen(), /STUDENT|TEACHER/);
  assert.match(screen(), /Giáo viên/);
  assert.match(screen(), /Học sinh/);
  assert.equal(ui.queries.at(-1).get('limit'), '20');
  await ui.click(ui.button('Trang sau'));
  assert.equal(ui.queries.at(-1).get('page'), '2');
  await ui.select('Lọc theo vai trò', 'TEACHER');
  assert.equal(ui.queries.at(-1).get('page'), '1');
  assert.equal(ui.queries.at(-1).get('role'), 'TEACHER');
  assert.equal(ui.account('Bùi Gia Hân'), undefined);
  await ui.select('Lọc theo cách gán quyền', 'custom');
  await ui.select('Lọc theo nhóm quyền', 'teacher');
  assert.equal(ui.queries.at(-1).get('assignment'), 'custom');
  assert.equal(ui.queries.at(-1).get('groupId'), 'teacher');
  await ui.search('nguyen thuy trang');
  assert.equal(ui.queries.at(-1).get('search'), 'nguyen thuy trang');
  await ui.click(ui.button('Xóa bộ lọc'));
  assert.equal(ui.queries.at(-1).get('search'), '');
  assert.equal(ui.queries.at(-1).get('role'), '');
  assert.equal(ui.queries.at(-1).get('assignment'), '');
  assert.equal(ui.queries.at(-1).get('groupId'), '');
});

test('keeps unsaved account edits and distinguishes explicit empty groups from default groups', async t => {
  const ui = await setup(t);
  await ui.click(ui.account('Nguyễn Thùy Trang'));
  assert.equal(ui.button('Lưu nhóm quyền').props.disabled, true);
  await ui.check('Giáo vụ');
  assert.equal(ui.dirty.at(-1), true);
  ui.allow(false);
  await ui.click(ui.account('Bùi Gia Hân'));
  assert.equal(ui.account('Nguyễn Thùy Trang').props['aria-pressed'], true);
  await ui.select('Lọc theo vai trò', 'STUDENT');
  assert.match(text(ui.view.toJSON()), /Có thay đổi chưa lưu/);
  ui.fail(true);
  await ui.click(ui.button('Lưu nhóm quyền'));
  assert.equal(ui.dirty.at(-1), true, 'failed save retains pending groups');
  ui.fail(false);
  await ui.click(ui.button('Lưu nhóm quyền'));
  assert.deepEqual(ui.saves.at(-1), { id: 'a', groupIds: ['teacher', 'custom'] });
  assert.equal(ui.dirty.at(-1), false);
  assert.match(text(ui.view.toJSON()), /Đang dùng nhóm gán riêng/);
  await ui.check('Giáo viên');
  await ui.check('Giáo vụ');
  assert.match(text(ui.view.toJSON()), /thu hồi toàn bộ quyền/);
  await ui.click(ui.button('Lưu nhóm quyền'));
  assert.deepEqual(ui.saves.at(-1), { id: 'a', groupIds: [] });
  await ui.click(ui.button('Dùng nhóm mặc định'));
  assert.deepEqual(ui.saves.at(-1), { id: 'a', groupIds: null });
  assert.equal(ui.button('Dùng nhóm mặc định').props.disabled, true);
  assert.match(text(ui.view.toJSON()), /Đang dùng nhóm mặc định/);
});

test('ignores stale search results and shows an actionable empty state', async t => {
  const ui = await setup(t);
  await ui.search('pending');
  await ui.search('empty');
  assert.match(text(ui.view.toJSON()), /Không tìm thấy tài khoản/);
  await act(async () => ui.pending[0]({ items: accounts, meta: { total: 2, totalPages: 1, page: 1, limit: 20 } }));
  assert.equal(ui.account('Nguyễn Thùy Trang'), undefined);
});
