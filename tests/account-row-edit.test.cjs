require('./helpers/register-ui.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module');
const ts = require('typescript'), React = require('react');
const { create, act } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
const flush = () => new Promise(setImmediate);
const sample = role => ({ id: `id-${role}`, fullName: `Fixture ${role}`, accountName: `fixture-${role.toLowerCase()}`, role, status: 'ACTIVE', createdAt: null, lastLoginAt: null });
async function setup(t, component, { users = [], role = 'STUDENT', editId = '', detail, allowed = true, exportBlob = async () => new Blob(["fixture"]) } = {}) {
  const pushes = [], replaces = [], requests = [], exports = [];
  const Toolbar = props => React.createElement("div", { "data-toolbar": true }, props.search, props.actions);
  const router = { push: href => pushes.push(href), replace: href => replaces.push(href) };
  const query = new URLSearchParams(editId ? { editUser: editId } : {});
  const filename = path.resolve(`components/admin/${component}.tsx`), loaded = new Module(filename, module);
  loaded.filename = filename; loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const original = loaded.require.bind(loaded);
  const Input = ({ label, ...props }) => React.createElement('input', { 'aria-label': label, ...props });
  const mocks = {
    '@/lib/portal-navigation': { useRouter: () => router, useSearchParams: () => query },
    '@/context/permissions-context': { usePermissions: () => ({ can: () => allowed }) },
    '@/components/ui/action-notification': { useActionNotification: () => ({ notify() {} }) },
    '@/lib/auth-api': { authenticatedBlobRequest: async url => { exports.push(url); return exportBlob(); }, ApiError: class ApiError extends Error {}, authenticatedRequest: async (url, options) => {
      requests.push([url, options]);
      if (url.startsWith('/users?')) return { items: users, meta: { total: users.length, totalPages: 1 } };
      if (detail && url === `/users/${encodeURIComponent(editId)}`) {
        if (options?.method === 'PATCH') Object.assign(detail, JSON.parse(options.body));
        return detail;
      }
      throw new Error('Unexpected request');
    } },
    '@/components/ui/form-control': { Input, CustomSelect: () => null, FileInput: () => null },
    '@/components/ui/date-range-picker': { DateRangePicker: () => null, DateInput: Input },
    '@/components/ui/responsive-filter-toolbar': { defineToolbarFilter: value => value, ResponsiveFilterToolbar: Toolbar },
    '@/components/ui/debounced-search-input': { DebouncedSearchInput: () => null },
    '@/components/ui/data-table-footer': { DataTableFooter: () => null },
    '@/components/admin/audit-actor': { AuditActor: () => null },
    '@/components/ui/table-scroll-area': { TableScrollArea: ({ children }) => React.createElement('div', null, children) },
    '@/components/ui/confirmation-dialog': { ConfirmationDialog: () => null },
    '@/components/ui/modal': { Modal: ({ open, title, children }) => open ? React.createElement('section', { 'aria-label': title }, children) : null },
    '@/components/ui/button': { Button: ({ permission, children, ...props }) => { if (permission && !allowed) return null; return React.createElement('button', props, children); } },
    './account-password-reset-panel': { AccountPasswordResetPanel: () => null },
  };
  loaded.require = id => Object.hasOwn(mocks, id) ? mocks[id] : original(id);
  loaded._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX,
  } }).outputText, filename);
  const Component = loaded.exports[component === 'account-management-panel' ? 'AccountManagementPanel' : 'UserManagementPanel'];
  let view; await act(async () => { view = create(React.createElement(Component, { role })); await flush(); });
  t.after(async () => act(async () => view.unmount()));
  return { view, pushes, replaces, requests, exports, toolbar: () => view.root.findByType(Toolbar).props };
}
for (const [role, directory] of [['STUDENT', 'students'], ['TEACHER', 'teachers'], ['PARENT', 'parents']]) {
  test(`clicking a ${role} account opens its full profile editor`, async t => {
    const user = sample(role), f = await setup(t, 'account-management-panel', { users: [user] });
    const row = f.view.root.findAllByType('tr').find(node => node.props.tabIndex === 0);
    await act(async () => row.props.onClick({ target: { closest: () => null } }));
    assert.deepEqual(f.pushes, [`/admin/users/${directory}?editUser=${user.id}`]);
    const target = {};
    await act(async () => row.props.onKeyDown({ target, currentTarget: target, key: 'Enter', preventDefault() {} }));
    assert.equal(f.pushes.length, 2);
  });
}
test('clicking or using the keyboard on a row action does not navigate, and read-only users cannot edit', async t => {
  const f = await setup(t, 'account-management-panel', { users: [sample('STUDENT')] });
  const row = f.view.root.findAllByType('tr').find(node => node.props.tabIndex === 0);
  await act(async () => row.props.onClick({ target: { closest: () => ({}) } }));
  await act(async () => row.props.onKeyDown({ target: {}, currentTarget: {}, key: ' ', preventDefault() {} }));
  assert.equal(f.pushes.length, 0);
  const readonly = await setup(t, 'account-management-panel', { users: [sample('STUDENT')], allowed: false });
  const readonlyRow = readonly.view.root.findAllByType('tr').find(node => node.props.onClick);
  assert.equal(readonlyRow.props.tabIndex, undefined);
  await act(async () => readonlyRow.props.onClick({ target: { closest: () => null } }));
  assert.equal(readonly.pushes.length, 0);
});
test('the user editor loads the exact account even when it is not in the current page of results', async t => {
  const detail = { ...sample('STUDENT'), id: 'requested', birthday: '2000-02-29', phoneNumber: 'fixture-phone' };
  const f = await setup(t, 'user-management-panel', { editId: 'requested', detail });
  assert.ok(f.requests.some(([url]) => url === '/users/requested'));
  assert.equal(f.view.root.findByProps({ 'aria-label': 'Ngày sinh' }).props.value, '2000-02-29');
  assert.equal(f.view.root.findByProps({ 'aria-label': 'Họ và tên' }).props.value, detail.fullName);
  assert.deepEqual(f.replaces, ['/admin/users/students']);
});
test('a mismatched role or missing edit permission never opens a linked editor', async t => {
  const wrong = await setup(t, 'user-management-panel', { editId: 'teacher', detail: sample('TEACHER') });
  assert.equal(wrong.view.root.findAllByProps({ 'aria-label': 'Cập nhật thông tin người dùng' }).length, 0);
  assert.match(JSON.stringify(wrong.view.toJSON()), /không thuộc nhóm/);
  const denied = await setup(t, 'user-management-panel', { editId: 'student', detail: sample('STUDENT'), allowed: false });
  assert.equal(denied.requests.some(([url]) => url === '/users/student'), false);
});

