import type { UserRole } from "@/types/auth";

export type DashboardTone =
  | "brand"
  | "cyan"
  | "emerald"
  | "amber"
  | "rose"
  | "violet";

export interface DashboardMetric {
  key: string;
  label: string;
  value: number;
  helper: string;
  tone: DashboardTone;
}

export interface DashboardOverview {
  role: Extract<UserRole, "ADMIN" | "TEACHER">;
  generatedAt: string;
  academicContext: {
    academicYear: string | null;
    term: string | null;
  };
  metrics: DashboardMetric[];
  growth: Array<{
    label: string;
    students: number;
    teachers: number;
  }>;
  attention: Array<{
    key: string;
    title: string;
    description: string;
    count: number;
    href: string;
    severity: "info" | "warning" | "critical";
  }>;
  coverage: Array<{
    id: string;
    code: string;
    name: string;
    students: number;
    assignments: number;
  }>;
  recentActivity: Array<{
    id: string;
    title: string;
    description: string;
    occurredAt: string;
    href: string;
    category: "user" | "exam";
  }>;
  upcomingExams: Array<{
    id: string;
    title: string;
    subjectName: string;
    className: string;
    startsAt: string;
    endsAt: string;
  }>;
}

export interface TeacherGradeItem {
  examId: string;
  title: string;
  className: string;
  subjectName: string;
  pending: number;
  oldestAt: string;
}

export interface TeacherClosingItem {
  examId: string;
  title: string;
  className: string;
  subjectName: string;
  endsAt: string;
  recipients: number;
  submitted: number;
  notDone: number;
}

export interface TeacherExamPoint {
  examId: string;
  title: string;
  endsAt: string;
  average: number | null;
  passRate: number | null;
  graded: number;
  recipients: number;
}

export interface TeacherGroupStat {
  classId: string;
  subjectId: string;
  className: string;
  subjectName: string;
  students: number;
  exams: number;
  graded: number;
  /** Average score on a 10-point scale. */
  average: number | null;
  /** Share of results that passed, 0 to 1. */
  passRate: number | null;
  distribution: { excellent: number; good: number; average: number; weak: number };
  recent: TeacherExamPoint[];
}

export interface TeacherAlertReason {
  kind: "DECLINING" | "MISSED" | "ABSENT";
  detail: string;
}

export interface TeacherStudentAlert {
  studentId: string;
  name: string;
  code: string;
  className: string;
  reasons: TeacherAlertReason[];
}

export interface TeacherQuestionInsight {
  questionId: string;
  content: string;
  type: string;
  answered: number;
  /** Share of students who answered correctly, 0 to 1. */
  accuracy: number;
  exams: number;
  flag: "TOO_DIFFICULT" | "OFTEN_WRONG" | "TOO_EASY";
  wrongChoice: { label: string; share: number } | null;
}

export interface TeacherOverview {
  generatedAt: string;
  toGradeTotal: number;
  toGrade: TeacherGradeItem[];
  closingSoon: TeacherClosingItem[];
  openSupport: number;
  groups: TeacherGroupStat[];
  attentionTotal: number;
  attention: TeacherStudentAlert[];
  hardQuestions: TeacherQuestionInsight[];
  easyQuestions: TeacherQuestionInsight[];
  passMarkNotice: string;
}
