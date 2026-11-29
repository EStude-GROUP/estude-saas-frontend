import { authenticatedBlobRequest, authenticatedRequest } from "@/lib/auth-api";
import type { DashboardOverview, TeacherOverview } from "@/types/dashboard";

export const dashboardService = {
  getOverview(): Promise<DashboardOverview> {
    return authenticatedRequest<DashboardOverview>("/dashboard/overview");
  },
  /** The overview as an Excel workbook (class summaries, grade sheet, alerts, question analysis). */
  exportTeacherReport(): Promise<Blob> {
    return authenticatedBlobRequest("/dashboard/teacher-overview/export");
  },
  getTeacherOverview(): Promise<TeacherOverview> {
    return authenticatedRequest<TeacherOverview>("/dashboard/teacher-overview");
  },
};
