import type { Metadata } from "next";
import { RoleGate } from "@/components/auth/role-gate";
import { TeacherOverviewPage } from "@/components/teacher/teacher-overview-page";

export const metadata: Metadata = {
  title: "Tổng quan giảng viên",
  description: "Việc cần xử lý và kết quả học tập của các lớp phụ trách.",
};

export default function TeacherOverviewRoute() {
  return <RoleGate allowedRole="TEACHER"><TeacherOverviewPage /></RoleGate>;
}
