import { authenticatedRequest } from "@/lib/auth-api";
import type { PaperMeta } from "@/components/assessment/exam-paper";

export type SchoolNameMode = "CURRENT" | "HIDDEN" | "CUSTOM";
export type PrintDateMode = "EXAM" | "HIDDEN" | "CUSTOM";
export interface ExamPrintSection {
  title: string;
  instruction: string;
  type: "SINGLE_CHOICE" | "TRUE_FALSE_SET" | "SHORT_ANSWER" | "ESSAY";
  count: number;
  /** Total points for the section, not points per question. */
  points: number;
}
export interface ExamPrintTemplateConfig {
  subjectName?: string;
  structureCode?: string;
  structureNote?: string;
  sections?: ExamPrintSection[];
  title: string;
  subtitle: string;
  schoolMode: SchoolNameMode;
  customSchoolName: string;
  dateMode: PrintDateMode;
  customDate: string;
  timeMode: PrintDateMode;
  customTime: string;
  /** Zero inherits the exam's duration. */
  durationMinutes: number;
  fontSize: number;
  showCandidateInfo: boolean;
  showCode: boolean;
  showQuestionCount: boolean;
  showAnswerSheet: boolean;
  showAnswerKey: boolean;
  footerText: string;
}
export interface ExamPrintTemplate {
  id: string;
  name: string;
  config: ExamPrintTemplateConfig;
  isDefault: boolean;
  revision: number;
  createdAt: string;
  updatedAt: string;
}
export type ExamPrintTemplateInput = Pick<ExamPrintTemplate, "name" | "config" | "isDefault" | "revision">;

export const defaultExamPrintConfig: ExamPrintTemplateConfig = {
  title: "", subtitle: "", schoolMode: "CURRENT", customSchoolName: "",
  dateMode: "EXAM", customDate: "", timeMode: "HIDDEN", customTime: "",
  durationMinutes: 0, fontSize: 13, showCandidateInfo: true, showCode: true,
  showQuestionCount: true, showAnswerSheet: true, showAnswerKey: true,
  footerText: "Thí sinh không được sử dụng tài liệu. Cán bộ coi kiểm tra không giải thích gì thêm.",
};

export function validExamPrintConfig(config: ExamPrintTemplateConfig): boolean {
  const sections = config.sections ?? [];
  if ((config.subjectName?.length ?? 0) > 100 || (config.structureCode?.length ?? 0)>50 || (config.structureNote?.length ?? 0)>1000 || sections.length>10 || sections.reduce((sum,s)=>sum+s.count,0)>200 || sections.some(s=>!s.title.trim() || s.title.length>200 || s.instruction.length>2000 || !["SINGLE_CHOICE","TRUE_FALSE_SET","SHORT_ANSWER","ESSAY"].includes(s.type) || !Number.isInteger(s.count) || s.count<1 || s.count>200 || !Number.isFinite(s.points) || s.points<=0 || s.points>100)) return false;
  const date = config.customDate;
  const validDate = !date || /^\d{4}-\d{2}-\d{2}$/.test(date) && !Number.isNaN(Date.parse(date)) && new Date(date).toISOString().slice(0, 10) === date;
  return [config.title, config.subtitle, config.customSchoolName].every((value) => value.length <= 200) && config.footerText.length <= 1000 &&
    ["CURRENT", "HIDDEN", "CUSTOM"].includes(config.schoolMode) && (config.schoolMode !== "CUSTOM" || !!config.customSchoolName.trim()) &&
    ["EXAM", "HIDDEN", "CUSTOM"].includes(config.dateMode) && ["EXAM", "HIDDEN", "CUSTOM"].includes(config.timeMode) &&
    validDate && (config.dateMode !== "CUSTOM" || !!date) &&
    (!config.customTime || /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(config.customTime)) && (config.timeMode !== "CUSTOM" || !!config.customTime) &&
    Number.isInteger(config.durationMinutes) && config.durationMinutes >= 0 && config.durationMinutes <= 1440 &&
    Number.isInteger(config.fontSize) && config.fontSize >= 12 && config.fontSize <= 14;
}

export function examPrintMeta(config: ExamPrintTemplateConfig, exam: { title: string; subjectName: string; minutes: number; startsAt?: string }, schoolName: string, timezone = "Asia/Ho_Chi_Minh"): PaperMeta {
  let date = "", time = "";
  if (config.dateMode === "CUSTOM" && config.customDate) date = config.customDate.split("-").reverse().join("/");
  if (config.timeMode === "CUSTOM") time = config.customTime;
  if (exam.startsAt && !Number.isNaN(Date.parse(exam.startsAt))) {
    const instant = new Date(exam.startsAt);
    let zone = timezone;
    try { new Intl.DateTimeFormat("vi-VN", { timeZone: zone }); } catch { zone = "Asia/Ho_Chi_Minh"; }
    if (config.dateMode === "EXAM") date = new Intl.DateTimeFormat("vi-VN", { timeZone: zone, day: "2-digit", month: "2-digit", year: "numeric" }).format(instant);
    if (config.timeMode === "EXAM") time = new Intl.DateTimeFormat("vi-VN", { timeZone: zone, hour: "2-digit", minute: "2-digit", hour12: false }).format(instant);
  }
  return { title: config.title.trim() || exam.title, subjectName: exam.subjectName,
    minutes: config.durationMinutes || exam.minutes, subtitle: config.subtitle,
    schoolName: config.schoolMode === "CURRENT" ? schoolName : config.schoolMode === "CUSTOM" ? config.customSchoolName : "",
    examDate: date, examTime: time, fontSize: config.fontSize, showCandidateInfo: config.showCandidateInfo,
    showCode: config.showCode, showQuestionCount: config.showQuestionCount, footerText: config.footerText };
}

export const examPrintTemplateService = {
  list: () => authenticatedRequest<ExamPrintTemplate[]>("/exam-print-templates"),
  create: (input: ExamPrintTemplateInput) => authenticatedRequest<ExamPrintTemplate>("/exam-print-templates", { method: "POST", body: JSON.stringify(input) }),
  update: (id: string, input: ExamPrintTemplateInput) => authenticatedRequest<ExamPrintTemplate>(`/exam-print-templates/${encodeURIComponent(id)}`, { method: "PUT", body: JSON.stringify(input) }),
  remove: (id: string, revision: number) => authenticatedRequest<ExamPrintTemplate>(`/exam-print-templates/${encodeURIComponent(id)}`, { method: "DELETE", body: JSON.stringify({ revision }) }),
};
