# Interactive Knowledge Map — bàn giao local 14/12/2026

## Phạm vi và giao diện

Route student host: `/study-coach/materials/:materialId/knowledge-map`, route nội bộ
`/student/study-coach/materials/[materialId]/knowledge-map`. Chỉ sửa frontend LMS
web, giữ nguyên công việc Dashboard/Progress đang có. Không commit/push/deploy.

Giao diện cũ có banner lớn, mô tả của nhiều concept mở cùng lúc, quan hệ ở danh
sách riêng và không có mastery hay khám phá đồ thị. Bản mới gồm:

1. Header gọn, tên tài liệu một lần và tổng quan: chủ đề, concept, trọng tâm,
   quan hệ hợp lệ và số cần ôn (chỉ khi mastery khớp đủ ID).
2. Hai chế độ dùng cùng dữ liệu: Outline accordion và Graph tương tác. Mặc định
   mở chủ đề đầu tiên; có mở/thu gọn tất cả. Mô tả dài chỉ hiện khi chọn concept.
3. Tìm theo tên chủ đề/concept/mô tả, kết hợp importance và mastery. Có xóa lọc,
   đếm kết quả, đánh dấu từ khóa, mở chủ đề chứa kết quả và nút chọn kết quả.
4. Graph khám phá hai cấp: tài liệu/chủ đề, rồi concept trong chủ đề. Có chọn
   phạm vi, về tổng quan, zoom, pan bằng pointer/phím, fit/reset và highlight.
5. Panel chi tiết bên phải desktop; trên mobile là vùng một cột tự cuộn/focus
   đến tiêu đề khi chọn. Có đóng và ẩn/hiện cả cột chi tiết để rộng vùng bản đồ.
6. Mô tả đầy đủ, importance, các liên kết đi/đến, điều hướng liên chủ đề, mastery,
   giải thích bằng chứng và các hành động học tập có thật.

## Component, file và dependency

File mới:

- `lib/study-coach-knowledge.ts`: index dữ liệu, kiểm quan hệ, ghép mastery, tìm
  và lọc, mô hình đồ thị/layout và đường nối.
- `components/student/study-coach-knowledge-graph.tsx`: SVG canvas, điều khiển
  pointer/bàn phím, node dùng Button chung, SearchMark và màu mastery.
- `components/student/study-coach-concept-detail.tsx`: nội dung khái niệm, quan hệ,
  mastery, recommendation đã lưu và hỏi đáp có câu hỏi nháp.
- `tests/study-coach-knowledge.test.cjs`: helper và integration component tests.
- Tài liệu này.

File sửa trong task Knowledge Map:

- `components/student/study-coach-knowledge-map-page.tsx`: orchestration API và explorer.
- `components/student/document-qa-panel.tsx`: prop tùy chọn `initialQuestion`, chỉ
  điền nháp khi mount, giới hạn 1000 ký tự và vẫn chờ học sinh bấm Hỏi.
- `lib/study-coach-progress.ts`: cho helper chọn action nhận các trường material
  cần thiết (id/title/readyForStudy), để tái sử dụng với response Knowledge Map.
- `tests/study-coach-materials.test.cjs`: cập nhật kiểm tra accordion sang panel
  được chọn, giữ kiểm tra lỗi/capability/luồng tài liệu.
- `tests/document-qa-panel.test.cjs`: bảo vệ hành vi nháp không tự gửi AI.
- `package.json`: thêm test Knowledge Map vào script `test:study-coach`.
- `docs/study-coach-ui.md`: liên kết tài liệu Knowledge Map.

Không thêm dependency. Repository chưa có thư viện đồ thị; SVG + React đáp ứng
phạm vi tương tác hiện tại, dữ liệu bundle tối đa 40 concepts/12 topics theo
backend. Layout có memoization, chỉ mở chủ đề đang khám phá và một-hop context.
Không có force simulation, animation liên tục hoặc lưu vị trí node vào DB.
Nếu mở rộng quy mô đáng kể, cần đánh giá lại layout/collision và thư viện chuyên
biệt; không có tuyên bố benchmark hay cải thiện hiệu năng chưa đo.

## Dữ liệu, ID và quan hệ

