# Study Coach — bàn giao dashboard học tập (14/12/2026)

## Phạm vi triển khai

Cập nhật frontend LMS web ở local, gồm dashboard `/study-coach` và tiến độ
`/study-coach/materials/:materialId/mastery` trên student host. Route nội bộ giữ
prefix `/student`. Không thay backend, hợp đồng API, mobile hay production.

Giao diện cũ lặp thư viện và danh sách mastery, đưa hành động học tiếp xuống thấp,
và trình bày bằng chứng có trọng số gần giống số câu đã làm. Nhãn DEVELOPING dễ
bị hiểu là kết luận tiến bộ theo thời gian. Việc chọn action đầu tiên trước khi
kiểm tra capability cũng có thể che mất action hợp lệ phía sau.

## Bố cục mới

- Dashboard: tóm tắt theo kết quả hiện tại, CTA học tiếp, bốn chỉ số, tối đa ba
  hành động, rồi một thư viện thống nhất. Không còn danh sách mastery riêng.
- Thư viện: mỗi tài liệu có trạng thái xử lý, phân bố năm mức nắm vững, số nội dung
  đã đủ bằng chứng, kết quả luyện tập có giới hạn phạm vi và hành động học.
  Thông tin tệp được thu gọn; tên dài xuống dòng và có nội dung đầy đủ trong chi tiết.
- Tìm tên, lọc trạng thái học và sắp xếp ưu tiên/tên/ngày tải trên toàn bộ thư viện
  trước khi chia trang sáu thẻ. Không giả lập sắp xếp theo lần học gần nhất khi API
  không có trường này.
- Tiến độ tài liệu: bốn chỉ số, tóm tắt và hành động phù hợp, phân bố mastery,
  lịch sử bài đã nộp, lọc năm trạng thái và danh sách nội dung. Desktop dùng cột;
  mobile chuyển thành thẻ. Có chú giải bằng chữ ngoài màu sắc.
- Giữ luồng upload, xác nhận, xử lý lại, hủy, xóa có xác nhận, thẻ ghi nhớ,
  luyện câu hỏi, bản đồ kiến thức và tab ôn tập bài kiểm tra.

## Nguồn dữ liệu và phép tổng hợp

| Nội dung UI | Nguồn và ý nghĩa |
| --- | --- |
| Tổng tài liệu | GET materials tất cả các trang; đếm ID duy nhất, đối chiếu meta.total. Không công bố tổng nếu tải thiếu hoặc tổng thay đổi giữa các trang. |
| Tài liệu đã luyện tập | Tài liệu hiện tại, sẵn sàng, có ít nhất một concept với evidenceCount > 0 từ GET mastery. Không bao gồm việc chỉ xem tài liệu hay ôn thẻ. |
| Nội dung đã luyện tập | Số concept có evidenceCount > 0 trong tài liệu. |
| Nội dung đã nắm vững | Đếm state PROFICIENT + STRONG do backend trả về. |
| Nội dung cần ôn lại | Đếm state NEEDS_SUPPORT do backend trả về. |
| Tỷ lệ trả lời đúng | sum(correctCount) / sum(answeredCount) từ các bài đã nộp được GET quizzes/history trả về; không lấy trung bình các phần trăm và không dùng masteryScore. Không có câu đã trả lời thì hiển thị —. |
| Biểu đồ lịch sử | Tối đa 12 bài gần nhất trong lịch sử trả về, sắp theo submittedAt. Mỗi điểm dùng percentage của backend trên totalQuestions, gồm câu bỏ trống; không phải ước lượng mastery theo thời gian. |
| Phân bố/ước lượng mastery | state, masteryScore từ backend; UI chỉ đếm, định dạng phần trăm và vẽ. NEW không hiển thị phần trăm như kết luận năng lực. |
| Bằng chứng theo concept | correctEvidence, incorrectEvidence có thể lẻ; ghi rõ trọng số, không gọi là số câu hoặc lượt. Mốc đủ bằng chứng đọc policy.minimumEvidenceRequired. |
| Hoạt động bổ sung | activity.flashcardSessionCount và quizCompletionCount, không gộp với bằng chứng mastery. |

