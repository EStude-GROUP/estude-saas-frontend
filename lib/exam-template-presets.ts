import type { ExamPrintSection } from "@/lib/exam-print-templates";

export interface ExamTemplatePreset { code: string; name: string; subjectName: string; minutes: number; title: string; note: string; sections: ExamPrintSection[] }
const section = (title: string, type: ExamPrintSection["type"], count: number, points: number, instruction = ""): ExamPrintSection => ({ title, type, count, points, instruction });
const choice = (count: number, points: number) => section("Trắc nghiệm nhiều phương án lựa chọn", "SINGLE_CHOICE", count, points);
const tf = () => section("Trắc nghiệm đúng / sai", "TRUE_FALSE_SET", 4, 4, "Mỗi câu có 4 ý a), b), c), d). Xác định tính đúng sai của từng ý.");
const short = (points: number) => section("Trắc nghiệm trả lời ngắn", "SHORT_ANSWER", 6, points);
const source = "Cấu trúc theo Quyết định 764/QĐ-BGDĐT ngày 08/03/2024, áp dụng từ năm 2025. Câu hỏi trong bản xem trước là dữ liệu minh họa.";
const thpt = (code: string, subjectName: string, minutes: number, sections: ExamPrintSection[], note = ""): ExamTemplatePreset => ({ code, name: `THPT · ${subjectName}`, subjectName, minutes, title: "ĐỀ THAM KHẢO THI TỐT NGHIỆP THPT", sections, note: `${source}${note ? ` ${note}` : ""}` });
export const EXAM_TEMPLATE_PRESETS: ExamTemplatePreset[] = [
  { code: "CHECK_15", name: "Kiểm tra 15 phút", subjectName: "Toán học", minutes: 15, title: "KIỂM TRA 15 PHÚT", note: "Gợi ý: 10 câu trắc nghiệm, 1 điểm/câu. Số câu và dạng bài có thể điều chỉnh theo môn, nội dung và yêu cầu đánh giá của trường.", sections: [choice(10, 10)] },
  { code: "CHECK_30", name: "Kiểm tra 30 phút", subjectName: "Toán học", minutes: 30, title: "KIỂM TRA 30 PHÚT", note: "Gợi ý: 12 câu trắc nghiệm (6 điểm) và 2 câu tự luận (4 điểm). Đây là cấu trúc tham khảo, không phải số câu bắt buộc.", sections: [choice(12, 6), section("Tự luận", "ESSAY", 2, 4)] },
  { code: "CHECK_45", name: "Kiểm tra 45 phút", subjectName: "Toán học", minutes: 45, title: "KIỂM TRA 45 PHÚT", note: "Gợi ý: 20 câu trắc nghiệm (5 điểm) và 2 câu tự luận (5 điểm). Điều chỉnh theo ma trận của môn học.", sections: [choice(20, 5), section("Tự luận", "ESSAY", 2, 5)] },
  thpt("THPT_MATH", "Toán học", 90, [choice(12, 3), tf(), short(3)]),
  ...["Vật lí", "Hóa học", "Sinh học", "Địa lí"].map((name,i) => thpt(["THPT_PHYSICS","THPT_CHEMISTRY","THPT_BIOLOGY","THPT_GEOGRAPHY"][i], name, 50, [choice(18, 4.5), tf(), short(1.5)])),
  ...["Lịch sử", "Giáo dục kinh tế và pháp luật", "Công nghệ công nghiệp", "Công nghệ nông nghiệp"].map((name,i) => thpt(["THPT_HISTORY","THPT_ECONOMICS","THPT_TECH_INDUSTRY","THPT_TECH_AGRICULTURE"][i], name, 50, [choice(24, 6), tf()])),
  ...["Khoa học máy tính", "Tin học ứng dụng"].map((direction,i) => thpt(i ? "THPT_IT_APPLIED" : "THPT_IT_CS", `Tin học · ${direction}`, 50, [choice(24, 6), { ...tf(), instruction: `Gồm 2 câu chung và 2 câu theo định hướng ${direction}. Mỗi câu có 4 ý đúng/sai.` }], "Đề gốc có 6 câu đúng/sai: 2 câu chung, 2 câu mỗi định hướng; mẫu này chỉ gồm 4 câu thí sinh phải làm theo định hướng đã chọn.")),
  thpt("THPT_ENGLISH", "Tiếng Anh", 50, [choice(40, 10)]),
  thpt("THPT_LITERATURE", "Ngữ văn", 120, [section("Đọc hiểu", "ESSAY", 5, 4), section("Viết", "ESSAY", 2, 6)], "Gợi ý minh họa: đọc hiểu 5 câu (4 điểm), viết 2 câu (2 + 4 điểm). Quyết định 764 quy định 2 phần Đọc hiểu và Viết; câu hỏi cụ thể tùy đề.")
];
export function presetConfig(code: string) { return EXAM_TEMPLATE_PRESETS.find(p=>p.code===code); }