GET `/study-coach/materials/:id/knowledge-map` cung cấp materialId/mapId/topics/
concepts/relations. Backend tạo concept ID bằng `stableID(bundleID, "concept",
stableKey)` giống GET mastery. Frontend ghép **documentId + conceptId chính xác**,
không ghép theo tên. Concept trùng tên vẫn là các node riêng.

- Document node: materialId. Topic node: topic.id; concept node: concept.id.
- Nét đứt là cấu trúc tài liệu/chủ đề/concept, gồm parentTopicId hợp lệ khi có.
- Nét liền lấy đúng fromConceptId/toConceptId, giữ nhãn type từ backend.
- PREREQUISITE: source là kiến thức nền cho target, có mũi tên source → target.
- PART_OF: source là một phần của target, có mũi tên source → target.
- CAUSES: source dẫn đến target, có mũi tên source → target.
- RELATED_TO và CONTRASTS được biểu diễn không mũi tên, theo ý nghĩa đối xứng;
  panel vẫn giữ nguyên hai đầu quan hệ đã lưu. API không có cờ directed riêng.
- Khi chọn node, các liên kết trực tiếp nổi bật; liên kết khác mờ đi. Panel mô tả
  rõ chiều đi/đến và tên chủ đề của concept liên quan.
- Bộ lọc chọn các concept phù hợp; graph giữ thêm hàng xóm một bước, kể cả khác
  chủ đề/không khớp lọc. Node context có viền đứt và nhãn; không giả làm kết quả lọc.
- ID trùng, self-link, unknown type, đầu mút thiếu, parent thiếu/cycle bị loại
  trong read model; liên kết trùng được gộp ở hiển thị. Có thông báo số mục; không
  sửa/xóa dữ liệu nguồn và không tạo quan hệ ngữ nghĩa thay thế.
- Vị trí node chỉ phục vụ bố cục, không mang nghĩa thứ tự học/tiên quyết.

## Mastery và hoạt động học

GET `/study-coach/mastery?documentId=...` là nguồn state/score/targetDifficulty/
evidence/policy. UI không tính lại mastery, đổi threshold, trọng số hoặc độ khó.

Màu/nhãn: STRONG xanh lá, PROFICIENT xanh dương, DEVELOPING vàng (Đang củng cố),
NEEDS_SUPPORT đỏ, NEW xám (Chưa đủ thông tin đánh giá). Importance dùng sao/sách
và nhãn trọng tâm/bổ trợ, độc lập với mastery. Có thể tắt màu/nhãn học tập trên
outline/graph. Chú giải và chữ giúp tránh phụ thuộc riêng vào màu.

NEW không có % kết luận năng lực; missing/error mastery không bị gán NEW hoặc 0%.
Đánh giá chỉ hiện khi ID khớp. UI học sinh dùng “Mức độ hiểu bài” và hướng dẫn
luyện tập thêm; không đưa số lẻ trọng số hoặc mốc thuật toán lên màn học. Các giá
trị kỹ thuật vẫn giữ nguyên trong API. Mức hiểu bài không phải điểm kiểm tra;
không suy ra tiến bộ theo thời gian từ một state.

API `/study-coach/insights?scope=DOCUMENT&documentId=...` chỉ đọc recommendation
đã lưu khi capability bật. Chỉ dùng insight fresh, đúng document scope, concept ID
hiện có, action type được bật, theo priority backend. Khu vực cuối trang và panel
concept có nhãn **Gợi ý học tiếp** khi có action hợp lệ. Action đầu bị tắt
không che các action hợp lệ phía sau. Không generate insight mới.

Các lối tắt khác ghi rõ phạm vi **toàn bộ tài liệu**:

- `/materials/:id/quiz`
- `/materials/:id/flashcards`
- `/materials/:id/mastery`

Không có nút giả luyện riêng concept. Hỏi AI mở DocumentQaPanel `kind=own` đúng
materialId, với câu hỏi nháp có concept/topic; mount chỉ đọc lịch sử/hạn mức,
không gửi AI. Học sinh chỉnh sửa rồi bấm Hỏi mới dùng pipeline hỏi đáp hiện có.
Chuyển mode, lọc, chọn node và zoom/pan không refetch theo node hoặc gọi Gemini.

## Trạng thái và responsive

