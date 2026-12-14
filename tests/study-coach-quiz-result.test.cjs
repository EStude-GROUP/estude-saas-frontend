require("./helpers/register-ui.cjs");
const { test } = require("node:test");
const assert = require("node:assert/strict");
const React = require("react");
const { renderToStaticMarkup } = require("react-dom/server");
const { StudyCoachQuizResultQuestion } = require("../components/student/study-coach-quiz-result-question.tsx");
const { quizExplanationText, quizExplanation, quizOptionState, quizSelectionSummary } = require("../lib/study-coach-quiz-result.ts");

const question = (overrides = {}) => ({
  questionId: "question-internal-id", order: 1, type: "SINGLE_CHOICE", content: "Phương châm tác chiến là gì?", isCorrect: false,
  selectedOptionIndexes: [0], correctOptionIndexes: [1], correctAnswers: ["Đánh chắc, tiến chắc"], textAnswer: null,
  options: [{ id: "a", label: "A", text: "Đánh nhanh, thắng nhanh" }, { id: "b", label: "B", text: "Đánh chắc, tiến chắc" }, { id: "c", label: "C", text: "Một phương án khác" }],
  explanation: "Phương châm được thay đổi cho phù hợp với tình hình (Chunk 42).", answerFeedback: "Bạn đã chọn phương án không đúng: A. Bạn chưa chọn phương án đúng: B.",
  sourceReferences: [{ pageNumber: 15, section: null, excerpt: "Thay đổi phương châm sang đánh chắc, tiến chắc.", chunkIndex: 42 }],
  score: 0, maxScore: 1, conceptIds: ["concept-internal-id"], ...overrides,
});
const render = (value) => renderToStaticMarkup(React.createElement(StudyCoachQuizResultQuestion, { question: value }));
const count = (html, text) => html.split(text).length - 1;

test("single choice shows each answer once with accessible selected/correct states", () => {
  const value = question();
  const before = JSON.stringify(value);
  const html = render(value);
  assert.equal(count(html, "Đánh chắc, tiến chắc"), 1);
  assert.equal(count(html, "Bạn đã chọn"), 1);
  assert.equal(count(html, "Đáp án đúng"), 1);
  assert.doesNotMatch(html, /Đáp án đúng:|phương án không đúng|Bạn chưa chọn|Chunk|chunkIndex|internal-id/);
  assert.match(html, /Giải thích đáp án/);
  assert.match(html, /Nguồn kiến thức/);
  assert.match(html, /Trang 15/);
  assert.match(html, /<blockquote/);
  assert.match(html, /aria-hidden="true"/);
  assert.equal(JSON.stringify(value), before);
});

test("correct single/true-false choices use one positive label, with no redundant summary", () => {
  for (const type of ["SINGLE_CHOICE", "TRUE_FALSE"]) {
    const value = question({ type, selectedOptionIndexes: [1], isCorrect: true, score: 1 });
    const html = render(value);
    assert.equal(count(html, "Bạn chọn đúng"), 1);
    assert.doesNotMatch(html, /Bạn đã chọn|Đáp án đúng|bg-rose|còn thiếu/);
    assert.equal(quizSelectionSummary(value), "");
  }
});

test("multiple choice preserves full, missing, extra, mixed and unanswered selections", () => {
  const base = { type: "MULTIPLE_CHOICE", correctOptionIndexes: [0, 1], correctAnswers: ["Đánh nhanh, thắng nhanh", "Đánh chắc, tiến chắc"] };
  for (const [selection, right, missing, extra] of [
    [[0, 1], true, 0, 0], [[0], false, 1, 0], [[0, 1, 2], false, 0, 1], [[2], false, 2, 1], [[], false, 2, 0],
  ]) {
    const value = question({ ...base, selectedOptionIndexes: selection, isCorrect: right });
    const html = render(value);
    assert.equal(count(html, "Bạn chọn đúng"), selection.filter((i) => i < 2).length);
    assert.equal(count(html, "Đáp án đúng"), missing);
    assert.equal(count(html, "Bạn đã chọn"), extra);
    if (!selection.length) {
      assert.match(html, /Chưa trả lời/);
      assert.equal(quizSelectionSummary(value), "");
    } else {
      assert.equal(quizSelectionSummary(value).includes(`thiếu ${missing}`), missing > 0);
      assert.equal(quizSelectionSummary(value).includes(`Có ${extra}`), extra > 0);
    }
  }
});

