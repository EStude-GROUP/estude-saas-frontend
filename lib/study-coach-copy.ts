/** Presentation only. Never rewrite lesson content, questions, answers or quotes. */
const savedInsightCopy: Record<string, string> = {
  "Chưa đủ bằng chứng để kết luận. Hãy làm thêm bài ôn tập; tự đánh giá flashcard không làm tăng mastery.": "Hãy làm thêm bài luyện để biết bạn đã hiểu bài đến đâu. Thẻ ghi nhớ giúp bạn ôn bài; kết quả bài luyện giúp cập nhật mức độ hiểu bài.",
  "Gợi ý dựa trên lịch sử ôn tập. Kết quả có độ bất định và không thay thế đánh giá của giáo viên.": "Gợi ý này dựa vào các lần ôn tập của bạn. Đây là nhận xét tham khảo, không thay thế đánh giá của giáo viên.",
  "Dựa trên đáp án bài ôn tập đã nộp; không phải điểm đánh giá chính thức": "Dựa trên bài luyện bạn đã nộp, không phải điểm số chính thức ở trường.",
};
export function studentInsightText(value: string): string {
  return savedInsightCopy[value] ?? value
    .replace(/\bconcepts?\b/gi, "nội dung kiến thức")
    .replace(/\bquizzes?\b/gi, "bài luyện")
    .replace(/\bflashcards?\b/gi, "thẻ ghi nhớ")
    .replace(/\bmastery\b/gi, "mức độ hiểu bài")
    .replace(/\binsights?\b/gi, "nhận xét học tập")
    .replace(/\bprogress\b/gi, "thay đổi kết quả học tập");
}
