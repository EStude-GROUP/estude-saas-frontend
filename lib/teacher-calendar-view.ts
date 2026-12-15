import type { CalendarEvent } from "@/types/calendar";
import { calendarDay, calendarEventTime, calendarTime } from "@/lib/calendar-view";

export interface TeacherCalendarEntry {
  event: CalendarEvent;
  time: string;
  label: string;
}

export function teacherCalendarEntries(events: CalendarEvent[], day: string, zone: string): TeacherCalendarEntry[] {
  const entries: TeacherCalendarEntry[] = [];
  for (const event of events) {
    if (event.type === "ONLINE_SESSION") {
      const time = calendarEventTime(event, day, zone);
      if (time !== null) entries.push({ event, time, label: "Dạy online" });
    } else if (event.type === "EXAM") {
      const start = calendarDay(new Date(event.startAt), zone);
      const end = event.endAt ? calendarDay(new Date(event.endAt), zone) : start;
      if (day === start) entries.push({ event, time: calendarTime(event.startAt, zone), label: start === end ? "Kiểm tra" : "Mở bài kiểm tra" });
      else if (day === end && event.endAt) entries.push({ event, time: calendarTime(event.endAt, zone), label: "Đóng bài kiểm tra" });
    }
  }
  return entries.sort((a, b) => a.time.localeCompare(b.time) || a.event.title.localeCompare(b.event.title, "vi") || a.event.sourceId.localeCompare(b.event.sourceId));
}

export function teacherCalendarRange(event: CalendarEvent, zone: string): string {
  const format = new Intl.DateTimeFormat("vi-VN", { timeZone: zone, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const start = format.format(new Date(event.startAt));
  if (!event.endAt) return start;
  return `${start} – ${format.format(new Date(event.endAt))}`;
}