Thống kê dashboard chỉ nói về các tài liệu hiện tại. Hai tài liệu trùng tên vẫn
phân biệt theo ID; concept ở tài liệu khác nhau không bị gộp thành năng lực môn.
Dữ liệu lỗi/không khả dụng hiển thị — hoặc thông báo, không thay bằng số 0.

## Quy tắc trạng thái học của tài liệu

Các nhãn này chỉ phục vụ tổng hợp UI, không thay đổi state hoặc thuật toán backend.
Chỉ áp dụng cho tài liệu sẵn sàng và có dữ liệu mastery tải thành công.

1. Có NEEDS_SUPPORT: **Cần ôn lại**.
2. Chưa concept nào có evidenceCount > 0: **Chưa luyện câu hỏi** (không kết luận
   học sinh chưa từng xem hoặc ôn flashcard).
3. Tất cả concept đều PROFICIENT/STRONG và tổng > 0: **Đã nắm vững**.
4. Có bằng chứng nhưng chưa concept nào đủ đánh giá: **Chưa đủ thông tin đánh giá**.
5. Các trường hợp còn lại: **Đang học**.

DEVELOPING hiển thị **Đang củng cố**, mô tả trạng thái hiện tại. NEW có màu trung
tính và hướng dẫn luyện thêm, không bị coi là học yếu. Độ khó lấy từ targetDifficulty;
UI không tự nâng độ khó hay sửa phân loại, threshold, grading, lịch ôn hoặc RAG.

## Hành động và recommendation

Ưu tiên nextActions của insight đã lưu còn isFresh, theo priority backend. Kiểm
capability và tài liệu sẵn sàng trước khi lấy tối đa ba hành động, tránh action đầu
tiên bị tắt làm mất các action hợp lệ sau đó. Mỗi tài liệu tối đa một hành động.
Insight cũ, tài liệu đã xóa/chưa sẵn sàng và hoạt động bị tắt không được dùng.

Nếu còn chỗ, thêm lối tắt thẻ thực sự đến hạn (dueCount, không cộng newCount), rồi
lối tắt tài liệu theo trạng thái hiện tại. Các lối tắt ghi rõ **Lối tắt học tập**;
không giả làm recommendation AI hoặc gọi Gemini để viết lời chào/tóm tắt.
Action concept vẫn dẫn vào luồng thích ứng của cả tài liệu; không truyền filter
concept chưa được hỗ trợ. Màn tiến độ ghi rõ giới hạn này.

## File và component

Các file chỉnh sửa:

- `components/student/study-coach-home-page.tsx`
- `components/student/study-coach-mastery-page.tsx`
- `components/student/study-coach-material-library.tsx`
- `lib/study-coach-view.ts`
- `package.json` (thêm bài test vào script Study Coach)
- `tests/study-coach-materials.test.cjs`
- `tests/study-coach-ui.test.cjs`
- `docs/study-coach-ui.md`

Các file mới:

- `lib/study-coach-progress.ts`: tổng hợp chỉ số, trạng thái hiển thị, tải toàn thư
  viện và chọn action đủ điều kiện.
- `components/student/study-coach-progress-ui.tsx`: MasteryDistribution,
  LearningMetrics, PracticeTrend, LearningSkeleton, LearningError,
  AssessmentExplanation; dùng chung giữa dashboard/thư viện/tiến độ.
- `tests/study-coach-progress.test.cjs`: kiểm tra helper với dữ liệu biên.

Tái sử dụng StudentShell, Button, Input, Select, điều hướng portal, API service,
hộp xác nhận và thông báo hiện có. Auth và tenant vẫn do API layer/backend kiểm soát.

## Kiểm chứng local

Kết quả thực tế:

- `tsc --noEmit`: PASS.
- ESLint trên sáu file source thay đổi: PASS; Next build cũng hoàn tất bước lint/type.
- `npm test`: **573/573 PASS**, không skip (gồm Study Coach và regression toàn FE).
- `NEXT_DIST_DIR=.next-coach-review-build npm run build`: PASS, 86 trang tạo thành công.
- `git diff --check`: PASS.
- Backend local `/readyz`: HTTP 200. Không chạy lại Go suite vì không sửa backend.

