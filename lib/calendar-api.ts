import { authenticatedRequest } from '@/lib/auth-api';
import type { CalendarResponse } from '@/types/calendar';

export const calendarService = {
  teacherMonth(from: string, to: string): Promise<CalendarResponse> {
    const query = new URLSearchParams({ from, to });
    return authenticatedRequest(`/teacher/calendar?${query}`, { headers: { "X-Course-Offering-ID": "" } });
  },
  month(from: string, to: string): Promise<CalendarResponse> {
    const query = new URLSearchParams({ from, to });
    return authenticatedRequest(`/student/calendar?${query}`);
  },
};
