"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowRightLeft, LoaderCircle, Plus, Search, Trash2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { CustomSelect, Input, type CustomSelectOption, Checkbox, Textarea } from "@/components/ui/form-control";
import { Modal } from "@/components/ui/modal";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Pagination } from "@/components/ui/pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableEmptyRow,
  TableHead,
  TableHeader,
  TableLoadingBarRow,
} from "@/components/ui/data-table";
import { useActionNotification } from "@/components/ui/action-notification";
import { academicDataService } from "@/lib/assessment-api";
import { ApiError, authenticatedRequest } from "@/lib/auth-api";
import { normalizeSearchKeyword } from "@/lib/search-keyword";
import type { ClassRoster, ClassTransferResult, SchoolClass, TransferSubject } from "@/types/assessment";
import type { UsersPage } from "@/types/users";
import { TableScrollArea } from "@/components/ui/table-scroll-area";

const AVAILABLE_STUDENT_LIMIT = 20;

const accountStatuses: Record<string, { label: string; tone: string }> = {
  ACTIVE: { label: "Đang hoạt động", tone: "bg-emerald-50 text-emerald-700" },
  PENDING: { label: "Chờ đăng nhập", tone: "bg-amber-50 text-amber-700" },
  LOCKED: { label: "Đã khóa", tone: "bg-rose-50 text-rose-700" },
  INACTIVE: { label: "Ngừng hoạt động", tone: "bg-slate-100 text-slate-600" },
};
const unknownStatus = { label: "--", tone: "text-slate-400" };

function getErrorMessage(error: unknown, fallback: string) {
  if (!(error instanceof ApiError)) return fallback;
  return error.details.length > 0 ? error.details.join(" · ") : error.message;
}

function TransferList({ title, items, className }: { title: string; items: TransferSubject[]; className: string }) {
  if (!items.length) return null;
  return <div className={`rounded-xl border p-3 text-xs ${className}`}>
    <p className="font-bold">{title} ({items.length})</p>
    <ul className="mt-1 max-h-36 space-y-0.5 overflow-y-auto">
      {items.map((item) => <li key={`${item.subjectName}-${item.termName}`}>{item.subjectName} · {item.termName}: {item.marks} đầu điểm{item.reason ? ` — ${item.reason}` : ""}</li>)}
    </ul>
  </div>;
}