Browser review dùng
backend Go + PostgreSQL/Redis local và tenant fixture riêng `coach-ui-review`.
Fixture có tài liệu chưa học, dữ liệu thiếu bằng chứng, concept cần ôn/nắm vững,
lịch sử thật qua API, tên dài/trùng tên, processing và failed. Không sao chép dữ
liệu học sinh production, không gửi dữ liệu tới Gemini.

Đã kiểm tra qua trình duyệt: dashboard và tiến độ; tìm kiếm tài liệu trùng tên;
mở tiến độ từ thẻ; lọc nội dung cần ôn; focus bàn phím từ tìm kiếm sang lọc;
responsive 390px, 768px và desktop. Các kích thước đã đo không tràn ngang.
Mobile ở đây là viewport trình duyệt, chưa kiểm thử trên thiết bị thật. Không có
bộ Playwright E2E tự động mới; các thao tác browser là kiểm thử tương tác local.

Ảnh review (đường dẫn local, không đưa fixture/ảnh vào production):

- `/tmp/estude-coach-dashboard-desktop.jpg`
- `/tmp/estude-coach-dashboard-mobile.jpg`
- `/tmp/estude-coach-progress-desktop.jpg`
- `/tmp/estude-coach-progress-mobile.jpg`
- `/tmp/estude-coach-library-mobile.jpg`

## Giới hạn còn lại

- GET quiz history chỉ trả tối đa 100 bài gần nhất, không có phân trang hoặc tổng
  lịch sử đầy đủ. UI ghi rõ phạm vi; không tuyên bố đây là kết quả cả quá trình.
- Backend chưa có lịch sử mastery theo thời gian; biểu đồ chỉ thể hiện kết quả
  từng bài, không suy luận tăng/giảm năng lực khi nội dung và độ khó khác nhau.
- Chưa có quiz lọc riêng concept hoặc thời điểm học gần nhất theo từng tài liệu.
- GET mastery hiện có giới hạn backend (100 bundle, tối đa 3000 mastery rows).
  UI không thay giới hạn; cần backend mở rộng nếu thư viện rất lớn chạm trần này.
- Chưa kiểm thử lại upload byte vào S3, xử lý Gemini hoặc production trong task
  này. Luồng upload/hủy/xóa, quiz, flashcard được bảo vệ bằng các regression test.

## Practice bank and review behavior (December 2026)

- The material detail page on web and mobile offers **Tạo thêm flashcard** and
  **Tạo thêm câu hỏi**. Each action queues a quota-controlled background job;
  reopening the page restores its status. Existing content remains available.
- The first generation targets broader topic coverage (up to 60 cards and 60
  questions). Further batches target 20–30 items when supported by the source,
  with a bank limit of 500 cards and 500 questions per material. Exact and near
  duplicate wording is filtered across batches; prompts also exclude repeated
  ideas. A batch with no accepted new content reports that outcome explicitly.
- Backend migration `035_study_practice_generation.sql` adds supplemental jobs
  and immutable practice batches. The original bundle, concepts, existing item
  positions, review schedules and quiz snapshots remain unchanged. Apply tenant
  migrations and deploy compatible API/worker binaries before releasing clients;
  schema checks require coordinated backend rollout. No production migration is
  performed as part of the source update.
- A flashcard session takes up to 20 unique cards. **Học lại** returns after two
  other cards, **Khó** after five (or earlier at the end of the queue). A difficult
  card appears at most three times per session. **Tốt/Dễ** leave the session;
  progress and session completion count unique completed cards, not repetitions.
  Requeued cards and repetition counts survive local session restoration.
- Server review intervals distinguish all four ratings from their first review:
  Học lại = 1 minute, Khó = 10 minutes, Tốt = 1 day, Dễ = 4 days. Successful
  subsequent reviews extend the interval. The explicit ALL mode intentionally
  permits practice before the scheduled due date.
- Quiz attempts use up to 30 questions, preferring unseen questions, then previous
  mistakes, then less frequently/recently encountered correct questions. Each
  attempt retains its own question snapshot when the bank grows.
- Saved choices remain editable until submission; **Xóa lựa chọn** restores the
  unanswered state. Final submission flushes all multi-select/text drafts before
  grading, including cleared drafts. Failed saves must be retried before grading.
