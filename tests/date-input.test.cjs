require('./helpers/register-ui.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
const { DateRangePicker } = require('../components/ui/date-range-picker.tsx');
const { CustomSelect } = require('../components/ui/custom-select.tsx');
global.IS_REACT_ACT_ENVIRONMENT = true;

async function setup(t, props = {}) {
  const changes = [];
  let view;
  function Field() {
    const [date, setDate] = React.useState(props.from ?? '');
    return React.createElement(DateRangePicker, { ...props, singleDate: true, from: date, to: date,
      onChange: value => { changes.push(value.from); setDate(value.from); } });
  }
  await act(async () => { view = create(React.createElement(Field)); });
  t.after(async () => { await act(async () => view.unmount()); });
  const input = () => view.root.findByType('input');
  const type = async value => act(async () => input().props.onChange({ target: { value } }));
  const blur = async () => act(async () => input().props.onBlur());
  return { view, changes, input, type, blur };
}

test('a birthday can be typed, normalized on blur and cleared without opening the calendar', async t => {
  const f = await setup(t);
  assert.equal(f.input().props.placeholder, 'dd/mm/yyyy');
  await f.type('5/2/2000');
  assert.deepEqual(f.changes, ['2000-02-05']);
  await f.blur();
  assert.equal(f.input().props.value, '05/02/2000');
  assert.equal(f.view.root.findAllByProps({ role: 'dialog' }).length, 0);
  await f.type('');
  assert.equal(f.changes.at(-1), '');
});

test('incomplete and impossible dates do not replace the saved value, and leap days are validated', async t => {
  const f = await setup(t, { from: '2000-01-01' });
  for (const invalid of ['12/0', '31/02/2000', '29/02/2001', '01/13/2000']) {
    await f.type(invalid);
    await f.blur();
    assert.equal(f.input().props.value, invalid);
    assert.equal(f.input().props['aria-invalid'], true);
    assert.equal(f.changes.length, 0);
    assert.match(f.view.root.findByProps({ role: 'alert' }).children.join(''), /dd\/mm\/yyyy/);
  }
  await f.type('29/02/2000');
  assert.deepEqual(f.changes, ['2000-02-29']);
  assert.equal(f.input().props['aria-invalid'], undefined);
});

test('manual entry honors both date bounds', async t => {
  const f = await setup(t, { min: '1950-01-01', max: '2026-12-03' });
  await f.type('31/12/1949'); await f.blur();
  assert.equal(f.changes.length, 0);
  assert.match(f.view.root.findByProps({ role: 'alert' }).children.join(''), /1950/);
  await f.type('04/12/2026'); await f.blur();
  assert.equal(f.changes.length, 0);
  await f.type('01/01/1950');
  assert.equal(f.changes.at(-1), '1950-01-01');
});

test('the year selector jumps straight to 2000 and selecting a day replaces an invalid draft', async t => {
  const f = await setup(t);
  await f.type('31/02/2000'); await f.blur();
  await act(async () => f.view.root.findByProps({ 'aria-haspopup': 'dialog' }).props.onClick());
  const year = f.view.root.findAllByType(CustomSelect).find(node => node.props.ariaLabel === 'Năm');
  assert.equal(year.props.searchable, true);
  await act(async () => year.props.onValueChange('2000'));
  const month = f.view.root.findAllByType(CustomSelect).find(node => node.props.ariaLabel === 'Tháng');
  await act(async () => month.props.onValueChange('1'));
  await act(async () => f.view.root.findAllByProps({ 'aria-label': '29/02/2000' })[0].props.onClick());
  assert.equal(f.changes.at(-1), '2000-02-29');
  assert.equal(f.input().props.value, '29/02/2000');
  assert.equal(f.view.root.findAllByProps({ role: 'alert' }).length, 0);
  assert.equal(f.view.root.findAllByProps({ role: 'dialog' }).length, 0);
});

test('a date range retains its filter button and does not render an editable single-date field', async t => {
  let view;
  await act(async () => { view = create(React.createElement(DateRangePicker, { from: '', to: '', onChange() {} })); });
  t.after(async () => act(async () => view.unmount()));
  assert.equal(view.root.findAllByType('input').length, 0);
  assert.equal(view.root.findByProps({ 'aria-label': 'Lọc theo khoảng thời gian' }).props.type, 'button');
});
