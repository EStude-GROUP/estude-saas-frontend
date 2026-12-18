import type { ExamPrintTemplate } from "@/lib/exam-print-templates";
import type { ExamSetSection } from "@/lib/ai-exam-set-workspace";

export type ExamSetTemplate = Pick<ExamPrintTemplate, "id" | "name" | "revision" | "config">;

export function examSetTemplateStructure(template: ExamSetTemplate, fallbackMinutes: number): { sections: ExamSetSection[]; minutes: number } {
  const source = template.config.sections ?? [];
  if (!source.length) throw new Error("Mẫu này chưa có cấu trúc câu hỏi. Quản trị viên cần cấu hình các phần trước.");
  const minutes = template.config.durationMinutes || fallbackMinutes;
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 600) throw new Error("Bộ đề AI hỗ trợ thời lượng từ 1 đến 600 phút.");
  if (source.length > 10 || source.reduce((sum, section) => sum + section.count, 0) > 200) throw new Error("Bộ đề AI hỗ trợ tối đa 10 phần và 200 câu.");
  const sections = source.map((section, index): ExamSetSection => {
    const pointsEach = section.points / section.count;
    if (!section.title.trim() || !["SINGLE_CHOICE", "TRUE_FALSE_SET", "SHORT_ANSWER", "ESSAY"].includes(section.type) || !Number.isInteger(section.count) || section.count < 1 || !Number.isFinite(pointsEach) || pointsEach <= 0 || pointsEach > 10)
      throw new Error("Cấu trúc mẫu cần số câu hợp lệ và điểm mỗi câu lớn hơn 0, không quá 10.");
    return { key: `template-p${index + 1}`, title: section.title, type: section.type, count: section.count, pointsEach, difficulty: "MIXED", enabled: true };
  });
  return { sections, minutes };
}