- Answer keys, explanations and source references are exposed in the result only.
  Results highlight selected and correct options and explain distractors. Stored
  historical attempts recover explanations from their original question snapshot.

Validation: backend `bash scripts/test-study-coach.sh` (isolated PostgreSQL +
Redis, race detector), web `npm run test:study-coach`, and mobile coach scenarios
in `tests/student-ui.test.cjs`, plus TypeScript checks for both clients.

## Interactive Knowledge Map

Bản đồ kiến thức tương tác, mapping ID/quan hệ, tích hợp mastery và kiểm thử local:
[Study Coach Knowledge Map](study-coach-knowledge-map.md).

## Rút gọn chú thích UI (local)

Dashboard bỏ lời dẫn và chú thích lặp dưới các chỉ số. Thư viện giữ thông báo
thiếu dữ liệu và phạm vi lịch sử; bỏ diễn giải tìm kiếm thông thường. Tiến độ
thu giải thích biểu đồ vào “Cách đọc biểu đồ”. Knowledge Map thu chú giải và
bằng chứng vào mục mở rộng; panel bỏ lời dẫn lặp, giữ hướng quan hệ và nguồn.
Khi panel khái niệm đang hiện, các nút học tài liệu không lặp lại ở cuối trang.
Quiz, flashcards, phân tích và tạo thêm nội dung cũng rút gọn hướng dẫn tĩnh.
Không đổi nội dung AI, thuật toán, số liệu, luồng học hoặc API. Chưa push/deploy.

Kiểm tra lượt rút gọn: 97/97 tests Study Coach PASS; TypeScript, ESLint và Next
production build PASS. FE/BE local HTTP 200. Chưa xác minh lại bằng hình ảnh vì
trình duyệt của phiên không khả dụng.

## Câu chữ dành cho học sinh

Phạm vi: dashboard, thư viện/chi tiết tài liệu, bản đồ/chi tiết nội dung kiến thức,
thẻ ghi nhớ, bài luyện/kết quả, tiến độ, nhận xét, ôn tập bài kiểm tra và hỏi đáp AI.
Giữ các chỉnh sửa rút gọn UI trước đó. Chưa commit, push hoặc deploy.

Không có translation catalogue/i18n chung cho Study Coach hiện tại. Câu chữ tĩnh
được sửa ở component/helper gốc; tên biến, enum, API, dữ liệu lưu và thuật toán
không đổi. `lib/study-coach-copy.ts` chuẩn hóa ba template nhận xét backend đã có
và các thuật ngữ tiếng Anh trong nhận xét; không viết lại câu hỏi, đáp án, nội
dung kiến thức hay trích dẫn. Không sửa prompt AI hoặc gọi Gemini trong task.

### Thuật ngữ và ví dụ trước/sau

| Trước | Sau | Ngữ cảnh |
| --- | --- | --- |
| Khái niệm | Nội dung kiến thức | Tên mục và nhãn UI, không sửa tên kiến thức trong dữ liệu |
| Ước lượng 71% | Mức hiểu bài: 71% | Giữ số backend; phần giải thích nêu không phải điểm ở trường |
| Cần thêm bằng chứng · hiện 0,5/3 | Hãy luyện tập thêm để được đánh giá | Không biến trọng số thành số câu |
| Mỗi khái niệm cần ít nhất 3 lượt đánh giá | Dựa trên kết quả luyện tập của bạn | Không gọi mốc trọng số là số lượt |
| AI đang phân tích tài liệu | Đang chuẩn bị nội dung học tập | Loading/trạng thái |
| Tạo thêm flashcard | Tạo thêm thẻ ghi nhớ | Nút giữ cùng hành động |
| Xem phân tích học tập | Xem nhận xét học tập | Khác nút Xem tiến độ, giữ đúng đích |
| Đề xuất từ hệ thống | Gợi ý học tiếp | Không thay cách chọn/sắp action |
| Hoàn thành phiên học | Bạn đã ôn xong lượt này | Không hiện hoàn thành trước phản hồi thành công |
| Cảnh báo kết quả học tập | Nội dung nên ôn lại | Tab ôn tập bài kiểm tra |
| Kết quả có độ bất định | Đây là nhận xét tham khảo | Chỉ template đã biết, giữ giới hạn so với đánh giá giáo viên |
| Lỗi provider/network/SQL thô | Chưa gửi được… / kiểm tra mạng / thử lại / nhờ thầy cô | Error boundary theo status/code, không đổi kết quả request |