for (const role of ['STUDENT', 'TEACHER', 'PARENT']) {
  test(`${role} profile loads, updates and clears its province/city`, async t => {
    const detail = { ...sample(role), provinceCity: 'Gia Lai', wardCommune: 'Phường Quy Nhơn', specificAddress: '10 Đường mẫu' };
    const f = await setup(t, 'user-management-panel', { role, users: [detail], editId: detail.id, detail });
    const province = () => f.view.root.findByProps({ label: 'Tỉnh/Thành phố' });
    const ward = () => f.view.root.findByProps({ label: 'Phường/Xã/Đặc khu' });
    const address = () => f.view.root.findByProps({ label: 'Địa chỉ cụ thể' });
    const submit = async () => act(async () => {
      await f.view.root.findByType('form').props.onSubmit({ preventDefault() {} });
    });
    const reopen = async () => act(async () => {
      f.view.root.findAllByType('button').find(node => node.props['aria-label'] === `Chỉnh sửa thông tin ${detail.fullName}`).props.onClick({ stopPropagation() {} });
    });
    assert.equal(province().props.value, 'Tỉnh Gia Lai');
    assert.equal(ward().props.value, 'Phường Quy Nhơn');
    assert.equal(address().props.value, '10 Đường mẫu');
    await act(async () => province().props.onValueChange('Thành phố Hồ Chí Minh'));
    assert.equal(ward().props.value, '');
    await act(async () => ward().props.onValueChange('Phường Sài Gòn'));
    await act(async () => address().props.onChange({ target: { value: '  20 Đường mẫu  ' } }));
    await submit();
    const writes = () => f.requests.filter(([, options]) => options?.method === 'PATCH');
    assert.equal(JSON.parse(writes()[0][1].body).provinceCity, 'Thành phố Hồ Chí Minh');
    assert.equal(JSON.parse(writes()[0][1].body).wardCommune, 'Phường Sài Gòn');
    assert.equal(JSON.parse(writes()[0][1].body).specificAddress, '20 Đường mẫu');
    await reopen();
    assert.equal(province().props.value, 'Thành phố Hồ Chí Minh');
    await act(async () => province().props.onValueChange(''));
    await submit();
    assert.equal(JSON.parse(writes()[1][1].body).provinceCity, null);
    assert.equal(JSON.parse(writes()[1][1].body).wardCommune, null);
    await reopen();
    assert.equal(province().props.value, '');
  });
}

