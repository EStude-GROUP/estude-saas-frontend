"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Search } from "lucide-react";
import { Table, TableBody, TableCell, TableEmptyRow, TableHead, TableHeader } from "@/components/ui/data-table";
import { TableScrollArea } from "@/components/ui/table-scroll-area";
import { matchesSearchKeyword, normalizeSearchKeyword } from "@/lib/search-keyword";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Checkbox, Input, Select, Textarea } from "@/components/ui/form-control";
import { onlineSessionApi, type OnlineRole, type OnlineSession, type OnlineSessionInput, type OnlineRoster } from "@/lib/online-sessions-api";
import { onlineLocalInput, onlineUTC } from "@/lib/online-session-view";
import type { CourseOffering } from "@/lib/course-offering-api";
import { useAuth } from "@/context/auth-context";

export function OnlineSessionEditor({ role, courseId, courseName, courses, session, onClose, onSaved }: {
  role: OnlineRole; courseId: string; courseName: string; courses?: CourseOffering[]; session?: OnlineSession; onClose: () => void; onSaved: (courseId: string) => void;
}) {
  const { user } = useAuth();
  const [activeCourse, setActiveCourse] = useState(session || !courses || courses.some((course) => course.id === courseId && course.status === "OPEN") ? courseId : "");
  const [rosterLoading, setRosterLoading] = useState(false);
  const [roster, setRoster] = useState<OnlineRoster | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const lock = useRef(false);
  const [form, setForm] = useState<OnlineSessionInput>(() => ({
    requestKey: crypto.randomUUID(), revision: session?.revision ?? 0, organizerId: session?.organizerId ?? (role === "teacher" ? user?.id ?? "" : ""),
    title: session?.title ?? "", description: session?.description ?? "", platform: session?.platform ?? "MEET", meetingUrl: session?.meetingUrl ?? "",
    meetingPasscode: session?.meetingPasscode ?? "",
    startsAt: onlineLocalInput(session?.startsAt ?? new Date(Date.now() + 3600000).toISOString()),
    endsAt: onlineLocalInput(session?.endsAt ?? new Date(Date.now() + 7200000).toISOString()),
    audience: session?.audience ?? "ALL", status: session?.status === "DRAFT" ? "DRAFT" : "SCHEDULED", studentIds: session?.studentIds ?? [],
  }));
  useEffect(() => {
    let active = true;
    setRoster(null); setError("");
    if (!activeCourse) { setRosterLoading(false); return; }
    setRosterLoading(true);
    void onlineSessionApi.roster(role, activeCourse).then((data) => { if (active) setRoster(data); })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Không tải được danh sách học sinh"); })
      .finally(() => { if (active) setRosterLoading(false); });
    return () => { active = false; };
  }, [role, activeCourse]);
  function patch<K extends keyof OnlineSessionInput>(key: K, value: OnlineSessionInput[K]) { setForm((current) => ({ ...current, [key]: value })); }
  async function save(event: FormEvent) {
    event.preventDefault(); if (lock.current || !activeCourse || !roster || rosterLoading) return;
    if (Date.parse(onlineUTC(form.endsAt)) <= Date.parse(onlineUTC(form.startsAt))) { setError("Giờ kết thúc phải sau giờ bắt đầu."); return; }
    if (form.audience === "SELECTED" && !form.studentIds.length) { setError("Chọn ít nhất một học sinh."); return; }
    lock.current = true; setBusy(true); setError("");
    try { await onlineSessionApi.save(role, activeCourse, session?.id, { ...form, startsAt: session && form.startsAt === onlineLocalInput(session.startsAt) ? session.startsAt : onlineUTC(form.startsAt), endsAt: session && form.endsAt === onlineLocalInput(session.endsAt) ? session.endsAt : onlineUTC(form.endsAt), studentIds: form.audience === "ALL" ? [] : form.studentIds }); onSaved(activeCourse); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "Không lưu được buổi học"); }
    finally { lock.current = false; setBusy(false); }
  }
  const students = roster?.students.filter((student) => matchesSearchKeyword(normalizeSearchKeyword(student.fullName, student.accountName), search)) ?? [];
  const selectedVisible = students.filter((student) => form.studentIds.includes(student.id)).length;
  const allVisibleSelected = students.length > 0 && selectedVisible === students.length;
  function selectStudent(id: string, checked: boolean) {
    patch("studentIds", checked ? [...new Set([...form.studentIds, id])] : form.studentIds.filter((value) => value !== id));
  }
  function selectVisible(checked: boolean) {
    const visibleIDs = new Set(students.map((student) => student.id));
    patch("studentIds", checked ? [...new Set([...form.studentIds, ...visibleIDs])] : form.studentIds.filter((id) => !visibleIDs.has(id)));
  }
  return <Modal open title={session ? "Chỉnh sửa buổi học online" : "Tạo buổi học online"} description={session || !courses ? courseName : "Chọn môn học theo lớp và điền thông tin buổi học."} onClose={() => { if (!busy) onClose(); }} width="min-w-0 max-w-2xl" footer={<><Button variant="outline" disabled={busy} onClick={onClose}>Hủy</Button><Button form="online-session-editor" type="submit" disabled={busy || !activeCourse || !roster || rosterLoading}>{busy ? "Đang lưu…" : "Xác nhận"}</Button></>}>
    <form id="online-session-editor" onSubmit={save} className="min-w-0 space-y-4">
      {error ? <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p> : null}
      {!session && courses ? <Select label="Môn học theo lớp" required value={activeCourse} disabled={busy} onChange={(event) => {
        setActiveCourse(event.target.value); setRoster(null); setSearch("");
        setForm((current) => ({ ...current, studentIds: [], organizerId: role === "teacher" ? user?.id ?? "" : "" }));
      }}><option value="">Chọn môn học theo lớp</option>{courses.filter((course) => course.status === "OPEN").map((course) => <option key={course.id} value={course.id}>{course.displayName}</option>)}</Select> : null}
      {!session && courses && !courses.some((course) => course.status === "OPEN") ? <p role="status" className="text-sm text-slate-500">Chưa có môn học theo lớp đang giảng dạy để tạo buổi học. Liên hệ quản trị trường để kiểm tra phân công.</p> : null}
      {rosterLoading ? <p role="status" className="text-sm text-slate-500">Đang tải danh sách học sinh…</p> : null}
      <fieldset disabled={busy} className="min-w-0 space-y-4">
        <Input label="Tên buổi học" value={form.title} required minLength={2} maxLength={200} placeholder="Ví dụ: Ôn tập phương trình bậc hai" onChange={(e) => patch("title", e.target.value)} />
        <Textarea label="Nội dung / mục tiêu rèn luyện" value={form.description} maxLength={4000} rows={3} onChange={(e) => patch("description", e.target.value)} />
        {role === "admin" ? <Select label="Giáo viên tổ chức" required value={form.organizerId} onChange={(e) => patch("organizerId", e.target.value)}><option value="">Chọn giáo viên được phân công</option>{roster?.teachers.map((person) => <option key={person.id} value={person.id}>{person.fullName}</option>)}</Select> : null}
        <div className="grid gap-4 sm:grid-cols-2"><Select label="Nền tảng" value={form.platform} onChange={(e) => setForm((current) => ({ ...current, platform: e.target.value as "MEET" | "ZOOM", meetingPasscode: e.target.value === "MEET" ? "" : current.meetingPasscode }))}><option value="MEET">Google Meet</option><option value="ZOOM">Zoom</option></Select><Select label="Trạng thái" value={form.status} onChange={(e) => patch("status", e.target.value as "DRAFT" | "SCHEDULED")}><option value="SCHEDULED">Đã lên lịch</option>{!session || session.status === "DRAFT" ? <option value="DRAFT">Bản nháp</option> : null}</Select></div>
        <Input label="Đường dẫn tham gia" type="url" required={form.status === "SCHEDULED"} value={form.meetingUrl} placeholder={form.platform === "MEET" ? "https://meet.google.com/…" : "https://…zoom.us/j/…"} maxLength={2048} onChange={(e) => patch("meetingUrl", e.target.value)} hint="Tạo phòng trên Zoom hoặc Google Meet rồi dán đường dẫn tham gia tại đây." />
        {form.platform === "ZOOM" ? <Input label="Mật khẩu tham gia (không bắt buộc)" value={form.meetingPasscode ?? ""} autoComplete="off" spellCheck={false} maxLength={128} placeholder="Nhập mật khẩu phòng Zoom nếu có" onChange={(event) => patch("meetingPasscode", event.target.value)} hint="Nhập mật khẩu đã đặt trên Zoom. Có thể để trống nếu đường dẫn mời đã kèm mật khẩu. Học sinh nhận mật khẩu khi bấm Vào học." /> : <p className="text-xs text-slate-500">Google Meet tham gia bằng đường dẫn hoặc mã cuộc họp, không cần nhập mật khẩu phòng riêng tại đây.</p>}
        <div className="grid gap-4 sm:grid-cols-2"><Input label="Bắt đầu (giờ Việt Nam)" type="datetime-local" required value={form.startsAt} onChange={(e) => patch("startsAt", e.target.value)} /><Input label="Kết thúc (giờ Việt Nam)" type="datetime-local" required value={form.endsAt} onChange={(e) => patch("endsAt", e.target.value)} /></div>
        <Select label="Đối tượng tham gia" value={form.audience} onChange={(e) => patch("audience", e.target.value as "ALL" | "SELECTED")}><option value="ALL">Cả môn học theo lớp</option><option value="SELECTED">Chọn nhóm học sinh</option></Select>
        {form.audience === "SELECTED" ? <section aria-label="Chọn học sinh tham gia" className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
          <div className="space-y-3 p-3">
            <Input icon={Search} aria-label="Tìm học sinh tham gia" placeholder="Tìm theo họ tên hoặc tên tài khoản" value={search} onChange={(e) => setSearch(e.target.value)} />
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <p className="text-slate-500">Đã chọn <span className="font-bold text-brand-700">{form.studentIds.length}</span> / {roster?.students.length ?? 0} học sinh</p>
              <Button type="button" variant="ghost" size="sm" disabled={!form.studentIds.length} onClick={() => patch("studentIds", [])}>Bỏ chọn tất cả</Button>
            </div>
          </div>
          <TableScrollArea aria-label="Danh sách học sinh tham gia" className="max-h-64 border-t border-slate-100">
            <Table className="min-w-[420px]" aria-label="Chọn học sinh tham gia buổi học">
              <TableHeader className="!bg-brand-600 !text-white"><tr>
                <TableHead className="w-12"><Checkbox aria-label="Chọn tất cả học sinh đang hiển thị" checked={allVisibleSelected} indeterminate={selectedVisible > 0 && !allVisibleSelected} disabled={!students.length || rosterLoading} onChange={(e) => selectVisible(e.target.checked)} /></TableHead>
                <TableHead>Họ và tên</TableHead><TableHead>Tên tài khoản</TableHead>
              </tr></TableHeader>
              <TableBody>{students.length ? students.map((student) => {
                const checked = form.studentIds.includes(student.id);
                return <tr key={student.id} className={`cursor-pointer transition hover:bg-brand-50/60 ${checked ? "bg-brand-50/40" : ""}`} onClick={() => selectStudent(student.id, !checked)}>
                  <TableCell><Checkbox aria-label={`Chọn ${student.fullName} (${student.accountName})`} checked={checked} onClick={(event) => event.stopPropagation()} onChange={(event) => selectStudent(student.id, event.target.checked)} /></TableCell>
                  <TableCell className="font-semibold text-slate-900">{student.fullName}</TableCell>
                  <TableCell className="text-slate-500">{student.accountName}</TableCell>
                </tr>;
              }) : <TableEmptyRow colSpan={3} message={!activeCourse ? "Chọn môn học theo lớp để xem học sinh." : rosterLoading ? "Đang tải danh sách học sinh…" : "Không có học sinh phù hợp."} />}</TableBody>
            </Table>
          </TableScrollArea>
          <p className="border-t border-slate-100 px-3 py-2 text-xs text-slate-500">Hiển thị {students.length} / {roster?.students.length ?? 0} học sinh. Ô chọn trên tiêu đề áp dụng cho kết quả đang hiển thị.</p>
          {form.studentIds.filter((id) => roster && !roster.students.some((student) => student.id === id)).map((id) => <label key={id} className="flex items-center gap-3 border-t border-amber-100 bg-amber-50 px-3 py-2 text-xs text-amber-700"><Checkbox aria-label="Bỏ chọn học sinh đã rời lớp" checked onChange={() => selectStudent(id, false)} /><span>Học sinh đã rời lớp — bỏ chọn để lưu thay đổi.</span></label>)}
        </section> : null}
      </fieldset>
    </form>
  </Modal>;
}