Giữ các mức STRONG/PROFICIENT/DEVELOPING/NEEDS_SUPPORT/NEW từ backend. Mức hiện tại
không biến thành kết luận tiến bộ. NEW không phải học yếu; lỗi tải đánh giá không
đồng nghĩa chưa học. Tỷ lệ trả lời đúng giữ mẫu số câu đã trả lời trong bài đã nộp;
biểu đồ dùng tổng số câu gồm bỏ trống, ghi rõ riêng. Giới hạn 100 bài gần nhất vẫn
được hiển thị khi áp dụng. Không tính lại bất kỳ số liệu nào.

### Giải thích theo mức độ cần thiết

- Nội dung chính: mức hiểu bài, việc nên làm tiếp, kết quả đã nộp và lỗi có hướng dẫn.
- Mục mở rộng “Study Coach đánh giá bạn như thế nào?”: tỷ lệ trả lời đúng, mức hiểu
  bài không phải điểm chính thức, thẻ ghi nhớ và tình trạng cần luyện tập thêm.
- “Tìm hiểu thêm về cách đánh giá”/“Cách đọc biểu đồ”/“Chú giải bản đồ”: phạm vi tài
  liệu, khác biệt độ khó giữa các bài, màu/quan hệ và kết quả hiện tại so với thay
  đổi qua thời gian. Không yêu cầu người học hiểu thuật toán để sử dụng.
- Trọng số bằng chứng, mốc minimumEvidenceRequired và phân loại vẫn nằm trong API
  và tài liệu kỹ thuật, không hiển thị số lẻ như số câu hay lượt học.

### File chính của lượt viết lại

- `lib/study-coach-copy.ts` (mới), `lib/study-coach-view.ts`,
  `lib/study-coach-progress.ts`, `lib/document-qa-view.ts`, `lib/document-qa-api.ts`.
- `components/student/study-coach-{home-page,material-library,material-detail-page,
  practice-generation,knowledge-map-page,knowledge-graph,concept-detail,mastery-page,
  progress-ui,insights-page}.tsx`.
- `components/student/student-{flashcards-page,quiz-page,review-page,
  practice-attempt-result-page}.tsx`, `components/student/document-qa-panel.tsx`.
- Tiêu đề route insights và knowledge-map trong `app/student/study-coach/`.
- Các test Study Coach/hỏi đáp cập nhật selector/nhãn; thêm
  `tests/study-coach-copy.test.cjs` kiểm lỗi kỹ thuật không rò lên UI, giới hạn nguồn
  và nhận xét cũ được chuẩn hóa mà không bịa kết quả/tiến bộ.

### Nội dung giữ nguyên và giới hạn

Nội dung do AI tạo, lời giải, đáp án, định nghĩa, trích dẫn và tên nội dung được
giữ nguyên. Chúng có thể còn dùng từ chuyên môn của môn học; thay tự động có thể
làm sai nghĩa. Văn phong của nhận xét AI tự do chưa được kiểm soát hoàn toàn;
chỉ chuyển thuật ngữ/template đã xác định. Muốn chuẩn hóa sâu hơn cần xem xét
prompt riêng, ngoài phạm vi task này. Log/chẩn đoán backend hiện có không đổi.

Cấu trúc responsive không thiết kế lại; nút và nhãn dài vẫn dùng wrap/chiều cao
linh hoạt hiện có. Browser của phiên không khả dụng nên chưa kiểm tra trực tiếp
lại desktop/mobile hoặc có ảnh mới. Không báo responsive đã pass khi chưa xem.
Kết quả kiểm tra của lượt viết lại:

- Toàn bộ frontend: `npm test` **605/605 PASS**.
- Sau khi bổ sung câu nhắc chờ cho hàng đợi AI bận: bộ copy + hỏi đáp
  **34/34 PASS**, gồm kiểm tra không đổ lỗi học sinh hoặc nhầm với hết lượt hỏi.