function downloads(t) {
  const writes = [], revoked = [];
  const previous = global.document;
  global.document = { ...previous, body: { appendChild() {} }, createElement: () => {
    const anchor = { click() { writes.push({ href: anchor.href, name: anchor.download }); }, remove() {} };
    return anchor;
  } };
  t.after(() => { global.document = previous; });
  t.mock.method(URL, 'createObjectURL', () => 'blob:fixture');
  t.mock.method(URL, 'revokeObjectURL', url => revoked.push(url));
  return { writes, revoked };
}
for (const [role, filename] of [['TEACHER','giao-vien'],['STUDENT','hoc-sinh'],['PARENT','phu-huynh']]) {
  test(`${role} exports all filtered rows with its own role and filename`, async t => {
    const output = downloads(t), f = await setup(t, 'user-management-panel', { role });
    const search = () => f.view.root.findByProps({ placeholder: 'Tìm theo họ tên hoặc mã người dùng' });
    await act(async () => { search().props.onValueChange('Unsubmitted draft'); search().props.onSearch('Fixture & name'); });
    await act(async () => {
      f.toolbar().filters.find(filter => filter.id === 'status').onChange('ACTIVE');
      f.toolbar().filters.find(filter => filter.id === 'dates').onChange({ from:'2026-01-01', to:'2026-12-04' });
    });
    const button = f.view.root.findAllByType('button').find(node => node.children.includes('Xuất Excel'));
    await act(async () => { button.props.onClick(); await flush(); });
    assert.equal(f.exports.length, 1);
    const query = new URL(f.exports[0], 'http://fixture').searchParams;
    assert.equal(query.get('role'), role);
    assert.equal(query.get('search'), 'Fixture & name');
    assert.equal(query.get('status'), 'ACTIVE');
    assert.equal(query.get('createdFrom'), '2026-01-01');
    assert.equal(query.get('createdTo'), '2026-12-04');
    assert.equal(query.has('page'), false); assert.equal(query.has('limit'), false);
    assert.deepEqual(output.writes, [{ href:'blob:fixture', name:`danh-sach-${filename}.xlsx` }]);
    assert.deepEqual(output.revoked, ['blob:fixture']);
  });
}
test('export requires permission and a pending download disables repeated requests', async t => {
  downloads(t);
  const denied = await setup(t, 'user-management-panel', {allowed:false});
  assert.equal(denied.view.root.findAllByType('button').some(node => node.children.includes('Xuất Excel')),false);
  assert.equal(denied.exports.length,0);
  let finish;
  const f = await setup(t,'user-management-panel',{exportBlob:()=>new Promise(resolve=>{finish=resolve;})});
  await act(async()=>{f.view.root.findAllByType('button').find(node=>node.children.includes('Xuất Excel')).props.onClick();});
  const pending=f.view.root.findAllByType('button').find(node=>node.children.includes('Đang xuất...'));
  assert.equal(pending.props.disabled,true);
  await act(async()=>{pending.props.onClick();});assert.equal(f.exports.length,1);
  await act(async()=>{finish(new Blob(['fixture']));await flush();});
  assert.ok(f.view.root.findAllByType('button').some(node=>node.children.includes('Xuất Excel')&&!node.props.disabled));
});
test('export failure keeps filters and displays an error without downloading', async t => {
  const output=downloads(t), f=await setup(t,'user-management-panel',{exportBlob:async()=>{throw new Error('network failure');}});
  await act(async()=>f.toolbar().filters.find(filter=>filter.id==='status').onChange('LOCKED'));
  await act(async()=>{f.view.root.findAllByType('button').find(node=>node.children.includes('Xuất Excel')).props.onClick();await flush();});
  assert.match(JSON.stringify(f.view.toJSON()),/Không thể xuất Excel danh sách học sinh/);
  assert.equal(f.toolbar().filters.find(filter=>filter.id==='status').value,'LOCKED');
  assert.equal(output.writes.length,0);
});
