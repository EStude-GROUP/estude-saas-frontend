import { RoleGate } from "@/components/auth/role-gate";
import { TeacherOnlineSessionPage } from "@/components/online-sessions/student-session-page";

export const metadata = { title: "Chi tiết buổi học online" };

export default function TeacherOnlineSessionDetailPage() {
  return <RoleGate allowedRole="TEACHER"><TeacherOnlineSessionPage /></RoleGate>;
}
