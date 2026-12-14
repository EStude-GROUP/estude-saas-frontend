# Kết quả bài luyện Study Coach — 14/12/2026

## Phạm vi và nguyên nhân

Luồng cần sửa là `StudentQuizPage` trong `components/student/student-quiz-page.tsx`,
dùng chung cho `/student/review/quiz` và bài luyện theo tài liệu. Trang
`student-practice-attempt-result-page.tsx` là luồng ôn bài kiểm tra riêng, dùng
`examAttemptService` và hợp đồng ID phương án khác; không thay đổi trong task này.

API `GET /study-coach/quizzes/attempts/:id/result` và phản hồi nộp bài trả
`StudyCoachQuizResult`. Mỗi câu có `selectedOptionIndexes`, `correctOptionIndexes`
(tùy chọn ở kết quả cũ), `correctAnswers`, `isCorrect`, `explanation`,
`answerFeedback`, `sourceReferences`, `textAnswer`, điểm và nội dung câu/phương án.
Frontend tiếp tục dùng kết quả chấm và tổng điểm từ backend, không tự chấm lại.

Theo mã nguồn backend ở `internal/modules/studycoach/quiz.go`, `Submit` gán trực
tiếp `q.Explanation` vào phản hồi và lưu kết quả. Không có bước mapping nào tự
thêm chuỗi `(Chunk 42)`. `generation.go` cung cấp `chunkIndex` trong dữ liệu nguồn
cho AI và yêu cầu `sourceReferences` riêng, nhưng chưa cấm lặp định danh đó trong
lời giải. Frontend trước đây render lời giải nguyên trạng. Đây là đường truyền
cho chú thích kỹ thuật lọt ra UI; chưa đối chiếu payload thực của câu hỏi được
báo lỗi để khẳng định chính xác đầu ra AI của bản ghi đó.

Nội dung lặp có nguyên nhân xác định ở frontend: mỗi phương án đã ghi lựa chọn và
đáp án đúng, phía dưới vẫn thêm cả dòng đáp án đầy đủ và `answerFeedback`.
`practice.go:quizAnswerFeedback` tạo hai câu liệt kê phương án sai/thiếu; chúng
lặp lại thông tin sẵn có trên các phương án. Màu đỏ trước đây xuất hiện cả ở nhãn
câu, phương án và đoạn phản hồi. Nguồn được render bằng `Trang {pageNumber}` nên
có thể hiển thị số trang thiếu/không hợp lệ.

## Trước và sau

| Trước | Sau |
| --- | --- |
| `… tiến chắc (Chunk 42).` | `… tiến chắc.`; chỉ xử lý bản hiển thị của lời giải. |
| Phương án đúng đã chọn có cả “Bạn chọn” và “Đáp án đúng”. | Dấu tích, nền xanh nhạt và một nhãn “Bạn chọn đúng”. |
| Phương án sai đã chọn kèm nhiều câu phản hồi đỏ. | Dấu X, nền đỏ nhạt và nhãn “Bạn đã chọn”; nhãn kết quả câu dùng màu trung tính. |
| Dòng “Đáp án đúng: …” lặp lại dưới các phương án. | Chỉ giữ cho câu điền từ, nơi không có danh sách phương án hiển thị. |
| Hai câu liệt kê lựa chọn sai và thiếu. | Một đáp án không có đoạn lặp; nhiều đáp án có nhận xét ngắn về số đáp án thiếu/thừa khi cần. |
| Lời giải có thể chỉ nhắc lại đáp án. | Nhận diện một số dạng lặp chính xác và dùng “Cùng ôn lại kiến thức này.”; không tự bịa lý do. |
| Nguồn là dòng chữ nhỏ, có thể là `Trang null`. | Khu vực “Nguồn kiến thức”, trang nguyên dương nếu có, tên phần và blockquote nguyên văn. |

Lời giải giữ tiêu đề “Giải thích đáp án”, xuống dòng tự nhiên và không cắt nội
dung dài. Các phương án sai không chọn giữ màu trung tính và không thêm nhãn.
Biểu tượng luôn đi kèm chữ. Câu bỏ trống có nhãn riêng. Câu TRUE_FALSE và điền từ
vẫn được hỗ trợ. Kết quả cũ thiếu `correctOptionIndexes` dùng đối chiếu nguyên
văn `correctAnswers` như trước; không sửa `isCorrect` hoặc điểm đã lưu.

