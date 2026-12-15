"use client";

import { useEffect, useState } from "react";
import { CalendarDays, ChevronRight, ClipboardCheck, LoaderCircle, RefreshCw, Video } from "lucide-react";
import Link from "@/components/ui/portal-link";
import { TeacherAssignedCoursesPanel } from "@/components/teacher/assigned-courses-panel";
import { MonthCalendar } from "@/components/dashboard/month-calendar";
import { Button } from "@/components/ui/button";
import { CustomSelect } from "@/components/ui/form-control";
import { calendarService } from "@/lib/calendar-api";
import { calendarDay, calendarMonth, calendarTime, calendarZone } from "@/lib/calendar-view";
import { teacherCalendarEntries, teacherCalendarRange } from "@/lib/teacher-calendar-view";
import type { CalendarEvent, CalendarResponse } from "@/types/calendar";

const statusLabels: Record<string, string> = {
  UPCOMING: "Sắp diễn ra", SCHEDULED: "Sắp diễn ra", LIVE: "Đang diễn ra",
  ONGOING: "Đang mở", ENDED: "Đã kết thúc", CANCELLED: "Đã hủy",
};

function eventTone(event: CalendarEvent) {
  if (event.status === "CANCELLED") return "border-slate-200 bg-slate-50 text-slate-500";
  return event.type === "ONLINE_SESSION"
    ? "border-brand-200 bg-brand-50 text-brand-800"
    : "border-violet-200 bg-violet-50 text-violet-800";
}

