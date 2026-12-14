require('./helpers/register-ui.cjs');
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ApiError } = require('../lib/auth-api.ts');
const { studentError, materialError, knowledgeMapError, publicFailureMessage } = require('../lib/study-coach-view.ts');
const { studentInsightText } = require('../lib/study-coach-copy.ts');
const { qaErrorMessage } = require('../lib/document-qa-view.ts');

test('technical failures never leak from student-facing error boundaries', () => {
  const raw = 'SQLSTATE 08006 ECONNRESET ProviderException internal stack trace';
  for (const cause of [new Error(raw), new ApiError(raw, 400), new ApiError(raw, 401), new ApiError(raw, 403), new ApiError(raw, 409), new ApiError(raw, 429), new ApiError(raw, 503)]) {
    for (const message of [studentError(cause, 'Bạn hãy thử lại.'), materialError(cause, 'Bạn hãy thử lại.'), knowledgeMapError(cause), qaErrorMessage(cause).message]) {
      assert.ok(message.length > 0); assert.doesNotMatch(message, /SQLSTATE|ECONNRESET|ProviderException|stack trace/);
      assert.doesNotMatch(message, /đã lưu|thành công/i, 'a failed operation cannot imply success');
    }
  }
  assert.match(studentError(new ApiError(raw, 401), 'Thử lại'), /đăng nhập lại/);
  assert.match(studentError(new ApiError(raw, 0), 'Thử lại'), /kiểm tra mạng/);
  assert.match(materialError(new ApiError(raw, 413), 'Thử lại'), /10 MB/);
});
test('known source failures retain a useful next step without exposing internal error codes', () => {
  for (const code of ['SOURCE_REFERENCE_INVALID','AI_HTTP_400','AI_HTTP_401','AI_HTTP_429','PDF_UNREADABLE','STUDY_LEASE_EXPIRED','AI_HTTP_503','UNKNOWN']) {
    assert.doesNotMatch(publicFailureMessage(code), /SOURCE_REFERENCE|AI_HTTP|LEASE|Provider|configuration|stack/i);
  }
  assert.match(publicFailureMessage('SOURCE_REFERENCE_INVALID'), /tài liệu gốc/);
  assert.match(publicFailureMessage('AI_CONFIGURATION_ERROR'), /thầy cô/);
  assert.match(publicFailureMessage('AI_QUOTA_EXCEEDED'), /Hạn mức AI/);
});
test('legacy insight templates become guidance without changing stored text or inventing progress', () => {
  const source = 'Chưa đủ bằng chứng để kết luận. Hãy làm thêm bài ôn tập; tự đánh giá flashcard không làm tăng mastery.';
  const shown = studentInsightText(source);
  assert.match(shown, /làm thêm bài luyện/); assert.match(shown, /Thẻ ghi nhớ/); assert.doesNotMatch(shown, /bằng chứng|mastery|đã tiến bộ/);
  assert.match(source, /bằng chứng/);
  assert.match(studentInsightText('Gợi ý dựa trên lịch sử ôn tập. Kết quả có độ bất định và không thay thế đánh giá của giáo viên.'), /không thay thế đánh giá của giáo viên/);
  assert.equal(studentInsightText('Bạn đã làm đúng 4/7 câu trong bài này.'), 'Bạn đã làm đúng 4/7 câu trong bài này.');
  assert.equal(studentInsightText('Progress: 4 concepts'), 'thay đổi kết quả học tập: 4 nội dung kiến thức');
});

test('a busy AI queue gives a waiting message without blaming the student or treating it as exhausted allowance', () => {
  const shown = qaErrorMessage(new ApiError('internal AI_QUEUE_BUSY provider slots', 429, [], 'AI_QUEUE_BUSY'));
  assert.equal(shown.limitReached, false);
  assert.match(shown.message, /đang bận/);
  assert.doesNotMatch(shown.message, /quá nhanh|AI_QUEUE_BUSY|provider/);
});
