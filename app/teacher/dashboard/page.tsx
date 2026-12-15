import type { Metadata } from 'next';
import { RoleGate } from '@/components/auth/role-gate';
import { StaffDashboardView } from '@/components/dashboard/staff-dashboard-view';

export const metadata: Metadata = {
  title: 'Lịch giảng dạy',
  description: 'Theo dõi thời khóa biểu giảng dạy và các môn học được phân công.',
};

export default function TeacherDashboardPage() {
  return (
    <RoleGate allowedRole="TEACHER">
      <StaffDashboardView />
    </RoleGate>
  );
}
