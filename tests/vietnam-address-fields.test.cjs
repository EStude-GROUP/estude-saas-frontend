require('./helpers/register-ui.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const { vietnamProvinces, findVietnamProvince } = require('../lib/vietnam-addresses.ts');
const { VietnamAddressFields } = require('../components/ui/vietnam-address-fields.tsx');
global.IS_REACT_ACT_ENVIRONMENT = true;

test('the pinned two-tier catalogue has unique codes and resolves imported province names', () => {
  assert.equal(vietnamProvinces.length, 34);
  assert.equal(new Set(vietnamProvinces.map(p => p.code)).size, 34);
  const wards = vietnamProvinces.flatMap(p => p.wards);
  assert.equal(wards.length, 3321);
  assert.equal(new Set(wards.map(w => w.code)).size, wards.length);
  assert.ok(vietnamProvinces.every(p => /^\d{2}$/.test(p.code) && p.wards.length));
  assert.ok(wards.every(w => /^\d{5}$/.test(w.code) && w.name));
  assert.equal(findVietnamProvince('gia lai')?.name, 'Tỉnh Gia Lai');
  assert.equal(findVietnamProvince('Thành phố Hồ Chí Minh')?.code, '79');
  assert.equal(findVietnamProvince('Tỉnh Bình Định'), undefined);
});

test('changing province resets only the ward and limits choices to the new province', async t => {
  let changed, view;
  const value = { provinceCity: 'Gia Lai', wardCommune: 'Phường Quy Nhơn', specificAddress: '10 Đường mẫu' };
  await act(async () => { view = create(React.createElement(VietnamAddressFields, { value, onChange: v => { changed = v; } })); });
  t.after(async () => act(async () => view.unmount()));
  const province = () => view.root.findByProps({ label: 'Tỉnh/Thành phố' });
  const ward = () => view.root.findByProps({ label: 'Phường/Xã/Đặc khu' });
  assert.equal(province().props.searchable, true);
  assert.equal(ward().props.searchable, true);
  await act(async () => province().props.onValueChange('Tỉnh Gia Lai'));
  assert.equal(changed.wardCommune, 'Phường Quy Nhơn');
  await act(async () => province().props.onValueChange('Thành phố Hồ Chí Minh'));
  assert.deepEqual(changed, { provinceCity: 'Thành phố Hồ Chí Minh', wardCommune: '', specificAddress: '10 Đường mẫu' });
  await act(async () => view.update(React.createElement(VietnamAddressFields, { value: changed, onChange: v => { changed = v; } })));
  assert.equal(ward().props.disabled, false);
  assert.ok(ward().props.options.some(o => o.value === 'Phường Sài Gòn'));
  assert.equal(ward().props.options.some(o => o.value === 'Phường Quy Nhơn'), false);
  await act(async () => province().props.onValueChange(''));
  assert.equal(changed.wardCommune, '');
});

test('historical addresses remain visible without guessing a new province or ward', async t => {
  const value = { provinceCity: 'Tỉnh Bình Định', wardCommune: 'Phường cũ', specificAddress: 'Địa chỉ cũ' };
  let view, changed = false;
  await act(async () => { view = create(React.createElement(VietnamAddressFields, { value, onChange: () => { changed = true; } })); });
  t.after(async () => act(async () => view.unmount()));
  const province = view.root.findByProps({ label: 'Tỉnh/Thành phố' });
  const ward = view.root.findByProps({ label: 'Phường/Xã/Đặc khu' });
  assert.equal(province.props.value, value.provinceCity);
  assert.ok(province.props.options.some(o => o.value === value.provinceCity));
  assert.equal(ward.props.value, value.wardCommune);
  assert.equal(ward.props.disabled, true);
  assert.equal(changed, false);
});