Có loading, capability disabled, retry API error, map rỗng, topic không concept,
concept không relation, lọc không kết quả và lỗi mastery độc lập với map. Khi GET
map lỗi, chỉ khi cần mới đọc material để phân biệt pending/processing/failed/
cancelled; không coi mọi 409 là đang xử lý. Source failure dùng thông báo an toàn
hiện có. Stale response bị bỏ qua khi đổi scope/unmount.

Graph canvas giới hạn overflow, pointer pan chỉ trong vùng graph, không khóa
cuộn toàn trang. Nút điều khiển có accessible label và kích thước ít nhất 44px.
Có pan bằng phím mũi tên, +/- và 0; node là Button dùng bàn phím. Outline luôn
là cách tiếp cận thay thế. Mobile chọn concept chuyển focus tới tiêu đề chi tiết.
Không thay StudentShell/navigation của các portal.

## Backend và giới hạn

Không sửa backend, prompt, RAG, StudyBundle, generation, quan hệ đã lưu, công
thức mastery, lịch ôn, grading, auth hay tenancy; không migration.

- Bundle có sourceReferences nội bộ nhưng response Knowledge Map hiện không
  expose chúng. UI ghi rõ chưa có số trang/đoạn trích riêng; không bịa citation
  hay tuyên bố nội dung AI đã kiểm chứng. Hỏi đáp hiện có trả citation sau khi hỏi.
- Chưa có quiz/flashcards lọc riêng concept; vẫn dùng luồng thích ứng của tài liệu.
- Graph dày có thể có giao cắt cạnh; highlight, lọc, zoom và panel liệt kê quan hệ
  giúp đọc. Chưa có collision solver/benchmark trên quy mô ngoài giới hạn bundle.
- Không gọi Gemini thật hay kiểm chất lượng AI trong task này. Không truy cập
  production. Fixture synthetic riêng trong tenant local `coach-ui-review`, không
  đưa fixture hoặc dữ liệu người học vào source.

## Kiểm tra thực tế

Kết quả cuối cùng:

- TypeScript `tsc --noEmit`: PASS.
- ESLint trên các file source Knowledge Map/QA/helper: PASS; Next build cũng qua bước lint/type.
- `npm test`: **602/602 PASS**, không skip.
- `NEXT_DIST_DIR=.next-map-review-build npm run build`: PASS, 86 trang tạo thành công.
- `git diff --check`: PASS.
- Backend local `/readyz`: HTTP 200. Không sửa backend nên không chạy lại Go suite.

Đã kiểm trên browser local
với Go API, PostgreSQL/Redis và fixture mới 3 topics/9 concepts/8 relations:

- Chuyển Outline/Graph, chọn chủ đề/node, đọc đúng quan hệ đi/đến và chuyển sang
  concept của chủ đề khác.
- Kéo graph bằng pointer: transform thay đổi đúng delta; fit trở về góc nhìn vừa.
- Zoom mobile, lọc NEEDS_SUPPORT cho hai nội dung ở hai chủ đề và tìm khái niệm.
- Mastery NEW không hiện 0% hoặc baseline 50% như một kết luận.
- Mở hỏi AI chỉ có nháp, chưa gửi. Hành động quiz/flashcards/progress kiểm route
  và capability bằng component tests; không tạo/nộp bài học thật để kiểm UI.
- 390px: không tràn ngang, chi tiết chuyển focus tới tiêu đề; navigation dưới
  giữ nguyên. Tablet 768px và desktop 1440px cũng không tràn ngang ở các trạng thái đã đo; kiểm tra ẩn/hiện panel và giữ nguyên dữ liệu khi chuyển mode.

Mobile là viewport trình duyệt, chưa kiểm trên thiết bị thật. Không thêm bộ
Playwright E2E tự động; browser interaction là kiểm thử local. Ảnh full-page CDP
không khả dụng trong phiên này; sử dụng ảnh viewport.

Ảnh review local:

- `/tmp/estude-knowledge-map-desktop.jpg`
- `/tmp/estude-knowledge-outline-mobile.jpg`
- `/tmp/estude-knowledge-detail-mobile.jpg`

Trang review: http://student-coach-ui-review.localhost:8091/study-coach/materials/2c9562cd-a12d-4146-a4d2-be8eb8741ea9/knowledge-map
