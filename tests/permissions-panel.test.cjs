require('./helpers/register-ui.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path'), Module = require('node:module'), ts = require('typescript');
const React = require('react'), { create, act } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;
const text = node => typeof node === 'string' ? node : (Array.isArray(node) ? node : node?.children ?? []).map(text).join('');

async function setup(t, { fail = false, writable = true } = {}) {
  const writes = [], confirmations = [];
  let answer = true;
  const originalGroup = { id: 'teacher', name: 'Giáo viên', category: 'Mặc định', defaultFor: 'TEACHER', permissions: ['users.read'] };
  let snapshot = { revision: 7, policy: { groups: [originalGroup], assignments: {}, history: [] } };
  const filename = path.resolve('components/admin/permissions-panel.tsx');
  const loaded = new Module(filename, module);
  loaded.filename = filename;
  loaded.paths = Module._nodeModulePaths(path.dirname(filename));
  const original = loaded.require.bind(loaded);
  const mocks = {
    '@/context/permissions-context': { usePermissions: () => ({ can: () => writable, refresh: async () => {} }) },
    '@/components/ui/button': { Button: ({ children, permission, variant, size, ...props }) => {
      void variant; void size;
      return permission && !writable ? null : React.createElement('button', { type: 'button', ...props }, children);
    } },
    '@/components/ui/modal': { Modal: ({ children, footer, onClose }) => React.createElement('section', { role: 'dialog' }, React.createElement('button', { 'aria-label': 'Đóng', onClick: onClose }), children, footer) },
    '@/components/ui/use-confirmation': { useConfirmation: () => ({ confirmDialog: null, confirm: async options => { confirmations.push(options); return answer; } }) },
    '@/lib/auth-api': { authenticatedRequest: async (route, options) => {
      if (route === '/permissions/catalog') return { actions: { read: 'Xem', update: 'Sửa' }, features: [{ key: 'users', name: 'Tài khoản', category: 'Quản trị', actions: ['read', 'update'] }] };
      if (!options) return snapshot;
      const body = JSON.parse(options.body);
      writes.push(body);
      if (fail) { fail = false; throw new Error('Không thể lưu nhóm lúc này'); }
      const group = { ...body, id: body.id ?? 'new-group' };
      snapshot = { revision: snapshot.revision + 1, policy: { ...snapshot.policy, groups: [...snapshot.policy.groups.filter(item => item.id !== group.id), group] } };
      return snapshot;
    } },
  };
  loaded.require = id => Object.hasOwn(mocks, id) ? mocks[id] : original(id);
  loaded._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.ReactJSX, esModuleInterop: true } }).outputText, filename);
  let view;
  await act(async () => { view = create(React.createElement(loaded.exports.PermissionsPanel)); });
  t.after(async () => { await act(async () => view.unmount()); });
  const dialog = () => view.root.findByProps({ role: 'dialog' });
  const button = (label, scope = view.root) => scope.findAllByType('button').find(node => text(node.children) === label);
  const field = (label, scope = dialog()) => scope.findAll(node => node.props.label === label)[0].findByType('input');
  const click = async node => { assert.ok(node && !node.props.disabled); await act(async () => node.props.onClick()); };
  const change = async (node, value) => act(async () => node.props.onChange({ target: { value } }));
  const submit = async () => act(async () => { dialog().findByType('form').props.onSubmit({ preventDefault() {} }); });
  return { view, writes, confirmations, dialog, button, field, click, change, submit, answer: value => { answer = value; } };
}

