import { authenticatedBlobRequest, authenticatedRequest } from "@/lib/auth-api";
import type { GradePolicy } from "@/types/gradebook";

export type CourseStatus = "DRAFT" | "OPEN" | "CLOSED" | "ARCHIVED";
export type CourseEnrollmentMode = "CLASS_ROSTER" | "MANUAL";
export type CourseTeacherRole = "PRIMARY_TEACHER" | "CO_TEACHER";

export interface CourseOffering {
  id: string;
  revision: number;
  academicYearId: string;
  termId: string;
  primaryClassId: string;
  subjectId: string;
  sectionKey: string;
  displayName: string;
  displayNameOverride: string | null;
  enrollmentMode: CourseEnrollmentMode;
  status: CourseStatus;
  readyForOpen: boolean;
  schoolClass?: { id: string; code: string; name: string; gradeLevelId?: string | null };
  subject?: { id: string; code: string; name: string; vietnameseName: string | null; isActive?: boolean };
  term?: { id: string; name: string; status: string };
  academicYear?: { id: string; name: string };
  activeTeachers: Array<{ teacherId: string; role: CourseTeacherRole }>;
  activeStudentCount: number;
  /** A draft cancelled by an administrator; stored as ARCHIVED for history. */
  cancelled?: boolean;
}

export interface CourseConfigurationInput {
  revision: number;
  displayNameOverride?: string;
  status?: CourseStatus;
  teachers?: Array<{ teacherId: string; role: CourseTeacherRole }>;
  studentIds?: string[];
  gradebook?: GradePolicy & { revision: number };
}

export interface CourseMembers {
  teachers: Array<{
    id: string; teacherId: string; role: CourseTeacherRole;
    effectiveFrom: string; effectiveTo: string | null;
    user: { id: string; fullName: string; accountName: string } | null;
  }>;
  enrollments: Array<{
    id: string; studentId: string; status: "ACTIVE" | "WITHDRAWN";
    enrolledAt: string; withdrawnAt: string | null;
    user: { id: string; fullName: string; accountName: string } | null;
  }>;
}

export interface CourseOfferingFilter {
  academicYearId?: string; termId?: string; classId?: string; subjectId?: string; teacherId?: string; gradeLevelId?: string;
  status?: CourseStatus | ""; cancelled?: boolean; noPrimaryTeacher?: boolean; search?: string;
}
export interface CourseOfferingPage { items: CourseOffering[]; total: number; offset: number; limit: number }
export interface CourseImportResult {
  totalRows: number; createdCount: number; failedCount: number;
  errors: Array<{ row: number; code?: string; message: string }>;
}

export interface CourseIssue { courseId: string; name: string; message: string }
export interface CourseBulkResult { changedCount: number; skippedCount: number; errors: CourseIssue[] }
export interface CourseCopyResult { sourceCount: number; createdCount: number; skippedCount: number; errors: CourseIssue[]; warnings: CourseIssue[] }
/** The server limit for one bulk status request. */
export const maxBulkCourses = 200;

function pageQuery(filter: CourseOfferingFilter, offset: number, limit: number) {
  const params = new URLSearchParams({ offset: String(offset), limit: String(limit) });
  for (const [key, value] of Object.entries(filter)) {
    if (value === true) params.set(key, "true");
    else if (typeof value === "string" && value.trim()) params.set(key, value.trim());
  }
  return params.toString();
}

/** The Excel export takes the same filters as the list. */
export const courseExportPath = (filter: CourseOfferingFilter) => `/course-offerings/export?${pageQuery(filter, 0, 500)}`;

const path = (id: string) => `/course-offerings/${encodeURIComponent(id)}`;
const json = (method: string, body: unknown): RequestInit => ({ method, body: JSON.stringify(body) });

export const courseOfferingApi = {
  readiness: () => authenticatedRequest<{ dbPrepared: boolean; cutoverReady: boolean }>("/course-offerings/readiness"),
  list: () => authenticatedRequest<CourseOffering[]>("/course-offerings"),
  /** Administrator list: filtering, search and paging run on the server. */
  page: (filter: CourseOfferingFilter, offset: number, limit: number) =>
    authenticatedRequest<CourseOfferingPage>(`/course-offerings/page?${pageQuery(filter, offset, limit)}`),
  /** Every course matching the filter, fetched page by page (for summaries). */
  async listAll(filter: CourseOfferingFilter): Promise<CourseOffering[]> {
    const rows: CourseOffering[] = [];
    for (let offset = 0; ; offset += 500) {
      const result = await courseOfferingApi.page(filter, offset, 500);
      rows.push(...result.items);
      if (!result.items.length || rows.length >= result.total) return rows;
    }
  },
  cancelDraft: (id: string, reason: string) =>
    authenticatedRequest<CourseOffering>(`${path(id)}/cancel`, json("POST", { reason })),
  bulkStatus: (action: "open" | "close", courseIds: string[]) =>
    authenticatedRequest<CourseBulkResult>("/course-offerings/bulk-status", json("POST", { action, courseIds })),
  copy: (input: { sourceTermId: string; targetTermId: string; classId?: string; copyTeachers: boolean }) =>
    authenticatedRequest<CourseCopyResult>("/course-offerings/copy", json("POST", input)),
  importTemplate: () => authenticatedBlobRequest("/course-offerings/import-template"),
  get: (id: string) => authenticatedRequest<CourseOffering>(path(id)),
  members: (id: string) => authenticatedRequest<CourseMembers>(`${path(id)}/members`),
  create: (input: { termId: string; primaryClassId: string; subjectId: string;
    displayNameOverride?: string; teachers?: Array<{ teacherId: string; role: CourseTeacherRole }>; gradebook?: GradePolicy }) =>
    authenticatedRequest<CourseOffering>("/course-offerings", json("POST", { ...input, sectionKey: "MAIN", enrollmentMode: "CLASS_ROSTER" })),
  update: (id: string, displayNameOverride: string) =>
    authenticatedRequest<CourseOffering>(path(id), json("PATCH", { displayNameOverride })),
  configure: (id: string, input: CourseConfigurationInput) =>
    authenticatedRequest<CourseOffering>(`${path(id)}/configuration`, json("PATCH", input)),
  assignTeacher: (id: string, teacherId: string, role: CourseTeacherRole) =>
    authenticatedRequest(`${path(id)}/teachers`, json("POST", { teacherId, role })),
  replacePrimary: (id: string, teacherId: string) =>
    authenticatedRequest(`${path(id)}/primary-teacher`, json("POST", { teacherId })),
  endTeacher: (id: string, teacherId: string) =>
    authenticatedRequest(`${path(id)}/teachers/${encodeURIComponent(teacherId)}`, { method: "DELETE" }),
  enroll: (id: string, studentId: string) =>
    authenticatedRequest(`${path(id)}/students`, json("POST", { studentId })),
  withdraw: (id: string, studentId: string) =>
    authenticatedRequest(`${path(id)}/students/${encodeURIComponent(studentId)}`, { method: "DELETE" }),
  transition: (id: string, action: "open" | "close" | "archive") =>
    authenticatedRequest(`${path(id)}/${action}`, json("POST", {})),
};