- TypeScript `tsc --noEmit`, ESLint trên các file liên quan và Next production
  build: PASS (kiểm tra lại bản cuối sau khi build sinh types).
- `git diff --check`: PASS. API trường local và backend readiness: HTTP 200.
- Chưa chạy lại browser desktop/mobile vì công cụ browser báo không khả dụng.
  Không có ảnh mới; không dùng ảnh cũ để minh họa như bản đã kiểm chứng.
- Không chạy Go suite vì không sửa backend; không migration, gọi Gemini, commit,
  push hoặc deploy production trong lượt này.

## Khung Hỏi AI theo tài liệu (21/12/2026)

- `DocumentQaWorkspace` dùng chung cho chi tiết tài liệu, bản đồ kiến thức,
  thẻ ghi nhớ và tài liệu trong môn học. Nút **Hỏi AI** mở chat thay cho khối
  hỏi đáp nằm sâu trong trang. Chưa mở chat thì chưa tải lịch sử.
- Lịch sử tải bằng `limit=20&offset=0`; cuộn lên hoặc bấm **Xem câu hỏi cũ hơn**
  mới lấy trang kế tiếp. Dùng `pagination.nextOffset` và giữ mốc `before` từ
  API, không tăng offset khi có câu mới. Chèn câu cũ giữ vị trí đọc, chống
  tải đồng thời/trùng ID; lỗi trang cũ giữ nguyên chat và cho thử lại.
- Desktop từ 1024px: chat ở cột bên phải, lịch sử cuộn riêng, ô nhập ở cuối.
  Khi thu gọn, nút nổi mở lại câu hỏi đang soạn. Dưới 1024px: dùng dialog
  toàn màn hình, giữ focus trong chat, khóa cuộn nền và hỗ trợ Escape/đóng.
  Chiều cao theo visual viewport để ô nhập thích ứng khi bàn phím hiện.
- Header luôn ghi **Nguồn đang hỏi** và tên tài liệu. Đổi tài liệu tạo panel
  mới, không mang bản nháp từ nguồn khác sang. Trích dẫn có thể thu/mở;
  bấm số nguồn sẽ mở đoạn trích ngay trong chat.
- Nút hỏi tại nội dung kiến thức/thẻ ghi nhớ chỉ điền bản nháp có thể sửa,
  không tự gửi. Bản đồ chuyển cột theo chiều rộng còn lại khi chat mở.
- Bấm gửi sẽ đưa câu hỏi vào chat và xóa ô nhập ngay; trạng thái đang trả lời
  hoặc chờ AI nằm dưới câu hỏi. Khi nhận kết quả, thay phần chờ bằng câu trả
  lời đã lưu, không thêm câu hỏi trùng. Nếu gửi lỗi hoặc đóng chat khi đang
  chờ, khôi phục nội dung vào ô nhập để sửa/thử lại với cùng mã yêu cầu.
- Đóng chat hủy request phía trình duyệt và vòng chờ tự thử lại; không cam kết
  hủy xử lý đã bắt đầu trên server. Mở lại sẽ tải lịch sử để đối chiếu. Thử lại
  cùng câu hỏi sau lỗi giữ clientRequestId để dùng kết quả đã lưu nếu có.
  Gửi câu hỏi bị khóa khi lịch sử chưa tải thành công, có nút tải lại.
- Không đổi endpoint, giới hạn hỏi hay logic truy xuất tài liệu phía backend.
  Có sửa một chú thích kiểu trả về trong quiz để kiểm tra TypeScript toàn app
  qua được; không đổi hành vi trả lời/chấm bài.

Kiểm chứng: 771/771 test frontend PASS; TypeScript, ESLint các file source thay
đổi và Next production build PASS. Chrome chạy component thật với API fixture
riêng: mở/đóng, giữ bản nháp, gửi, nguồn own/course, mở trích dẫn, Escape,
cuộn desktop và đổi viewport 390/768/1024/1440px không tràn ngang. Đây là kiểm
tra trình duyệt với dữ liệu mẫu; chưa kiểm thử bàn phím trên điện thoại thật,
chưa gọi lại Gemini hoặc kiểm tra production. Chưa commit/push/deploy.