export function MonthlyTimetable() {
  const [selectedDay, setSelectedDay] = useState(() => calendarDay(new Date(), calendarZone));
  const [subject, setSubject] = useState("");
  const [type, setType] = useState("");
  const [data, setData] = useState<CalendarResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const month = selectedDay.slice(0, 7);
  const { from, to } = calendarMonth(month);
  const zone = data?.timeZone ?? calendarZone;
  const today = calendarDay(new Date(), zone);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    setData(null);
    void calendarService.teacherMonth(from, to).then((value) => {
      if (active) setData(value);
    }).catch((cause: unknown) => {
      if (active) setError(cause instanceof Error ? cause.message : "Không thể tải lịch giảng dạy.");
    }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [from, to, refresh]);

  useEffect(() => {
    const reload = () => setRefresh((value) => value + 1);
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, []);

  // A month switch must never briefly display the previous month's response.
  const events = data?.from === from ? data.events : [];
  const visible = events.filter((event) => (!subject || event.subject.id === subject) && (!type || event.type === type));
  const daily = teacherCalendarEntries(visible, selectedDay, zone);
  const subjects = [...new Map(events.map((event) => [event.subject.id, event.subject.name])).entries()];
  function changeMonth(value: string) {
    setSelectedDay(`${value}-01`);
    setSubject("");
  }

  return <div className="min-w-0 space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-base font-bold text-slate-900">Lịch giảng dạy và kiểm tra</h2>
        <p className="mt-1 text-sm text-slate-500">Buổi dạy online và lịch mở, đóng bài kiểm tra của các lớp bạn phụ trách.</p>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="outline" onClick={() => { setSelectedDay(today); setSubject(""); }}>Hôm nay</Button>
        <Button variant="outline" disabled={loading} onClick={() => setRefresh((value) => value + 1)} aria-label="Tải lại lịch giảng dạy">
          <RefreshCw className={`size-4 ${loading ? "animate-spin" : ""}`} /> Tải lại
        </Button>
      </div>
    </div>
    {error ? <p role="alert" className="rounded-lg border border-rose-100 bg-rose-50 p-3 text-sm text-rose-700">{error} Bấm “Tải lại” để thử lại.</p> : null}
    {loading ? <p role="status" className="flex items-center gap-2 text-sm text-slate-500"><LoaderCircle className="size-4 animate-spin" />Đang tải lịch giảng dạy…</p> : null}
    <MonthCalendar month={month} today={today} selectedDay={selectedDay} onSelectDay={setSelectedDay} onChangeMonth={changeMonth}
      toolbar={<>
        <CustomSelect ariaLabel="Lọc môn học" value={subject} onValueChange={setSubject} className="w-full sm:w-56" searchable searchPlaceholder="Tìm môn học..."
          options={[{ value: "", label: "Tất cả môn học" }, ...subjects.map(([value, label]) => ({ value, label }))]} />
        <CustomSelect ariaLabel="Lọc loại lịch" value={type} onValueChange={setType} className="w-full sm:w-48"
          options={[{ value: "", label: "Tất cả hoạt động" }, { value: "ONLINE_SESSION", label: "Dạy online" }, { value: "EXAM", label: "Bài kiểm tra" }]} />
      </>}
      renderDay={(day) => teacherCalendarEntries(visible, day, zone).map(({ event, time, label }) => <Link
        key={`${event.type}:${event.sourceId}:${day}`} href={event.sourceUrl} prefetch={false}
        className={`block rounded-lg border p-2 text-xs transition hover:brightness-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400 ${eventTone(event)}`}
        title={`${event.title} · ${event.schoolClass.name} · ${teacherCalendarRange(event, zone)}`}
      >
        <span className="flex items-center gap-1 text-[11px] font-semibold">
          {event.type === "ONLINE_SESSION" ? <Video className="size-3 shrink-0" /> : <ClipboardCheck className="size-3 shrink-0" />}{time} · {label}
        </span>
        <span className={`mt-1 block break-words font-bold ${event.status === "CANCELLED" ? "line-through" : ""}`}>{event.title}</span>
        <span className="mt-1 block text-[11px]">{event.subject.name} · {event.schoolClass.name}</span>
        {event.endAt && calendarDay(new Date(event.startAt), zone) === day && calendarDay(new Date(event.endAt), zone) === day ? <span className="mt-1 block text-[11px]">Đến {calendarTime(event.endAt, zone)}</span> : null}
        {event.status === "CANCELLED" ? <span className="mt-1 block font-semibold">Đã hủy</span> : null}
      </Link>)} />
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-500">
      <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-brand-500" />Dạy online</span>
      <span className="inline-flex items-center gap-1.5"><span className="size-2 rounded-full bg-violet-500" />Bài kiểm tra</span>
      <span>Bấm vào ngày để xem chi tiết bên dưới.</span>
      {!loading && !error && !visible.length ? <span>Không có hoạt động trong tháng với bộ lọc đang chọn.</span> : null}
    </div>
    <section aria-label="Lịch trong ngày" className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
      <header className="flex items-center gap-2 border-b border-slate-100 px-4 py-3">
        <CalendarDays className="size-4 text-brand-600" />
        <h3 className="text-sm font-bold text-slate-900">Ngày {selectedDay.split("-").reverse().join("/")}</h3>
        <span className="text-xs text-slate-500">{daily.length} hoạt động</span>
      </header>
      {loading ? <p className="p-4 text-sm text-slate-500">Đang tải hoạt động…</p> : error ? <p className="p-4 text-sm text-slate-500">Chưa tải được dữ liệu lịch.</p> : !daily.length ? <p className="p-4 text-sm text-slate-500">Không có buổi dạy online hoặc bài kiểm tra trong ngày với bộ lọc đang chọn.</p> : <ul className="divide-y divide-slate-100">{daily.map(({ event, time, label }) => <li key={`${event.type}:${event.sourceId}`}>
        <Link href={event.sourceUrl} prefetch={false} className="flex items-start gap-3 p-4 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-400">
          <span className="mt-0.5 w-12 shrink-0 text-sm font-bold tabular-nums text-slate-700">{time}</span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap gap-2 text-xs"><span className={`rounded-md border px-2 py-0.5 font-semibold ${eventTone(event)}`}>{label}</span><span className="py-0.5 text-slate-500">{statusLabels[event.status] ?? event.status}</span></div>
            <p className="mt-1 break-words text-sm font-bold text-slate-900">{event.title}</p>
            <p className="mt-1 text-xs leading-5 text-slate-500">{event.subject.name} · {event.schoolClass.name}</p>
            <p className="text-xs leading-5 text-slate-500">{teacherCalendarRange(event, zone)}</p>
          </div>
          <ChevronRight className="mt-1 size-4 shrink-0 text-slate-400" />
        </Link>
      </li>)}</ul>}
    </section>
    <TeacherAssignedCoursesPanel preview />
  </div>;
}