Bộ lọc chỉ nhận diện các định danh rõ ràng như `Chunk 42`, `chunkIndex: 2`,
`Document ID: doc-123`, UUID và các mẫu tương tự; không xóa mọi nội dung trong
ngoặc. Giữ chú thích trang, con số, công thức và các trích dẫn kiến thức khác.
Payload JSON nguyên khối (kể cả code fence JSON) không được dùng làm lời giải.
Đây là xử lý mẫu định danh đã biết, không phải bộ phân loại mọi metadata/log
tùy ý. Nội dung câu hỏi, phương án và trích đoạn nguồn không bị viết lại.

## File thay đổi

- `components/student/student-quiz-page.tsx`: dùng component xem lại câu hỏi mới.
- `components/student/study-coach-quiz-result-question.tsx`: bố cục phương án,
  lời giải, nguồn và trạng thái có biểu tượng/chữ.
- `lib/study-coach-quiz-result.ts`: mapping trạng thái và xử lý lời giải để hiển thị.
- `tests/study-coach-quiz-result.test.cjs`: 10 test hành vi với các nhánh dữ liệu.
- `tests/study-coach-quiz.test.cjs`: kiểm tra xem lại kết quả đã lưu, không đổi dữ
  liệu/điểm và không gọi start/answer/submit.
- `package.json`: đưa test mới vào `test:study-coach`.
- `docs/study-coach-quiz-results.md`: báo cáo này.

## Kiểm tra

- `npx tsc --noEmit`: pass.
- `npm run lint`: pass, 0 lỗi; 14 warning ở các file ngoài phần sửa.
- ESLint riêng toàn bộ file TypeScript/test đã sửa: pass, không warning.
- `npm run build`: pass, tạo đủ 86 trang tĩnh.
- `npm run test:study-coach`: 112/112 pass.
- `git diff --check`: pass.

Test bao gồm: chọn đúng/sai một đáp án; TRUE_FALSE; nhiều đáp án đúng toàn bộ,
thiếu, thừa, vừa thiếu vừa thừa; câu bỏ trống; điền từ; nhiều chú thích chunk;
trích dẫn hợp lệ cần giữ; nguồn có/không có trang; không có nguồn; lời giải lặp
đáp án, JSON hoặc thiếu; nội dung dài; escape HTML; không sửa dữ liệu đầu vào.

Chrome headless đã render component thật và CSS của dự án với fixture riêng tại
1280px và 320px. Không có tràn ngang ở trang hoặc trong nội dung; đã xem ảnh
desktop/mobile, bao gồm phương án dài, chuỗi không có dấu cách và lời giải dài.
Ảnh và fixture ở `../output/quiz-result-ux/` trong workspace chung
(`desktop.png`, `mobile.png`, `visual-checks.json`). Đây là kiểm tra bằng dữ liệu
mẫu; chưa xác minh end-to-end với tài khoản học sinh và dữ liệu backend thật.

## Giới hạn và việc còn lại

Prompt sinh bộ học tập và sinh thêm câu hỏi đã yêu cầu giải thích lý do đúng/sai
dựa trên nguồn. Tuy nhiên `bundle.go:validateBundle` chủ yếu kiểm tra độ dài,
schema và tính hợp lệ của nguồn; chưa kiểm tra chất lượng sư phạm hoặc phát hiện
lời giải diễn đạt lại đáp án. Các dạng lặp gần nghĩa vẫn cần cải thiện ở quy
trình sinh/đánh giá nội dung. Phạm vi đề xuất riêng là cấm ID nội bộ trong lời
giải và đánh giá chất lượng có căn cứ, sau khi kiểm thử bộ prompt; task này
không đổi prompt/backend, gọi AI lúc render hay sinh lại câu hỏi đã lưu.

API Study Coach hiện không cung cấp URL xem tệp tại trang tương ứng, vì vậy không
tạo nút “Xem trong tài liệu”, số trang hoặc đường dẫn giả. Citation gốc, RAG,
chấm điểm, Mastery, độ khó, trọng số và lịch sử đều giữ nguyên. Thay đổi chỉ
ở frontend, không cần migration hoặc cập nhật backend.
