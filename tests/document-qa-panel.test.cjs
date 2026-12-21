require('./helpers/register-ui.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const React = require('react');
const { create, act } = require('react-test-renderer');
global.IS_REACT_ACT_ENVIRONMENT = true;

const { DocumentQaPanel } = require('../components/student/document-qa-panel.tsx');
const { documentQaService } = require('../lib/document-qa-api.ts');
const { ApiError } = require('../lib/auth-api.ts');
const { QA_LIMIT_CODE, QA_QUEUE_CODE } = require('../lib/document-qa-view.ts');

const textOf = (node) => (typeof node === 'string' ? node : Array.isArray(node) ? node.map(textOf).join('') : textOf(node?.children ?? []));
const limits = (used, limit = 20) => ({ limit, used, remaining: Math.max(0, limit - used), resetsAt: used ? '2026-03-02T08:00:00Z' : null });
const citation = { marker: 1, documentName: 'Giải tích.pdf', page: 7, chunkIndex: 3, excerpt: 'Đạo hàm của hàm số y = x bằng 1' };
const answered = { id: 'm1', question: 'Đạo hàm của x là gì?', status: 'ANSWERED', answer: 'Đạo hàm của x bằng 1 [1]. Không có [4].', citations: [citation], createdAt: '2026-03-01T08:00:00Z' };
const refused = { id: 'm2', question: 'Thủ đô nước Pháp?', status: 'NOT_FOUND', answer: 'Tài liệu này không có thông tin để trả lời câu hỏi.', citations: [], createdAt: '2026-03-01T09:00:00Z' };

function stub(history, ask) {
  const calls = { ask: [], history: 0, limits: 0 };
  documentQaService.history = async () => { calls.history++; return history; };
  documentQaService.limits = async () => { calls.limits++; return calls.nextLimits ?? history.limits; };
  documentQaService.ask = async (kind, id, question, requestId, newConversation) => { calls.ask.push({ kind, id, question, requestId, newConversation }); return ask(calls.ask.length); };
  return calls;
}
async function mount(t, props = {}) {
  let renderer;
  await act(async () => { renderer = create(React.createElement(DocumentQaPanel, { kind: 'course', documentId: 'doc-1', sleep: async () => {}, ...props })); });
  await act(async () => {});
  t.after(() => act(async () => renderer.unmount()));
  return renderer;
}
const text = (r) => textOf(r.toJSON());
const field = (r) => r.root.findByType('textarea');
const write = (r, value) => act(async () => field(r).props.onChange({ target: { value } }));
const submit = (r) => act(async () => { await r.root.findByType('form').props.onSubmit({ preventDefault() {} }); });
const history = (messages, used = messages.length) => ({ pagination: { limit: 20, offset: 0, hasMore: false, nextOffset: null, before: '2026-12-21T08:00:00Z' }, document: { id: 'doc-1', name: 'Giải tích.pdf', kind: 'COURSE' }, messages, limits: limits(used) });

test('earlier answers are shown with the passages they rely on', async (t) => {
  stub(history([answered, refused], 2), () => { throw new Error('unused'); });
  const r = await mount(t);
  const shown = text(r);
  assert.match(shown, /Đạo hàm của x là gì\?/);
  assert.match(shown, /Giải tích\.pdf · trang 7/);
  assert.match(shown, /Đạo hàm của hàm số y = x bằng 1/);
  assert.match(shown, /Còn 18\/20 lượt hỏi/);
  const markers = r.root.findAll((n) => n.type === 'a' && n.props['aria-label'] === 'Nguồn 1');
  assert.equal(markers.length, 1, 'only the real citation becomes a source link');
  assert.match(shown, /\[4\]/, 'an invented marker stays as plain text');
});

test('"not in the document" is shown as an honest result, not an answer', async (t) => {
  stub(history([refused]), () => { throw new Error('unused'); });
  const shown = text(await mount(t));
  assert.match(shown, /Tài liệu này không có thông tin để trả lời câu hỏi\./);
  assert.match(shown, /hỏi giáo viên/);
});

test('an empty history invites the first question', async (t) => {
  stub(history([], 0), () => { throw new Error('unused'); });
  assert.match(text(await mount(t)), /Chưa có câu hỏi nào/);
});

test('asking sends the trimmed question once, shows the answer and clears the box', async (t) => {
  const calls = stub(history([], 0), () => ({ message: answered, limits: limits(1) }));
  const r = await mount(t);
  await write(r, '   Đạo hàm của x là gì?   ');
  await submit(r);
  assert.equal(calls.ask.length, 1);
  assert.deepEqual({ kind: calls.ask[0].kind, id: calls.ask[0].id, question: calls.ask[0].question }, { kind: 'course', id: 'doc-1', question: 'Đạo hàm của x là gì?' });
  assert.match(calls.ask[0].requestId, /^[A-Za-z0-9_-]{8,100}$/);
  assert.match(text(r), /Giải tích\.pdf · trang 7/);
  assert.match(text(r), /Còn 19\/20/);
  assert.equal(field(r).props.value, '');
});

test('a second submit while a question is running is ignored', async (t) => {
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const calls = stub(history([], 0), async () => { await gate; return { message: answered, limits: limits(1) }; });
  const r = await mount(t);
  await write(r, 'Đạo hàm của x là gì?');
  await act(async () => {
    const form = r.root.findByType('form');
    const first = form.props.onSubmit({ preventDefault() {} });
    await form.props.onSubmit({ preventDefault() {} });
    assert.equal(calls.ask.length, 1, 'the double click must not send a second question');
    release();
    await first;
  });
  assert.equal(calls.ask.length, 1);
});

test('too short a question is refused before anything is sent', async (t) => {
  const calls = stub(history([], 0), () => { throw new Error('unused'); });
  const r = await mount(t);
  await write(r, 'ab');
  await submit(r);
  assert.equal(calls.ask.length, 0);
  assert.match(text(r), /dài hơn/);
});

test('with no questions left the box is closed and nothing can be sent', async (t) => {
  const calls = stub({ ...history([answered], 20), limits: limits(20) }, () => { throw new Error('unused'); });
  const r = await mount(t);
  assert.equal(field(r).props.disabled, true);
  assert.match(text(r), /Đã dùng hết 20 lượt hỏi/);
  assert.match(text(r), /15:00/);
  await submit(r);
  assert.equal(calls.ask.length, 0);
});

test('when the server says the limit is reached, the message is shown and the allowance refreshed', async (t) => {
  const calls = stub(history([], 19), () => { throw new ApiError('Bạn đã dùng hết 20 lượt hỏi tài liệu trong 24 giờ.', 429, [], QA_LIMIT_CODE, 3600); });
  calls.nextLimits = limits(20);
  const r = await mount(t);
  await write(r, 'Một câu hỏi nữa');
  await submit(r);
  assert.match(text(r), /Bạn đã dùng hết lượt hỏi hiện tại/);
  assert.equal(calls.limits, 1);
  await act(async () => {});
  assert.equal(field(r).props.disabled, true, 'the box closes once the allowance is known to be spent');
});

test('a failed question keeps the text and reuses its request id on retry', async (t) => {
  const calls = stub(history([], 0), (n) => { if (n === 1) throw new ApiError('Kết quả AI không đạt kiểm tra', 503); return { message: answered, limits: limits(1) }; });
  const r = await mount(t);
  await write(r, 'Đạo hàm của x là gì?');
  await submit(r);
  assert.match(text(r), /thử lại sau/);
  assert.equal(field(r).props.value, 'Đạo hàm của x là gì?', 'the question is kept so it can be sent again');
  await submit(r);
  assert.equal(calls.ask.length, 2);
  assert.equal(calls.ask[0].requestId, calls.ask[1].requestId);
  assert.match(text(r), /Giải tích\.pdf · trang 7/);
});

test('a busy AI line is waited out automatically with the same request id', async (t) => {
  const calls = stub(history([], 0), (n) => { if (n < 3) throw new ApiError('Bạn đang ở vị trí 2 trong hàng đợi', 429, [], QA_QUEUE_CODE, 5); return { message: answered, limits: limits(1) }; });
  const r = await mount(t);
  await write(r, 'Đạo hàm của x là gì?');
  await submit(r);
  assert.equal(calls.ask.length, 3);
  assert.equal(new Set(calls.ask.map((c) => c.requestId)).size, 1, 'a retry must be the same request so it is never charged twice');
  assert.match(text(r), /Giải tích\.pdf · trang 7/);
  assert.doesNotMatch(text(r), /vị trí 2/, 'the waiting notice disappears once answered');
});

test('losing access to the document is explained instead of a blank panel', async (t) => {
  documentQaService.history = async () => { throw new ApiError('không có', 404); };
  documentQaService.limits = async () => limits(0);
  const r = await mount(t);
  assert.match(text(r), /không còn quyền/);
});

const fresh = (id, conversationId, minutesAgo = 5) => ({ ...answered, id, conversationId, createdAt: new Date(Date.now() - minutesAgo * 60_000).toISOString() });
const button = (r, label) => r.root.findAllByType('button').find((b) => textOf(b.props.children) === label);

test('questions on different topics are separated, those on one topic are not', async (t) => {
  stub(history([fresh('a', 'c1', 30), fresh('b', 'c1', 20), fresh('c', 'c2', 10)], 3), () => { throw new Error('unused'); });
  const r = await mount(t);
  const separators = r.root.findAll((n) => n.props?.role === 'separator');
  assert.equal(separators.length, 1, 'only the change from c1 to c2 gets a divider');
});

test('a follow-up hint is shown while the conversation is still fresh', async (t) => {
  stub(history([fresh('a', 'c1', 5)], 1), () => { throw new Error('unused'); });
  const r = await mount(t);
  assert.match(text(r), /Cho mình thêm ví dụ nhé/);
  assert.ok(button(r, 'Chủ đề mới'), 'a recent conversation can be left');
});

test('an old conversation offers neither a hint nor a topic switch', async (t) => {
  stub(history([fresh('a', 'c1', 60 * 5)], 1), () => { throw new Error('unused'); });
  const r = await mount(t);
  assert.doesNotMatch(text(r), /Cho mình thêm ví dụ nhé/);
  assert.equal(button(r, 'Chủ đề mới'), undefined);
});

test('starting a new topic is sent once and then the conversation continues again', async (t) => {
  const calls = stub(history([fresh('a', 'c1', 5)], 1), (n) => ({ message: fresh(`n${n}`, n === 1 ? 'c2' : 'c2', 0), limits: limits(1 + n) }));
  const r = await mount(t);
  await act(async () => button(r, 'Chủ đề mới').props.onClick());
  assert.match(text(r), /bắt đầu chủ đề mới/);
  assert.equal(button(r, 'Tiếp tục chủ đề cũ').props['aria-pressed'], true);
  await write(r, 'Một vấn đề khác hẳn');
  await submit(r);
  assert.equal(calls.ask[0].newConversation, true);
  assert.doesNotMatch(text(r), /bắt đầu chủ đề mới/, 'the switch is used up by that question');
  await write(r, 'Còn ví dụ thì sao?');
  await submit(r);
  assert.equal(calls.ask[1].newConversation, false, 'later questions follow the new topic');
});

test('a normal question does not ask for a new conversation', async (t) => {
  const calls = stub(history([fresh('a', 'c1', 5)], 1), () => ({ message: fresh('b', 'c1', 0), limits: limits(2) }));
  const r = await mount(t);
  await write(r, 'Còn ví dụ thì sao?');
  await submit(r);
  assert.equal(calls.ask[0].newConversation, false);
});

test('the topic switch survives a failed question', async (t) => {
  const calls = stub(history([fresh('a', 'c1', 5)], 1), (n) => { if (n === 1) throw new ApiError('Lỗi tạm thời', 503); return { message: fresh('b', 'c2', 0), limits: limits(2) }; });
  const r = await mount(t);
  await act(async () => button(r, 'Chủ đề mới').props.onClick());
  await write(r, 'Một vấn đề khác hẳn');
  await submit(r);
  assert.match(text(r), /thử lại sau/);
  await submit(r);
  assert.deepEqual(calls.ask.map((c) => c.newConversation), [true, true], 'the retry must still start a new topic');
});

test('a concept draft is editable, length limited, and never auto-submitted', async (t) => {
  const calls = stub(history([], 0), () => { throw new Error('must not auto-send'); });
  const r = await mount(t, { kind: 'own', initialQuestion: 'Giải thích kiến thức này '.repeat(100) });
  assert.equal([...field(r).props.value].length, 1000);
  assert.match(field(r).props.value, /^Giải thích/);
  assert.equal(calls.ask.length, 0);
  await write(r, 'Câu hỏi học sinh sửa lại');
  assert.equal(field(r).props.value, 'Câu hỏi học sinh sửa lại');
});

test('a lost response can be retried without spending a second request id; editing starts a new one', async (t) => {
  const calls = stub(history([], 0), () => { throw new TypeError('Failed to fetch'); });
  const r = await mount(t);
  await write(r, 'Câu hỏi đầu tiên'); await submit(r); await submit(r);
  assert.equal(calls.ask[0].requestId, calls.ask[1].requestId);
  await write(r, 'Câu hỏi đã được chỉnh sửa'); await submit(r);
  assert.notEqual(calls.ask[1].requestId, calls.ask[2].requestId);
});

test('minimizing cancels queued retries and keeps the editable question for reopening', async (t) => {
  const calls = stub(history([], 0), () => { throw new ApiError('busy', 429, [], QA_QUEUE_CODE, 3); });
  let finishWaiting;
  const props = { kind: 'course', documentId: 'doc-1', sleep: () => new Promise((resolve) => { finishWaiting = resolve; }) };
  const r = await mount(t, props);
  await write(r, 'Giải thích thêm giúp mình'); await submit(r);
  assert.equal(calls.ask.length, 1);
  await act(async () => r.update(React.createElement(DocumentQaPanel, { ...props, active: false })));
  await act(async () => { finishWaiting(); });
  assert.equal(calls.ask.length, 1, 'closing must not leave automatic requests running');
  assert.equal(field(r).props.value, 'Giải thích thêm giúp mình');
  await act(async () => r.update(React.createElement(DocumentQaPanel, { ...props, active: true })));
  assert.equal(calls.history, 2, 'reopening reconciles history with the server');
  assert.equal(calls.ask.length, 1, 'reopening alone never resubmits');
});

test('history must load successfully before a follow-up can be sent', async (t) => {
  const calls = stub(history([], 0), () => ({ message: answered, limits: limits(1) }));
  let rejectHistory;
  documentQaService.history = () => new Promise((_, reject) => { rejectHistory = reject; });
  const r = await mount(t, { initialQuestion: 'Giải thích thêm giúp mình' });
  assert.equal(field(r).props.disabled, true);
  await submit(r); assert.equal(calls.ask.length, 0);
  await act(async () => { rejectHistory(new TypeError('offline')); });
  assert.equal(field(r).props.disabled, true);
  await submit(r); assert.equal(calls.ask.length, 0);
  documentQaService.history = async () => history([], 0);
  await act(async () => button(r, 'Tải lại lịch sử').props.onClick());
  assert.equal(field(r).props.disabled, false);
  await submit(r); assert.equal(calls.ask.length, 1);
});

test('sending immediately places the question and waiting status in chat, then replaces them with one saved answer', async (t) => {
  let answer;
  const waiting = new Promise((resolve) => { answer = resolve; });
  const calls = stub(history([], 0), () => waiting);
  const r = await mount(t, { docked: true });
  await write(r, '   Đạo hàm của x là gì?   '); await submit(r);
  const chat = () => r.root.findByProps({ 'aria-label': 'Lịch sử hỏi đáp' });
  assert.equal(field(r).props.value, '', 'the composer clears before the response arrives');
  assert.equal(field(r).props.disabled, true);
  assert.match(textOf(chat()), /Đạo hàm của x là gì\?/);
  assert.match(textOf(chat()), /Đang tìm câu trả lời trong tài liệu/);
  assert.doesNotMatch(textOf(chat()), /Đạo hàm của x bằng 1|Chưa có câu hỏi nào/);
  assert.equal(calls.ask.length, 1);
  await act(async () => { answer({ message: answered, limits: limits(1) }); });
  assert.equal(chat().findAllByType('p').filter((p) => textOf(p) === answered.question).length, 1);
  assert.match(textOf(chat()), /Đạo hàm của x bằng 1/);
  assert.doesNotMatch(textOf(chat()), /Đang tìm câu trả lời/);
  assert.equal(field(r).props.disabled, false);
});

test('a failed optimistic send restores the question and selected context for editing and retry', async (t) => {
  let fail;
  const waiting = new Promise((_, reject) => { fail = reject; });
  const calls = stub(history([], 0), (n) => n === 1 ? waiting : { message: answered, limits: limits(1) });
  const r = await mount(t, { draft: { text: answered.question, label: 'Đạo hàm', version: 1 } });
  await submit(r);
  assert.equal(field(r).props.value, '');
  await act(async () => { fail(new TypeError('offline')); });
  assert.equal(field(r).props.value, answered.question);
  assert.match(text(r), /Đang hỏi: Đạo hàm/);
  assert.match(text(r), /kiểm tra mạng/);
  assert.equal(r.root.findAllByProps({ 'aria-label': 'Câu hỏi đang gửi' }).length, 0);
  await submit(r);
  assert.equal(calls.ask.length, 2);
  assert.equal(calls.ask[0].requestId, calls.ask[1].requestId);
  assert.match(text(r), /Đạo hàm của x bằng 1/);
});

test('queue retries keep a single visible question and show the queue notice in its reply', async (t) => {
  let retry;
  const calls = stub(history([], 0), (n) => {
    if (n === 1) throw new ApiError('busy', 429, [], QA_QUEUE_CODE, 3);
    return { message: answered, limits: limits(1) };
  });
  const r = await mount(t, { sleep: () => new Promise((resolve) => { retry = resolve; }) });
  await write(r, answered.question); await submit(r);
  const pending = r.root.findByProps({ 'aria-label': 'Câu hỏi đang gửi' });
  assert.match(textOf(pending), /Study Coach đang bận/);
  assert.equal(pending.findAllByType('p').filter((p) => textOf(p) === answered.question).length, 1);
  await act(async () => { retry(); });
  assert.equal(calls.ask.length, 2);
  const chat = r.root.findByProps({ 'aria-label': 'Lịch sử hỏi đáp' });
  assert.equal(chat.findAllByType('p').filter((p) => textOf(p) === answered.question).length, 1);
});

test('closing during a send restores the question and ignores a late response', async (t) => {
  let answer;
  stub(history([], 0), () => new Promise((resolve) => { answer = resolve; }));
  const props = { kind: 'course', documentId: 'doc-1' };
  const r = await mount(t, props);
  await write(r, answered.question); await submit(r);
  assert.equal(field(r).props.value, '');
  await act(async () => r.update(React.createElement(DocumentQaPanel, { ...props, active: false })));
  assert.equal(field(r).props.value, answered.question);
  await act(async () => { answer({ message: answered, limits: limits(1) }); });
  assert.equal(field(r).props.value, answered.question);
  assert.doesNotMatch(text(r), /Đạo hàm của x bằng 1/);
});

const oldMessage = (n) => ({ ...answered, id: `old-${n}`, question: `Câu hỏi lịch sử ${n}`, conversationId: 'old-topic' });
const historyPage = (start, end, offset, hasMore) => ({ ...history(Array.from({ length: end - start + 1 }, (_, i) => oldMessage(start + i)), 0), pagination: { limit: 20, offset, hasMore, nextOffset: hasMore ? offset + 20 : null, before: '2026-12-21T08:00:00.123456Z' } });

test('history requests only the latest page, then prepends older pages on demand using the same snapshot', async (t) => {
  const requests = [];
  stub(history([], 0), () => ({ message: { ...answered, id: 'new-answer' }, limits: limits(1) }));
  documentQaService.history = async (kind, id, page) => {
    requests.push({ ...page });
    if (!page.offset) return historyPage(26, 45, 0, true);
    if (page.offset === 20) return historyPage(6, 25, 20, true);
    return historyPage(1, 5, 40, false);
  };
  const r = await mount(t);
  assert.deepEqual(requests, [{ limit: 20, offset: 0 }], 'no loop that downloads all pages on opening');
  assert.doesNotMatch(text(r), /Câu hỏi lịch sử 25\b/);
  await write(r, answered.question); await submit(r);
  await act(async () => button(r, 'Xem câu hỏi cũ hơn').props.onClick());
  assert.deepEqual(requests[1], { limit: 20, offset: 20, before: '2026-12-21T08:00:00.123456Z' }, 'a new answer must not change the history snapshot or offset');
  const shownIds = () => r.root.findAll((n) => n.type === 'li' && n.props['data-message-id']).map((n) => n.props['data-message-id']);
  assert.deepEqual(shownIds(), [...Array.from({ length: 40 }, (_, i) => `old-${i + 6}`), 'new-answer']);
  await act(async () => button(r, 'Xem câu hỏi cũ hơn').props.onClick());
  assert.deepEqual(requests[2], { limit: 20, offset: 40, before: '2026-12-21T08:00:00.123456Z' });
  assert.equal(shownIds().length, 46);
  assert.equal(button(r, 'Xem câu hỏi cũ hơn'), undefined);
});

test('scrolling to older history coalesces concurrent events and never duplicates overlapping messages', async (t) => {
  let finishOlder;
  let calls = 0;
  documentQaService.history = async () => ++calls === 1 ? historyPage(21, 40, 0, true) : new Promise((resolve) => { finishOlder = resolve; });
  const r = await mount(t);
  const scroll = () => r.root.findByProps({ 'aria-label': 'Lịch sử hỏi đáp' }).props.onScroll({ currentTarget: { scrollHeight: 2000, scrollTop: 0, clientHeight: 500 } });
  await act(async () => { scroll(); scroll(); scroll(); });
  assert.equal(calls, 2, 'one request at a time');
  await act(async () => { finishOlder(historyPage(1, 21, 20, false)); });
  const ids = r.root.findAll((n) => n.type === 'li' && n.props['data-message-id']).map((n) => n.props['data-message-id']);
  assert.equal(ids.length, 40);
  assert.equal(new Set(ids).size, 40);
});

test('an older-page failure keeps current messages and can be retried at the same offset', async (t) => {
  const requests = [];
  documentQaService.history = async (kind, id, page) => {
    requests.push(page);
    if (requests.length === 1) return historyPage(21, 40, 0, true);
    if (requests.length === 2) throw new Error('offline');
    return historyPage(1, 20, 20, false);
  };
  const r = await mount(t);
  await act(async () => button(r, 'Xem câu hỏi cũ hơn').props.onClick());
  assert.match(text(r), /Chưa tải được câu hỏi cũ/);
  assert.match(text(r), /Câu hỏi lịch sử 40/);
  assert.equal(field(r).props.disabled, false);
  await act(async () => button(r, 'Thử tải lại câu hỏi cũ').props.onClick());
  assert.deepEqual(requests[1], requests[2]);
  assert.match(text(r), /Câu hỏi lịch sử 1\b/);
  assert.doesNotMatch(text(r), /Chưa tải được câu hỏi cũ/);
});

test('closing cancels an older-page request and ignores its late result', async (t) => {
  let finishOlder, signal;
  let calls = 0;
  documentQaService.history = async (kind, id, page, requestSignal) => {
    if (++calls === 1) return historyPage(21, 40, 0, true);
    signal = requestSignal;
    return new Promise((resolve) => { finishOlder = resolve; });
  };
  const props = { kind: 'course', documentId: 'doc-1' };
  const r = await mount(t, props);
  await act(async () => button(r, 'Xem câu hỏi cũ hơn').props.onClick());
  await act(async () => r.update(React.createElement(DocumentQaPanel, { ...props, active: false })));
  assert.equal(signal.aborted, true);
  await act(async () => { finishOlder(historyPage(1, 20, 20, false)); });
  assert.doesNotMatch(text(r), /Câu hỏi lịch sử 1\b/);
});