test("unanswered single choice stays neutral and keeps the answer key visible", () => {
  const html = render(question({ selectedOptionIndexes: [] }));
  assert.match(html, /Chưa trả lời/);
  assert.match(html, /Đáp án đúng/);
  assert.doesNotMatch(html, /Bạn đã chọn|bg-rose/);
});

test("older results fall back to original answer text without grading the question again", () => {
  const value = question({ correctOptionIndexes: undefined, isCorrect: false, selectedOptionIndexes: [1] });
  assert.equal(quizOptionState(value, 1).label, "Bạn chọn đúng");
  assert.match(render(value), /Chưa đúng/); // question status is still the stored server value
});

test("fill-in answers retain the student's answer and accepted answers", () => {
  for (const textAnswer of ["Một câu trả lời", "", null]) {
    const html = render(question({ type: "FILL_BLANK", textAnswer, selectedOptionIndexes: [], options: [] }));
    assert.match(html, /Bạn trả lời:/);
    assert.match(html, /Đáp án đúng:/);
    assert.ok(html.includes(textAnswer || "Chưa trả lời"));
  }
});

test("removes explicit internal annotations while preserving knowledge and legitimate citations", () => {
  assert.equal(quizExplanationText("Kiến thức (Chunk 42). Ý khác [Chunk 01; chunkIndex: 2]."), "Kiến thức. Ý khác.");
  assert.equal(quizExplanationText("Nội dung (Trang 15; Chunk 42)."), "Nội dung (Trang 15).");
  assert.equal(quizExplanationText("Ý (Document ID: doc-123) (Material ID: mat-12) (Embedding ID: emb_42)."), "Ý.");
  assert.equal(quizExplanationText("Ý (Chunk ID: 123e4567-e89b-12d3-a456-426614174000)."), "Ý.");
  const knowledge = 'Năm 1942, 42 học sinh đọc “Chunk” (Trang 15) [1, 2]. Công thức f(x) = (x + 1).';
  assert.equal(quizExplanationText(knowledge), knowledge);
  assert.equal(quizExplanationText('{"chunkIndex":42,"documentId":"private"}'), "");
  assert.equal(quizExplanationText('```json\n{"chunkIndex":42}\n```'), "");
});

test("does not invent reasons for answer-only, absent or opaque explanations", () => {
  for (const explanation of ["Đánh chắc, tiến chắc", "Đáp án đúng: B.", "Đáp án đúng là: Đánh chắc, tiến chắc. (Chunk 42)", "", undefined, '{"chunkIndex":42}']) {
    assert.equal(quizExplanation(question({ explanation })), "Cùng ôn lại kiến thức này.");
  }
});

test("sources use only real page/section/excerpt data and never invent document links", () => {
  const sources = [
    { pageNumber: null, section: "Phương châm", excerpt: "Trích dẫn thứ nhất." },
    { pageNumber: 0, section: null, excerpt: "Trích dẫn thứ hai." },
    { pageNumber: -1, section: null, excerpt: "" },
    { pageNumber: 2.5, section: null, excerpt: "" },
  ];
  const html = render(question({ sourceReferences: sources }));
  assert.doesNotMatch(html, /Trang (?:null|0|-1|2.5)|href=|Xem trong tài liệu/);
  assert.equal(count(html, "<blockquote"), 2);
  assert.match(html, /Phương châm/);
  for (const sourceReferences of [[], undefined]) assert.doesNotMatch(render(question({ sourceReferences })), /Nguồn kiến thức/);
});

test("long content is preserved and HTML in AI output remains escaped", () => {
  const explanation = "Giải thích có căn cứ trong nguồn. ".repeat(100) + '<script>alert("unsafe")</script>';
  const html = render(question({ explanation, options: [{ id: "a", label: "A", text: "Nội dung rất dài ".repeat(100) }] }));
  assert.match(html, /whitespace-pre-wrap break-words/);
  assert.doesNotMatch(html, /<script>/);
  assert.match(html, /&lt;script&gt;/);
  assert.equal(quizExplanationText(explanation), explanation);
});
