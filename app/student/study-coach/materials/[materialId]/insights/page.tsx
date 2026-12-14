import type { Metadata } from "next";
import { RoleGate } from "@/components/auth/role-gate";
import { StudyCoachInsightsPage } from "@/components/student/study-coach-insights-page";

export const metadata: Metadata = {
  title: "Nhận xét học tập · Study Coach",
  description: "Xem nhận xét học tập theo tài liệu đã chọn.",
};

export default function StudyCoachMaterialInsightsRoute() {
  return (
    <RoleGate allowedRole="STUDENT">
      <StudyCoachInsightsPage />
    </RoleGate>
  );
}