export function ClassStudentAssignmentContent({ classId }: { classId: string }) {
  const { notify } = useActionNotification();
  const [availableStudents, setAvailableStudents] = useState<ClassRoster["students"]>([]);
  const [availableStudentTotal, setAvailableStudentTotal] = useState(0);
  const [availableStudentOffset, setAvailableStudentOffset] = useState(0);
  const [roster, setRoster] = useState<ClassRoster | null>(null);
  const [teacherOptions, setTeacherOptions] = useState<CustomSelectOption[]>([]);
  const [selectedTeacherId, setSelectedTeacherId] = useState("");
  const [isTeacherSearching, setIsTeacherSearching] = useState(false);
  const [selectedStudentIds, setSelectedStudentIds] = useState<string[]>([]);
  const [rosterSearch, setRosterSearch] = useState("");
  const [studentSearch, setStudentSearch] = useState("");
  const [isStudentPickerOpen, setIsStudentPickerOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isRosterLoading, setIsRosterLoading] = useState(false);
  const [isAvailableLoading, setIsAvailableLoading] = useState(false);
  const [saving, setSaving] = useState("");
  const [error, setError] = useState("");
  const [pickerError, setPickerError] = useState("");
  const [removeTarget, setRemoveTarget] = useState<ClassRoster["students"][number] | null>(null);
  const [transferTarget, setTransferTarget] = useState<ClassRoster["students"][number] | null>(null);
  const [transferClasses, setTransferClasses] = useState<SchoolClass[] | null>(null);
  const [transferClassId, setTransferClassId] = useState("");
  const [transferReason, setTransferReason] = useState("");
  const [transferError, setTransferError] = useState("");
  const [transferPreview, setTransferPreview] = useState<ClassTransferResult | null>(null);
  const [transferDone, setTransferDone] = useState<ClassTransferResult | null>(null);
  const [isPreviewing, setIsPreviewing] = useState(false);
  const transferRequestId = useRef(0);
  const previewRequestId = useRef(0);
  const availableRequestId = useRef(0);
  const teacherRequestId = useRef(0);
  const studentSearchTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadAvailableStudents = useCallback(async (offset = 0, search = "") => {
    const requestId = ++availableRequestId.current;
    setIsAvailableLoading(true);
    try {
      const result = await academicDataService.getAvailableStudents(classId, {
        offset,
        limit: AVAILABLE_STUDENT_LIMIT,
        search,
      });
      if (requestId !== availableRequestId.current) return;
      setAvailableStudents(result.items);
      setAvailableStudentTotal(result.total);
      setAvailableStudentOffset(result.offset);
    } catch (cause) {
      if (requestId === availableRequestId.current) {
        setPickerError(getErrorMessage(cause, "Không thể tải danh sách học sinh chưa có lớp"));
      }
    } finally {
      if (requestId === availableRequestId.current) setIsAvailableLoading(false);
    }
  }, [classId]);

  const loadRoster = useCallback(async () => {
    if (!classId) return;
    setIsRosterLoading(true);
    setError("");
    try {
      const result = await academicDataService.getClassRoster(classId);
      setRoster(result);
      setSelectedTeacherId(result.teachers[0]?.id ?? "");
    } catch (cause) {
      setError(getErrorMessage(cause, "Không thể tải danh sách phân công"));
    } finally {
      setIsRosterLoading(false);
    }
  }, [classId]);

  const loadTeachers = useCallback(async (search = "") => {
    const requestId = ++teacherRequestId.current;
    setIsTeacherSearching(true);
    try {
      const params = new URLSearchParams({ role: "TEACHER", status: "ACTIVE", limit: "20" });
      if (search.trim()) params.set("search", search.trim());
      const result = await authenticatedRequest<UsersPage>(`/users?${params.toString()}`);
      if (requestId === teacherRequestId.current) {
        setTeacherOptions(result.items.map((teacher) => ({ value: teacher.id, label: `${teacher.fullName} · ${teacher.accountName}` })));
      }
    } catch (cause) {
      if (requestId === teacherRequestId.current) setError(getErrorMessage(cause, "Không thể tải danh sách giáo viên"));
    } finally {
      if (requestId === teacherRequestId.current) setIsTeacherSearching(false);
    }
  }, []);

  useEffect(() => {
    setIsLoading(true);
    void loadRoster().finally(() => setIsLoading(false));
  }, [loadRoster]);

  useEffect(() => { void loadTeachers(); }, [loadTeachers]);

  useEffect(() => () => {
    if (studentSearchTimerRef.current) clearTimeout(studentSearchTimerRef.current);
  }, []);

  const availableStudentPage = Math.floor(availableStudentOffset / AVAILABLE_STUDENT_LIMIT) + 1;
  const availableStudentTotalPages = Math.max(1, Math.ceil(availableStudentTotal / AVAILABLE_STUDENT_LIMIT));
  const allPageSelected = availableStudents.length > 0
    && availableStudents.every((student) => selectedStudentIds.includes(student.id));
  const normalizedRosterSearch = normalizeSearchKeyword(rosterSearch);
  const filteredRosterStudents = (roster?.students ?? []).filter((student) =>
    !normalizedRosterSearch
    || normalizeSearchKeyword(student.keyword, student.fullName, student.accountName).includes(normalizedRosterSearch),
  );

  function openStudentPicker() {
    if (studentSearchTimerRef.current) clearTimeout(studentSearchTimerRef.current);
    setSelectedStudentIds([]);
    setPickerError("");
    setStudentSearch("");
    setAvailableStudents([]);
    setAvailableStudentTotal(0);
    setAvailableStudentOffset(0);
    setIsStudentPickerOpen(true);
    void loadAvailableStudents(0, "");
  }

  function handleStudentSearchChange(value: string) {
    setStudentSearch(value);
    if (studentSearchTimerRef.current) clearTimeout(studentSearchTimerRef.current);
    studentSearchTimerRef.current = setTimeout(() => {
      void loadAvailableStudents(0, value);
    }, 300);
  }

  function changeAvailableStudentPage(page: number) {
    void loadAvailableStudents((page - 1) * AVAILABLE_STUDENT_LIMIT, studentSearch);
  }

  function toggleStudent(studentId: string) {
    setSelectedStudentIds((current) =>
      current.includes(studentId)
        ? current.filter((id) => id !== studentId)
        : [...current, studentId],
    );
  }

  function toggleAllPageStudents() {
    const pageIds = availableStudents.map((student) => student.id);
    setSelectedStudentIds((current) => {
      if (allPageSelected) return current.filter((id) => !pageIds.includes(id));
      return [...new Set([...current, ...pageIds])];
    });
  }

  async function assignSelectedStudents() {
    if (selectedStudentIds.length === 0) return;
    setSaving("students");
    setPickerError("");
    try {
      // One all-or-nothing request: a failure adds nobody and names the blocked students.
      const result = await academicDataService.assignClassStudents(classId, selectedStudentIds);
      setSelectedStudentIds([]);
      setIsStudentPickerOpen(false);
      await loadRoster();
      const already = result.alreadyInClassCount ? ` (${result.alreadyInClassCount} học sinh đã có trong lớp)` : "";
      notify(`Đã thêm ${result.addedCount} học sinh vào lớp${already}`, { key: "class-students-assigned" });
    } catch (cause) {
      setPickerError(getErrorMessage(cause, "Không thể thêm học sinh vào lớp. Chưa có học sinh nào được thêm."));
      await loadAvailableStudents(availableStudentOffset, studentSearch);
    } finally {
      setSaving("");
    }
  }

  async function removeStudent() {
    if (!removeTarget) return;
    const studentId = removeTarget.id;
    setSaving(`student-${studentId}`);
    setError("");
    try {
      await academicDataService.removeClassStudent(classId, studentId);
      setRemoveTarget(null);
      await loadRoster();
      notify("Đã xóa học sinh khỏi lớp", { key: "class-student-removed" });
    } catch (cause) {
      setRemoveTarget(null);
      setError(getErrorMessage(cause, "Không thể xóa học sinh khỏi lớp"));
    } finally {
      setSaving("");
    }
  }

  async function openTransfer(student: ClassRoster["students"][number]) {
    const requestId = ++transferRequestId.current;
    setTransferTarget(student); setTransferClasses(null); setTransferClassId(""); setTransferReason(""); setTransferError("");
    setTransferPreview(null); setTransferDone(null); setIsPreviewing(false); previewRequestId.current++;
    try {
      // Only active classes of the same academic year can receive the student.
      const rows = await academicDataService.getClasses(undefined, true);
      if (requestId !== transferRequestId.current) return;
      const yearId = rows.find((row) => row.id === classId)?.academicYearId;
      setTransferClasses(rows.filter((row) => row.id !== classId && row.academicYearId === yearId && row.isActive && !row.deletedAt));
    } catch (cause) {
      if (requestId !== transferRequestId.current) return;
      setTransferClasses([]);
      setTransferError(getErrorMessage(cause, "Không thể tải danh sách lớp"));
    }
  }

  // A dry run performs every server check and lists what happens to the marks.
  async function chooseTransferClass(targetClassId: string) {
    if (!transferTarget) return;
    const requestId = ++previewRequestId.current;
    setTransferClassId(targetClassId); setTransferPreview(null); setTransferError("");
    if (!targetClassId) return;
    setIsPreviewing(true);
    try {
      const preview = await academicDataService.transferClassStudent(classId, transferTarget.id, { targetClassId, reason: "", dryRun: true });
      if (requestId === previewRequestId.current) setTransferPreview(preview);
    } catch (cause) {
      if (requestId === previewRequestId.current) setTransferError(getErrorMessage(cause, "Không thể kiểm tra việc chuyển lớp"));
    } finally {
      if (requestId === previewRequestId.current) setIsPreviewing(false);
    }
  }

  async function transferStudent() {
    if (!transferTarget || !transferClassId || !transferPreview || saving) return;
    const student = transferTarget;
    const targetName = transferClasses?.find((row) => row.id === transferClassId)?.name ?? "lớp mới";
    setSaving(`student-${student.id}`);
    setTransferError("");
    try {
      const result = await academicDataService.transferClassStudent(classId, student.id, { targetClassId: transferClassId, reason: transferReason.trim() });
      // Keep the dialog open when marks were left behind, so they can be noted.
      if (result.skipped.length) setTransferDone(result);
      else setTransferTarget(null);
      await loadRoster();
      notify(`Đã chuyển ${student.fullName} sang ${targetName}`, { key: "class-student-transferred" });
    } catch (cause) {
      setTransferError(getErrorMessage(cause, "Không thể chuyển lớp"));
    } finally {
      setSaving("");
    }
  }

  async function assignHomeroomTeacher() {
    if (!selectedTeacherId || selectedTeacherId === roster?.teachers[0]?.id) return;
    setSaving("homeroom");
    setError("");
    try {
      await academicDataService.assignClassHomeroomTeacher(classId, selectedTeacherId);
      await loadRoster();
      notify("Đã phân công giáo viên chủ nhiệm", { key: "class-homeroom-assigned" });
    } catch (cause) {
      setError(getErrorMessage(cause, "Không thể phân công giáo viên chủ nhiệm"));
    } finally {
      setSaving("");
    }
  }

  async function removeHomeroomTeacher() {
    const teacherId = roster?.teachers[0]?.id;
    if (!teacherId) return;
    setSaving("homeroom");
    setError("");
    try {
      await academicDataService.removeClassHomeroomTeacher(classId, teacherId);
      await loadRoster();
      notify("Đã hủy phân công giáo viên chủ nhiệm", { key: "class-homeroom-removed" });
    } catch (cause) {
      setError(getErrorMessage(cause, "Không thể hủy phân công giáo viên chủ nhiệm"));
    } finally {
      setSaving("");
    }
  }

  return (
    <div className="mt-5 grid gap-5 border-t border-slate-100 pt-5">
      {error ? <p className="flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700"><XCircle className="size-4" />{error}</p> : null}
      <section className="rounded-xl border border-slate-200 p-4">
        <h3 className="font-black text-slate-900">Giáo viên chủ nhiệm</h3>
        <p className="mt-1 text-xs text-slate-500">Mỗi lớp có một giáo viên chủ nhiệm; người được phân công có thể theo dõi học sinh của lớp.</p>
        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1">
            <CustomSelect
              label="Giáo viên"
              value={selectedTeacherId}
              options={[
                { value: "", label: "Chọn giáo viên chủ nhiệm" },
                ...(roster?.teachers[0] && !teacherOptions.some((option) => option.value === roster.teachers[0].id)
                  ? [{ value: roster.teachers[0].id, label: `${roster.teachers[0].fullName} · ${roster.teachers[0].accountName}` }]
                  : []),
                ...teacherOptions,
              ]}
              searchable
              isSearching={isTeacherSearching}
              onSearchChange={(value) => void loadTeachers(value)}
              searchPlaceholder="Tìm giáo viên..."
              onValueChange={setSelectedTeacherId}
            />
          </div>
          <Button permission="classes.assign" size="sm" disabled={!selectedTeacherId || selectedTeacherId === roster?.teachers[0]?.id || Boolean(saving)} onClick={() => void assignHomeroomTeacher()}>{saving === "homeroom" ? <LoaderCircle className="size-4 animate-spin" /> : null}Phân công</Button>
          {roster?.teachers[0] ? <Button permission="classes.assign" variant="outline" size="sm" disabled={Boolean(saving)} onClick={() => void removeHomeroomTeacher()}>Hủy phân công</Button> : null}
        </div>
      </section>
      {isLoading || isRosterLoading ? (
        <div className="flex items-center justify-center gap-2 py-8 text-sm font-semibold text-slate-500"><LoaderCircle className="size-4 animate-spin" />Đang tải danh sách học sinh...</div>
      ) : (
          <section className="overflow-hidden rounded-xl border border-slate-200">
            <div className="flex flex-col gap-3 border-b border-slate-100 p-4 lg:flex-row lg:items-center">
              <div className="min-w-0 flex-1">
                <h3 className="font-black">Danh sách học sinh</h3>
                <p className="mt-1 text-xs text-slate-500">
                  {normalizedRosterSearch
                    ? `${filteredRosterStudents.length}/${roster?.students.length ?? 0} học sinh phù hợp`
                    : `${roster?.students.length ?? 0} học sinh trong lớp`}
                </p>
              </div>
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Input containerClassName="search-field sm:max-w-64"
                  icon={Search}
                  type="search"
                  value={rosterSearch}
                  onChange={(event) => setRosterSearch(event.target.value)}
                  placeholder="Tìm theo tên hoặc tài khoản"
                  aria-label="Tìm học sinh trong lớp"
                />
                <Button permission="classes.assign" size="sm" className="shrink-0 whitespace-nowrap" onClick={openStudentPicker} disabled={Boolean(saving)}><Plus className="size-4" />Thêm học sinh</Button>
              </div>
            </div>
            <TableScrollArea>
              <Table className="min-w-[620px]">
                <TableHeader className="sticky top-0 !bg-brand-600 !text-white"><tr><TableHead className="w-14 text-center">#</TableHead><TableHead>Họ và tên</TableHead><TableHead>Tài khoản</TableHead><TableHead>Trạng thái</TableHead><TableHead className="w-28 text-right">Thao tác</TableHead></tr></TableHeader>
                <TableBody>
                  {filteredRosterStudents.length ? filteredRosterStudents.map((item, index) => (
                    <tr key={item.id} className="transition hover:bg-slate-50/70">
                      <TableCell className="text-center text-xs text-slate-400">{index + 1}</TableCell>
                      <TableCell className="font-bold text-slate-900">{item.fullName}</TableCell>
                      <TableCell className="font-mono text-xs font-semibold text-brand-700">{item.accountName}</TableCell>
                      <TableCell><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${(accountStatuses[item.status] ?? unknownStatus).tone}`}>{(accountStatuses[item.status] ?? unknownStatus).label}</span></TableCell>
                      <TableCell className="whitespace-nowrap text-right"><Button permission="classes.assign" variant="ghost" size="sm" aria-label={`Chuyển lớp cho ${item.fullName}`} title="Chuyển lớp" onClick={() => void openTransfer(item)} disabled={Boolean(saving)}><ArrowRightLeft className="size-4" /></Button><Button permission="classes.assign" variant="ghost" size="sm" className="text-rose-600 hover:bg-rose-50" aria-label={`Xóa ${item.fullName} khỏi lớp`} onClick={() => setRemoveTarget(item)} disabled={Boolean(saving)}>{saving === `student-${item.id}` ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />}</Button></TableCell>
                    </tr>
                  )) : <TableEmptyRow colSpan={5} message={normalizedRosterSearch ? "Không tìm thấy học sinh phù hợp" : "Lớp chưa có học sinh"} />}
                </TableBody>
              </Table>
            </TableScrollArea>
          </section>
      )}

      <Modal
        open={isStudentPickerOpen}
        title="Thêm học sinh vào lớp"
        description="Chỉ hiển thị học sinh chưa thuộc lớp nào trong năm học này."
        width="max-w-3xl"
        layerClassName="z-[110]"
        bodyClassName="!p-0"
        onClose={() => { if (saving !== "students") setIsStudentPickerOpen(false); }}
        footer={(
          <>
            <span className="mr-auto text-sm font-semibold text-slate-500">Đã chọn {selectedStudentIds.length} học sinh</span>
            <Button variant="outline" onClick={() => setIsStudentPickerOpen(false)} disabled={saving === "students"}>Hủy</Button>
            <Button permission="classes.assign" onClick={() => void assignSelectedStudents()} disabled={selectedStudentIds.length === 0 || saving === "students"}>
              {saving === "students" ? <LoaderCircle className="size-4 animate-spin" /> : null}
              Thêm {selectedStudentIds.length > 0 ? selectedStudentIds.length : ""} học sinh
            </Button>
          </>
        )}
      >
        <div className="border-b border-slate-100 p-4">
          {pickerError ? <p role="alert" className="mb-3 flex items-start gap-2 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700"><XCircle className="mt-0.5 size-4 shrink-0" />{pickerError}</p> : null}
          <div className="max-w-sm">
            <Input containerClassName="search-field" icon={Search} value={studentSearch} onChange={(event) => handleStudentSearchChange(event.target.value)} placeholder="Tìm theo tên hoặc tài khoản" />
          </div>
        </div>
        <TableScrollArea>
          <Table className="min-w-[640px]">
            <TableHeader className="sticky top-0 z-10 !bg-brand-600 !text-white">
              <tr>
                <TableHead className="w-14 text-center"><Checkbox type="checkbox" checked={allPageSelected} onChange={toggleAllPageStudents} disabled={availableStudents.length === 0 || isAvailableLoading} className="size-4 accent-brand-600" aria-label="Chọn tất cả học sinh trên trang này" /></TableHead>
                <TableHead>Họ và tên</TableHead>
                <TableHead>Tài khoản</TableHead>
                <TableHead className="w-36">Trạng thái</TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {isAvailableLoading ? <TableLoadingBarRow colSpan={4} /> : null}
              {!isAvailableLoading && availableStudents.length === 0 ? <TableEmptyRow colSpan={4} message={studentSearch ? "Không tìm thấy học sinh phù hợp" : "Không còn học sinh chưa có lớp"} /> : null}
              {!isAvailableLoading ? availableStudents.map((student) => (
                <tr key={student.id} className={`cursor-pointer transition hover:bg-slate-50/70 ${selectedStudentIds.includes(student.id) ? "bg-blue-50/70" : ""}`} onClick={() => toggleStudent(student.id)}>
                  <TableCell className="text-center"><Checkbox type="checkbox" checked={selectedStudentIds.includes(student.id)} onChange={() => toggleStudent(student.id)} onClick={(event) => event.stopPropagation()} className="size-4 accent-brand-600" aria-label={`Chọn ${student.fullName}`} /></TableCell>
                  <TableCell className="font-bold text-slate-900">{student.fullName}</TableCell>
                  <TableCell className="font-mono text-xs font-semibold text-brand-700">{student.accountName}</TableCell>
                  <TableCell><span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">Chưa có lớp</span></TableCell>
                </tr>
              )) : null}
            </TableBody>
          </Table>
        </TableScrollArea>
        {!isAvailableLoading && availableStudentTotal > 0 ? (
          <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
            <span className="text-sm text-slate-500">
              Hiển thị <b className="text-slate-700">{availableStudentOffset + 1}–{Math.min(availableStudentOffset + availableStudents.length, availableStudentTotal)}</b> trong <b className="text-slate-700">{availableStudentTotal}</b> học sinh
            </span>
            <Pagination page={availableStudentPage} totalPages={availableStudentTotalPages} onChange={changeAvailableStudentPage} />
          </div>
        ) : null}
      </Modal>
      <Modal
        open={Boolean(transferTarget)}
        title="Chuyển lớp"
        description={transferTarget ? `${transferTarget.fullName} · ${transferTarget.accountName}` : undefined}
        width="max-w-lg"
        layerClassName="z-[110]"
        onClose={() => { if (!saving) setTransferTarget(null); }}
        footer={transferDone ? <Button onClick={() => setTransferTarget(null)}>Đóng</Button> : (
          <>
            <Button variant="outline" onClick={() => setTransferTarget(null)} disabled={Boolean(saving)}>Hủy</Button>
            <Button permission="classes.assign" onClick={() => void transferStudent()} disabled={!transferPreview || Boolean(saving)}>
              {saving ? <LoaderCircle className="size-4 animate-spin" /> : <ArrowRightLeft className="size-4" />}Chuyển lớp
            </Button>
          </>
        )}
      >
        {transferError ? <p role="alert" className="mb-3 rounded-xl bg-rose-50 p-3 text-sm font-semibold text-rose-700">{transferError}</p> : null}
        {transferDone ? (
          <div role="status" className="space-y-3">
            <p className="text-sm font-bold text-emerald-700">Đã chuyển lớp. Hãy ghi lại các môn dưới đây để nhập điểm tay ở lớp mới.</p>
            <TransferList title="Cần nhập tay" items={transferDone.skipped} className="border-amber-200 bg-amber-50 text-amber-800" />
            <TransferList title="Đã mang điểm sang" items={transferDone.carried} className="border-emerald-100 bg-emerald-50 text-emerald-800" />
          </div>
        ) : <>
          <CustomSelect
            label="Lớp chuyển đến"
            value={transferClassId}
            placeholder={transferClasses === null ? "Đang tải danh sách lớp..." : transferClasses.length ? "Chọn lớp" : "Không có lớp khác trong năm học"}
            searchable
            searchPlaceholder="Tìm lớp học..."
            disabled={!transferClasses?.length || Boolean(saving)}
            options={(transferClasses ?? []).map((row) => ({ value: row.id, label: row.name }))}
            onValueChange={(value) => void chooseTransferClass(value)}
          />
          {isPreviewing ? <p className="mt-3 flex items-center gap-2 text-sm text-slate-500"><LoaderCircle className="size-4 animate-spin" />Đang kiểm tra điểm...</p> : null}
          {transferPreview ? <div className="mt-3 space-y-2">
            {!transferPreview.carried.length && !transferPreview.skipped.length ? <p className="text-sm text-slate-500">Học sinh chưa có điểm học kỳ nào ở lớp này.</p> : null}
            <TransferList title="Điểm sẽ mang sang lớp mới" items={transferPreview.carried} className="border-emerald-100 bg-emerald-50 text-emerald-800" />
            <TransferList title="Không mang sang được, cần nhập tay" items={transferPreview.skipped} className="border-amber-200 bg-amber-50 text-amber-800" />
          </div> : null}
          <Textarea className="mt-3" label="Lý do (không bắt buộc)" value={transferReason} maxLength={500} disabled={Boolean(saving)} placeholder="Ví dụ: đổi tổ hợp môn" onChange={(event) => setTransferReason(event.target.value)} />
          <ul className="mt-3 list-disc space-y-1 rounded-xl border border-blue-100 bg-blue-50 p-3 pl-8 text-xs text-blue-800">
            <li>Học sinh rời các môn chưa kết thúc của lớp này và vào các môn đang giảng dạy của lớp mới.</li>
            <li>Chỉ mang theo điểm học kỳ và nhận xét đã công bố. Bản ở lớp cũ được giữ làm lịch sử.</li>
            <li>Kết quả tự học, bài làm, bài tập và bài kiểm tra không chuyển sang hoặc giao lại.</li>
          </ul>
        </>}
      </Modal>
      <ConfirmationDialog
        open={Boolean(removeTarget)}
        title="Xóa học sinh khỏi lớp"
        layerClassName="z-[110]"
        onClose={() => setRemoveTarget(null)}
        onConfirm={() => void removeStudent()}
        loading={Boolean(removeTarget) && saving === `student-${removeTarget?.id}`}
        confirmVariant="danger"
        confirmLabel="Xóa khỏi lớp"
      >
        <p>Xóa <b>{removeTarget?.fullName}</b> ({removeTarget?.accountName}) khỏi lớp?</p>
        <p className="mt-2 text-slate-600">Học sinh cũng sẽ rời danh sách học sinh của các môn chưa kết thúc trong lớp. Bài làm và điểm đã có vẫn được giữ lại.</p>
      </ConfirmationDialog>
    </div>
  );
}