test('creates a group in a separate popup, validates its name and selects the saved group', async t => {
  const ui = await setup(t);
  await ui.click(ui.button('Tạo nhóm quyền'));
  assert.equal(ui.field('Tên nhóm quyền', ui.view.root).props.value, 'Giáo viên', 'background editor keeps the selected group');
  assert.equal(ui.field('Tên nhóm quyền').props.value, '');
  assert.equal(ui.button('Tạo nhóm quyền', ui.dialog()).props.disabled, true);
  await ui.change(ui.field('Tên nhóm quyền'), '  ');
  await ui.submit();
  assert.equal(ui.writes.length, 0);
  await ui.change(ui.field('Tên nhóm quyền'), '  Giáo vụ  ');
  const permission = ui.dialog().findByProps({ 'aria-label': 'Tài khoản: Sửa' }).findByType('input');
  await act(async () => permission.props.onChange({ target: { checked: true } }));
  const search = ui.dialog().findByProps({ 'aria-label': 'Tìm chức năng' }).findByType('input');
  let prevented = false;
  search.props.onKeyDown({ key: 'Enter', preventDefault() { prevented = true; } });
  assert.equal(prevented, true, 'search Enter must not submit a new group');
  await ui.submit();
  assert.deepEqual(ui.writes, [{ name: 'Giáo vụ', category: 'Nhóm tùy chỉnh', permissions: ['users.update', 'users.read'], revision: 7 }]);
  assert.equal(ui.view.root.findAllByProps({ role: 'dialog' }).length, 0);
  assert.equal(ui.field('Tên nhóm quyền', ui.view.root).props.value, 'Giáo vụ');
  assert.match(text(ui.view.toJSON()), /Đã tạo nhóm quyền “Giáo vụ”/);
  assert.equal(ui.view.root.findAll(node => node.type === 'button' && node.props.role === 'tab').length, 2);
});

test('cancel leaves the selected group unchanged; save errors stay inside the popup for retry', async t => {
  const ui = await setup(t, { fail: true });
  await ui.click(ui.button('Tạo nhóm quyền'));
  await ui.change(ui.field('Tên nhóm quyền'), 'Giáo vụ');
  await ui.click(ui.button('Hủy', ui.dialog()));
  assert.equal(ui.writes.length, 0);
  assert.equal(ui.field('Tên nhóm quyền', ui.view.root).props.value, 'Giáo viên');
  await ui.click(ui.button('Tạo nhóm quyền'));
  await ui.change(ui.field('Tên nhóm quyền'), 'Giáo vụ');
  await ui.submit();
  assert.match(text(ui.dialog().findByProps({ role: 'alert' }).children), /Không thể lưu nhóm/);
  assert.equal(ui.field('Tên nhóm quyền').props.value, 'Giáo vụ');
  await ui.submit();
  assert.equal(ui.writes.length, 2);
  assert.equal(ui.view.root.findAllByProps({ role: 'dialog' }).length, 0);
});

test('duplication uses the popup and rejected discard keeps unsaved group edits', async t => {
  const ui = await setup(t);
  await ui.change(ui.field('Tên nhóm quyền', ui.view.root), 'Giáo viên mới');
  ui.answer(false);
  await ui.click(ui.button('Nhân bản'));
  assert.equal(ui.view.root.findAllByProps({ role: 'dialog' }).length, 0);
  assert.equal(ui.field('Tên nhóm quyền', ui.view.root).props.value, 'Giáo viên mới');
  ui.answer(true);
  await ui.click(ui.button('Tạo nhóm quyền'));
  await ui.click(ui.button('Hủy', ui.dialog()));
  await ui.click(ui.button('Nhân bản'));
  assert.equal(ui.field('Tên nhóm quyền').props.value, 'Giáo viên (bản sao)');
  await ui.submit();
  assert.equal(ui.writes[0].id, undefined);
  assert.equal(ui.writes[0].defaultFor, undefined);
  assert.deepEqual(ui.writes[0].permissions, ['users.read']);
});

test('read-only accounts cannot open creation or edit group permissions', async t => {
  const ui = await setup(t, { writable: false });
  assert.equal(ui.button('Tạo nhóm quyền'), undefined);
  assert.equal(ui.field('Tên nhóm quyền', ui.view.root).props.disabled, true);
  assert.ok(ui.view.root.findAllByType('input').filter(node => node.props.type === 'checkbox').every(node => node.props.disabled));
});
