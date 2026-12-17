"use client";

import { SubjectInactiveLabel } from "@/components/ui/subject-inactive-label";

import { defineToolbarFilter, ResponsiveFilterToolbar } from "@/components/ui/responsive-filter-toolbar";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "@/components/ui/portal-link";
import { Ban, Copy, Eye, LoaderCircle, Pencil, Play, Plus, Square, Upload } from "lucide-react";
import { CourseOfferingEditor } from "./course-offering-editor";
import { CourseOfferingDetails } from "./course-offering-details";
import { CourseOfferingImportModal } from "./course-offering-import";
import { ExportExcelButton, WorkbookImportModal } from "./workbook-tools";
import { CourseOfferingCopyModal } from "./course-offering-copy";
import { defaultGradePolicy, validGradePolicy, GradebookPolicyFields } from "./gradebook-policy-fields";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Checkbox, CustomSelect, Input, Textarea } from "@/components/ui/form-control";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { DebouncedSearchInput } from "@/components/ui/debounced-search-input";
import { Table, TableBody, TableCell, TableEmptyRow, TableHead, TableHeader, TableLoadingBarRow } from "@/components/ui/data-table";
import { DataTableFooter } from "@/components/ui/data-table-footer";
import { academicDataService } from "@/lib/assessment-api";
import { ApiError } from "@/lib/auth-api";
import { courseCalendarFilters } from "@/lib/academic-calendar";
import { courseExportPath, courseOfferingApi, maxBulkCourses, type CourseBulkResult, type CourseMembers, type CourseOffering, type CourseOfferingFilter, type CourseStatus } from "@/lib/course-offering-api";
import type { AcademicYear, ClassRoster, GradeLevel, SchoolClass, Subject, Term } from "@/types/assessment";
import { loadAccountDirectory } from "@/lib/account-directory";
import type { User } from "@/types/auth";
import type { GradePolicy } from "@/types/gradebook";
import { TableScrollArea } from "@/components/ui/table-scroll-area";



const courseStatusLabels: Record<CourseStatus, string> = { DRAFT: "Bản nháp", OPEN: "Đang giảng dạy", CLOSED: "Đã kết thúc", ARCHIVED: "Đã lưu trữ" };
const statusFilterOptions = [
  { value: "", label: "Tất cả trạng thái" },
  ...Object.entries(courseStatusLabels).map(([value, label]) => ({ value, label })),
  { value: "CANCELLED", label: "Đã hủy (bản nháp)" },
];
const courseStatusLabel = (course: CourseOffering) => course.cancelled ? "Đã hủy" : courseStatusLabels[course.status];
const termStatusLabels: Record<string,string> = {UPCOMING:"Sắp diễn ra",ACTIVE:"Đang diễn ra",COMPLETED:"Đã kết thúc",LOCKED:"Đã khóa"};
const errorText = (error: unknown) => error instanceof ApiError ? error.message : "Thao tác không thành công";

export function CourseOfferingPanel() {
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [terms, setTerms] = useState<Term[]>([]);
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [teachers, setTeachers] = useState<User[]>([]);
  const [courses, setCourses] = useState<CourseOffering[]>([]);
  const [totalCourses, setTotalCourses] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);
  const [filtersReady, setFiltersReady] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [teacherImportOpen, setTeacherImportOpen] = useState(false);
  const [copyOpen, setCopyOpen] = useState(false);
  // Chosen courses with their status; kept across pages, cleared with the filter.
  const [checked, setChecked] = useState<Record<string, CourseStatus>>({});
  const [selectingAll, setSelectingAll] = useState(false);
  const [bulkAction, setBulkAction] = useState<"open" | "close" | null>(null);
  const [bulkResult, setBulkResult] = useState<(CourseBulkResult & { action: "open" | "close" }) | null>(null);
  const [cancelTarget, setCancelTarget] = useState<CourseOffering | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [readiness, setReadiness] = useState({ dbPrepared: false, cutoverReady: false });
  const [members, setMembers] = useState<CourseMembers | null>(null);
  const [roster, setRoster] = useState<ClassRoster | null>(null);
  const [yearId, setYearId] = useState("");
  const [termId, setTermId] = useState("");
  const [classId, setClassId] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [selectedId, setSelectedId] = useState("");
  const [selectedMode, setSelectedMode] = useState<"view" | "edit">("view");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [createError, setCreateError] = useState("");
  const [createTitle, setCreateTitle] = useState("");
  const [createTeacherId, setCreateTeacherId] = useState("");
  const [createPolicy, setCreatePolicy] = useState<GradePolicy>(defaultGradePolicy);
  const [search, setSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("");
  const [teacherFilter, setTeacherFilter] = useState("");
  const [assignmentFilter, setAssignmentFilter] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [gradeFilter, setGradeFilter] = useState("");
  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);
  const [termFilter, setTermFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const [membersLoading, setMembersLoading] = useState(false);

  const selected = courses.find((course) => course.id === selectedId);
  const createYears = useMemo(() => years.filter((year) => year.isActive && !year.deletedAt && (year.status === "ACTIVE" || year.status === "UPCOMING")), [years]);
  const yearTerms = useMemo(() => terms.filter((term) => term.academicYearId === yearId && term.isActive && !term.deletedAt && (term.status === "ACTIVE" || term.status === "UPCOMING")), [terms, yearId]);
  const yearClasses = useMemo(() => classes.filter((schoolClass) => schoolClass.academicYearId === yearId && schoolClass.isActive && !schoolClass.deletedAt), [classes, yearId]);
  const activeSubjects = useMemo(() => subjects.filter((subject) => subject.isActive && !subject.deletedAt), [subjects]);

  const totalPages = Math.max(1, Math.ceil(totalCourses / pageSize));
  const filter = useMemo<CourseOfferingFilter>(() => ({
    academicYearId: yearFilter, termId: termFilter, classId: classFilter, subjectId: subjectFilter, teacherId: teacherFilter,
    status: statusFilter === "CANCELLED" ? "" : statusFilter as CourseStatus | "", cancelled: statusFilter === "CANCELLED",
    noPrimaryTeacher: assignmentFilter === "NO_PRIMARY", search: submittedSearch, gradeLevelId: gradeFilter,
  }), [yearFilter, termFilter, classFilter, subjectFilter, teacherFilter, statusFilter, assignmentFilter, submittedSearch, gradeFilter]);
  useEffect(() => { setChecked({}); setBulkResult(null); }, [filter]);
  const checkedIds = Object.keys(checked);
  const checkedDrafts = checkedIds.filter((id) => checked[id] === "DRAFT");
  const checkedOpen = checkedIds.filter((id) => checked[id] === "OPEN");
  const selectable = (course: CourseOffering) => course.status === "DRAFT" || course.status === "OPEN";
  const pageSelectable = courses.filter(selectable);
  const pageChecked = pageSelectable.length > 0 && pageSelectable.every((course) => checked[course.id]);
  function setCourseChecked(rows: CourseOffering[], value: boolean) {
    setChecked((current) => {
      const next = { ...current };
      for (const row of rows) { if (value) next[row.id] = row.status; else delete next[row.id]; }
      return next;
    });
  }
  const openTerms = terms.filter((term) => !term.deletedAt && (term.status === "ACTIVE" || term.status === "UPCOMING"));
  const filterClasses = useMemo(() => classes.filter((row) => !row.deletedAt && (!yearFilter || row.academicYearId === yearFilter)), [classes, yearFilter]);
  useEffect(() => {
    const filters = courseCalendarFilters(window.location.search);
    setClassFilter(filters.classId); setYearFilter(filters.yearId);
    setTermFilter(filters.termId); setStatusFilter(filters.status);
    setTeacherFilter(new URLSearchParams(window.location.search).get("teacherId") ?? "");
    setFiltersReady(true);
  }, []);

  // Keep the shareable filters in the address bar (links from Dữ liệu học vụ and Lớp học use them).
  useEffect(() => {
    if (!filtersReady) return;
    const params = new URLSearchParams();
    if (yearFilter) params.set("academicYearId", yearFilter);
    if (termFilter) params.set("termId", termFilter);
    if (classFilter) params.set("classId", classFilter);
    if (teacherFilter) params.set("teacherId", teacherFilter);
    if (statusFilter && statusFilter !== "CANCELLED") params.set("status", statusFilter);
    const query = params.toString();
    window.history.replaceState(window.history.state, "", `${window.location.pathname}${query ? `?${query}` : ""}`);
  }, [filtersReady, yearFilter, termFilter, classFilter, statusFilter, teacherFilter]);

  useEffect(() => { if (page > totalPages) setPage(totalPages); }, [page, totalPages]);

  const refresh = useCallback(() => setReloadKey((value) => value + 1), []);

  useEffect(() => {
    if (!filtersReady) return;
    let active = true;
    setLoading(true);
    courseOfferingApi.page(filter, (page - 1) * pageSize, pageSize)
      .then((result) => {
        if (!active) return;
        setCourses(result.items); setTotalCourses(result.total);
        setSelectedId((current) => result.items.some((row) => row.id === current) ? current : "");
      })
      .catch((cause: unknown) => { if (active) { setCourses([]); setTotalCourses(0); setError(errorText(cause)); } })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filtersReady, filter, page, pageSize, reloadKey]);

  useEffect(() => {
    let active = true;
    Promise.all([
      academicDataService.getAcademicYears(true),
      academicDataService.getTerms(undefined, true),
      academicDataService.getClasses(undefined, true),
      academicDataService.getSubjects(true),
      loadAccountDirectory("TEACHER"),
      courseOfferingApi.readiness(),
      academicDataService.getGradeLevels(),
    ]).then(([yearRows, termRows, classRows, subjectRows, teacherPage, courseReadiness, levelRows]) => {
      if (!active) return;
      setYears(yearRows); setTerms(termRows); setClasses(classRows); setSubjects(subjectRows);
      setTeachers(teacherPage); setGradeLevels(levelRows);
      setReadiness(courseReadiness);
    }).catch((cause: unknown) => { if (active) setError(errorText(cause)); });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    if (yearId && !createYears.some((year) => year.id === yearId)) setYearId("");
    if (termId && !yearTerms.some((term) => term.id === termId)) setTermId("");
    if (classId && !yearClasses.some((schoolClass) => schoolClass.id === classId)) setClassId("");
  }, [createYears, yearId, yearTerms, yearClasses, termId, classId]);

  useEffect(() => {
    if (subjectId && !activeSubjects.some((subject) => subject.id === subjectId)) setSubjectId("");
  }, [activeSubjects, subjectId]);

  useEffect(() => {
    if (!selected || selectedMode !== "view") { setMembers(null); setRoster(null); return; }
    setMembers(null); setRoster(null); setMembersLoading(true);
    let active = true;
    Promise.all([courseOfferingApi.members(selected.id), academicDataService.getClassRoster(selected.primaryClassId)])
      .then(([memberRows, classRoster]) => { if (active) { setMembers(memberRows); setRoster(classRoster); } })
      .catch((cause: unknown) => { if (active) setError(errorText(cause)); })
      .finally(() => { if (active) setMembersLoading(false); });
    return () => { active = false; };
  }, [selected, selectedMode]);

  const [createCheckVersion, setCreateCheckVersion] = useState(0);
  const [createCheck, setCreateCheck] = useState<{ scope: string; status: "loading" | "ready" | "error"; exists: boolean; course: CourseOffering | null }>({ scope: "", status: "loading", exists: false, course: null });
  const createContextReady = createYears.some((year) => year.id === yearId)
    && yearTerms.some((term) => term.id === termId)
    && yearClasses.some((schoolClass) => schoolClass.id === classId)
    && activeSubjects.some((subject) => subject.id === subjectId);
  const createScope = `${termId}:${classId}:${subjectId}`;
  useEffect(() => {
    if (!createOpen || !createContextReady) return;
    let active = true;
    setCreateCheck({ scope: createScope, status: "loading", exists: false, course: null });
    courseOfferingApi.page({ termId, classId, subjectId }, 0, 1)
      .then((result) => { if (active) setCreateCheck({ scope: createScope, status: "ready", exists: result.total > 0, course: result.items[0] ?? null }); })
      .catch(() => { if (active) setCreateCheck({ scope: createScope, status: "error", exists: false, course: null }); });
    return () => { active = false; };
  }, [createOpen, createContextReady, termId, classId, subjectId, createScope, createCheckVersion]);
  const createChecked = createCheck.scope === createScope && createCheck.status === "ready";
  const alreadyAdded = createChecked && createCheck.exists;
  const createCheckFailed = createCheck.scope === createScope && createCheck.status === "error";
  const existingTeachers = createChecked ? (createCheck.course?.activeTeachers ?? []).map((assignment) => teachers.find((teacher) => teacher.id === assignment.teacherId)?.fullName).filter(Boolean).join(", ") : "";
  const createSubjectName = subjects.find((row) => row.id === subjectId)?.vietnameseName || subjects.find((row) => row.id === subjectId)?.name || "đã chọn";
  const createClassName = classes.find((row) => row.id === classId)?.name || "đã chọn";
  const createTermName = terms.find((row) => row.id === termId)?.name || "học kỳ đã chọn";
  const policyValid = validGradePolicy(createPolicy);
  const canCreate = readiness.dbPrepared && createContextReady && createChecked && !alreadyAdded && policyValid;
  const defaultCreateTitle = termId && classId && subjectId ? [subjects.find((row) => row.id === subjectId)?.vietnameseName || subjects.find((row) => row.id === subjectId)?.name, classes.find((row) => row.id === classId)?.name, terms.find((row) => row.id === termId)?.name].filter(Boolean).join(" - ") : "";

  function openCreate() {
    setYearId(""); setTermId(""); setClassId(""); setSubjectId("");
    setCreateError("");
    setCreateTitle("");
    setCreateTeacherId("");
    setCreatePolicy(defaultGradePolicy);
    setCreateCheck({ scope: "", status: "loading", exists: false, course: null });
    setCreateOpen(true);
  }

  function openCourse(course: CourseOffering, mode: "view" | "edit") {
    setError(""); setMessage("");
    setSelectedMode(mode); setSelectedId(course.id);
  }

  async function createCourse(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !canCreate) return;
    setBusy(true); setCreateError(""); setError(""); setMessage("");
    try {
      await courseOfferingApi.create({ termId, primaryClassId: classId, subjectId, displayNameOverride: createTitle.trim(), teachers: createTeacherId ? [{ teacherId: createTeacherId, role: "PRIMARY_TEACHER" }] : [], gradebook: createPolicy });
      setSelectedId("");
      // Show the new course: filter to its class and term instead of losing it among all rows.
      setSearch(""); setSubmittedSearch(""); setSubjectFilter(""); setTeacherFilter(""); setAssignmentFilter(""); setStatusFilter(""); setGradeFilter("");
      setYearFilter(yearId); setTermFilter(termId); setClassFilter(classId); setPage(1);
      refresh();
      setCreateOpen(false);
      setMessage("Đã thêm môn học cho lớp");
    } catch (cause) { setCreateError(errorText(cause)); setCreateCheckVersion((version) => version + 1); }
    finally { setBusy(false); }
  }

  async function cancelDraft() {
    if (!cancelTarget || busy) return;
    setBusy(true); setError(""); setMessage("");
    try {
      await courseOfferingApi.cancelDraft(cancelTarget.id, cancelReason.trim());
      setCancelTarget(null); setCancelReason("");
      setMessage("Đã hủy môn học bản nháp");
      refresh();
    } catch (cause) { setError(errorText(cause)); setCancelTarget(null); }
    finally { setBusy(false); }
  }

  async function selectAllMatching() {
    if (selectingAll) return;
    setSelectingAll(true); setError("");
    try {
      const rows = await courseOfferingApi.listAll(filter);
      setChecked(Object.fromEntries(rows.filter(selectable).map((row) => [row.id, row.status])));
    } catch (cause) { setError(errorText(cause)); }
    finally { setSelectingAll(false); }
  }

  async function runBulk() {
    if (!bulkAction || busy) return;
    const action = bulkAction;
    const ids = action === "open" ? checkedDrafts : checkedOpen;
    setBusy(true); setError(""); setMessage(""); setBulkResult(null);
    const total: CourseBulkResult & { action: "open" | "close" } = { action, changedCount: 0, skippedCount: 0, errors: [] };
    try {
      for (let start = 0; start < ids.length; start += maxBulkCourses) {
        const part = await courseOfferingApi.bulkStatus(action, ids.slice(start, start + maxBulkCourses));
        total.changedCount += part.changedCount;
        total.skippedCount += part.skippedCount;
        total.errors.push(...part.errors);
      }
    } catch (cause) { setError(errorText(cause)); }
    finally {
      // Earlier batches stay applied even when a later one fails.
      setBulkResult(total); setBulkAction(null); setChecked({}); setBusy(false); refresh();
    }
  }

  return <div className="w-full">
    <div className="rounded-lg border border-slate-200 bg-white p-2.5 shadow-card">
      <ResponsiveFilterToolbar
 search={<DebouncedSearchInput className="!h-[42px] !rounded-lg focus:!ring-0" value={search} onValueChange={setSearch} onSearch={(value) => { setPage(1); setSubmittedSearch(value); }} placeholder="Tìm môn, lớp hoặc giáo viên" aria-label="Tìm môn học theo lớp" />}
 filters={[
 defineToolbarFilter({ id: "year", label: "Năm học", width: 190, active: Boolean(yearFilter), value: String(yearFilter), defaultValue: "", onChange: (value) => { setYearFilter(value); setTermFilter(""); setClassFilter(""); setPage(1); }, render: (value, onChange, { inPopup, setValue }) => (<CustomSelect value={value} options={[{ value: "", label: "Tất cả năm học" }, ...years.map((year) => ({ value: year.id, label: year.name }))]} buttonClassName="!h-[42px] !rounded-lg !ring-0" ariaLabel="Lọc theo năm học" onValueChange={(next) => { onChange(next); if (inPopup) { setValue("term", ""); setValue("class", ""); } }} />) }),
 defineToolbarFilter({ id: "term", label: "Học kỳ", width: 200, active: Boolean(termFilter), value: String(termFilter), defaultValue: "", onChange: (value) => { setTermFilter(value); setPage(1); }, render: (value, onChange, { values }) => (<CustomSelect value={value} options={[{ value: "", label: "Tất cả học kỳ" }, ...terms.filter((term) => !term.deletedAt && (!values.year || term.academicYearId === values.year)).map((term) => ({ value: term.id, label: values.year ? term.name : term.name + " · " + (years.find((year) => year.id === term.academicYearId)?.name ?? "") }))]} buttonClassName="!h-[42px] !rounded-lg !ring-0" ariaLabel="Lọc theo học kỳ" onValueChange={onChange} />) }),
 defineToolbarFilter({ id: "grade", label: "Khối", width: 160, active: Boolean(gradeFilter), value: String(gradeFilter), defaultValue: "", onChange: (value) => { setGradeFilter(value); setPage(1); }, render: (value, onChange) => (<CustomSelect value={value} options={[{ value: "", label: "Tất cả khối" }, ...gradeLevels.map((level) => ({ value: level.id, label: level.name }))]} buttonClassName="!h-[42px] !rounded-lg !ring-0" ariaLabel="Lọc theo khối" onValueChange={onChange} />) }),
 defineToolbarFilter({ id: "class", label: "Lớp học", width: 180, active: Boolean(classFilter), value: String(classFilter), defaultValue: "", onChange: (value) => { setClassFilter(value); setPage(1); }, render: (value, onChange, { values }) => (<CustomSelect value={value} searchable searchPlaceholder="Tìm lớp học..." options={[{ value: "", label: "Tất cả lớp" }, ...(values.year === yearFilter ? filterClasses : classes.filter((row) => !row.deletedAt && (!values.year || row.academicYearId === values.year))).map((row) => ({ value: row.id, label: values.year ? row.name : `${row.name} · ${years.find((year) => year.id === row.academicYearId)?.name ?? ""}` }))]} buttonClassName="!h-[42px] !rounded-lg !ring-0" ariaLabel="Lọc theo lớp học" onValueChange={onChange} />) }),
 defineToolbarFilter({ id: "subject", label: "Môn học", width: 180, active: Boolean(subjectFilter), value: String(subjectFilter), defaultValue: "", onChange: (value) => { setSubjectFilter(value); setPage(1); }, render: (value, onChange) => (<CustomSelect value={value} searchable searchPlaceholder="Tìm môn học..." options={[{ value: "", label: "Tất cả môn" }, ...subjects.filter((row) => !row.deletedAt).map((row) => ({ value: row.id, label: row.vietnameseName || row.name }))]} buttonClassName="!h-[42px] !rounded-lg !ring-0" ariaLabel="Lọc theo môn học" onValueChange={onChange} />) }),
 defineToolbarFilter({ id: "teacher", label: "Giáo viên", width: 200, active: Boolean(teacherFilter), value: String(teacherFilter), defaultValue: "", onChange: (value) => { setTeacherFilter(value); setPage(1); }, render: (value, onChange) => (<CustomSelect value={value} searchable searchPlaceholder="Tìm giáo viên..." options={[{ value: "", label: "Tất cả giáo viên" }, ...teachers.map((teacher) => ({ value: teacher.id, label: teacher.fullName }))]} buttonClassName="!h-[42px] !rounded-lg !ring-0" ariaLabel="Lọc theo giáo viên" onValueChange={onChange} />) }),
 defineToolbarFilter({ id: "assignment", label: "Phân công", width: 200, active: Boolean(assignmentFilter), value: String(assignmentFilter), defaultValue: "", onChange: (value) => { setAssignmentFilter(value); setPage(1); }, render: (value, onChange) => (<CustomSelect value={value} options={[{ value: "", label: "Tất cả phân công" }, { value: "NO_PRIMARY", label: "Chưa có giáo viên chính" }]} buttonClassName="!h-[42px] !rounded-lg !ring-0" ariaLabel="Lọc theo phân công" onValueChange={onChange} />) }),
 defineToolbarFilter({ id: "status", label: "Trạng thái", width: 180, active: Boolean(statusFilter), value: String(statusFilter), defaultValue: "", onChange: (value) => { setStatusFilter(value); setPage(1); }, render: (value, onChange) => (<CustomSelect value={value} options={statusFilterOptions} buttonClassName="!h-[42px] !rounded-lg !ring-0" ariaLabel="Lọc theo trạng thái" onValueChange={onChange} />) })
 ]}

 actions={<div className="flex min-w-0 max-w-full shrink-0 flex-wrap justify-end gap-2"><ExportExcelButton permission="course_offerings.read" path={() => courseExportPath(filter)} filename="mon-hoc-theo-lop.xlsx" /><Button permission="course_offerings.assign" variant="outline" className="!h-[42px] !rounded-lg" disabled={busy} onClick={() => setTeacherImportOpen(true)}><Upload className="size-4" />Import phân công</Button><Button permission="course_offerings.create" variant="outline" className="!h-[42px] !rounded-lg" disabled={busy} onClick={() => setCopyOpen(true)}><Copy className="size-4" />Sao chép học kỳ</Button><Button permission="course_offerings.create" variant="outline" className="!h-[42px] !rounded-lg" disabled={busy} onClick={() => setImportOpen(true)}><Upload className="size-4" />Import Excel</Button><Button permission="course_offerings.create" className="!h-[42px] !rounded-lg" disabled={busy} onClick={openCreate}><Plus className="size-4" />Thêm môn cho lớp</Button></div>}
 />
    </div>

    <section className="mt-2 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-card">
      {!selected && error && <p role="alert" className="m-4 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {!selected && message && <p role="status" className="m-4 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{message}</p>}
      {bulkResult && <div role="status" className="m-4 rounded-xl border border-slate-200 p-3 text-sm">
        <p className="font-bold text-slate-900">{bulkResult.action === "open" ? "Đã bắt đầu giảng dạy" : "Đã kết thúc"} {bulkResult.changedCount} môn học{bulkResult.skippedCount ? ` · bỏ qua ${bulkResult.skippedCount} môn đã đổi trạng thái` : ""}{bulkResult.errors.length ? ` · ${bulkResult.errors.length} môn chưa thực hiện được` : ""}</p>
        {bulkResult.errors.length > 0 && <div className="mt-2 max-h-40 space-y-1 overflow-y-auto text-xs text-rose-600">{bulkResult.errors.map((item) => <p key={item.courseId}>{item.name}: {item.message}</p>)}</div>}
      </div>}
      {checkedIds.length > 0 && <div className="flex flex-wrap items-center gap-2 border-b border-slate-100 bg-blue-50 px-4 py-2 text-sm" aria-label="Thao tác hàng loạt">
        <span className="font-bold text-slate-900">Đã chọn {checkedIds.length} môn</span>
        <Button variant="ghost" size="sm" disabled={busy || selectingAll} onClick={() => void selectAllMatching()}>{selectingAll && <LoaderCircle className="size-4 animate-spin" />}Chọn tất cả theo bộ lọc</Button>
        <Button variant="ghost" size="sm" disabled={busy} onClick={() => setChecked({})}>Bỏ chọn</Button>
        <div className="ml-auto flex flex-wrap gap-2">
          <Button permission="course_offerings.lifecycle" size="sm" disabled={busy || selectingAll || !checkedDrafts.length} onClick={() => setBulkAction("open")}><Play className="size-4" />Bắt đầu giảng dạy ({checkedDrafts.length})</Button>
          <Button permission="course_offerings.lifecycle" variant="outline" size="sm" disabled={busy || selectingAll || !checkedOpen.length} onClick={() => setBulkAction("close")}><Square className="size-4" />Kết thúc ({checkedOpen.length})</Button>
        </div>
      </div>}
      <TableScrollArea>
        <Table className="min-w-[1100px]" aria-label="Danh sách môn học theo lớp">
          <TableHeader className="!bg-brand-600 !text-white"><tr>
            <TableHead className="w-10"><Checkbox aria-label="Chọn tất cả môn trên trang này" checked={pageChecked} disabled={busy || loading || !pageSelectable.length} onChange={() => setCourseChecked(pageSelectable, !pageChecked)} /></TableHead><TableHead className="w-14 text-center">#</TableHead><TableHead>Môn học</TableHead><TableHead>Lớp</TableHead><TableHead>Năm học</TableHead><TableHead>Học kỳ</TableHead><TableHead>Giáo viên</TableHead><TableHead className="text-center">Học sinh</TableHead><TableHead>Trạng thái</TableHead><TableHead className="text-right">Thao tác</TableHead>
          </tr></TableHeader>
          <TableBody>
            {loading && <TableLoadingBarRow colSpan={10} />}
            {!loading && !courses.length && <TableEmptyRow colSpan={10} message={Object.values(filter).some(Boolean) ? "Không tìm thấy môn học phù hợp" : "Chưa có môn học theo lớp. Bấm Thêm môn cho lớp hoặc Import Excel để bắt đầu."} />}
            {!loading && courses.map((course, index) => {
              const schoolClass = course.schoolClass ?? classes.find((row) => row.id === course.primaryClassId);
              const subject = course.subject ?? subjects.find((row) => row.id === course.subjectId);
              const statusClass = course.cancelled ? "bg-rose-50 text-rose-600" : { DRAFT: "bg-slate-100 text-slate-600", OPEN: "bg-emerald-50 text-emerald-700", CLOSED: "bg-amber-50 text-amber-700", ARCHIVED: "bg-slate-100 text-slate-500" }[course.status];
              return <tr key={course.id} className="transition hover:bg-slate-50/70">
                <TableCell><Checkbox aria-label={`Chọn ${course.displayName}`} checked={Boolean(checked[course.id])} disabled={busy || !selectable(course)} onChange={() => setCourseChecked([course], !checked[course.id])} /></TableCell>
                <TableCell className="text-center text-xs text-slate-400">{(page - 1) * pageSize + index + 1}</TableCell>
                <TableCell><span className="block font-bold text-slate-900">{course.displayNameOverride || subject?.vietnameseName || subject?.name || course.displayName}</span><SubjectInactiveLabel subject={subject} /></TableCell>
                <TableCell className="font-bold text-brand-700">{schoolClass?.name ?? "--"}</TableCell>
                <TableCell>{years.find((year) => year.id === course.academicYearId)?.name ?? "--"}</TableCell>
                <TableCell>{course.term?.name ?? terms.find((term) => term.id === course.termId)?.name ?? "--"}</TableCell>
                <TableCell>{course.activeTeachers.length ? <ul className="space-y-1 text-sm">{course.activeTeachers.map((assignment) => <li key={assignment.teacherId}>{teachers.find((teacher) => teacher.id === assignment.teacherId)?.fullName ?? "Giáo viên đã phân công"}<span className="ml-1 text-xs text-slate-500">{course.activeTeachers.length > 1 || assignment.role !== "PRIMARY_TEACHER" ? "(cần rà soát)" : ""}</span></li>)}</ul> : <span className="text-sm text-slate-400">Chưa phân công</span>}</TableCell>
                <TableCell className="text-center">{course.activeStudentCount}</TableCell>
                <TableCell><span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-bold ${statusClass}`}>{courseStatusLabel(course)}</span></TableCell>
                <TableCell><div className="flex justify-end gap-1">
                  <Button permission="course_offerings.update" variant="ghost" size="sm" disabled={busy || course.status === "ARCHIVED"} aria-label={`Chỉnh sửa ${course.displayName}`} title="Chỉnh sửa môn học" onClick={() => openCourse(course, "edit")}><Pencil className="size-4" /></Button>
                  <Button permission="course_offerings.read" variant="ghost" size="sm" disabled={busy} aria-label={`Xem ${course.displayName}`} title="Xem chi tiết môn học" onClick={() => openCourse(course, "view")}><Eye className="size-4" /></Button>
                  {course.status === "DRAFT" && <Button permission="course_offerings.lifecycle" variant="ghost" size="sm" className="text-rose-600 hover:bg-rose-50" disabled={busy} aria-label={`Hủy bản nháp ${course.displayName}`} title="Hủy môn học bản nháp" onClick={() => { setError(""); setMessage(""); setCancelReason(""); setCancelTarget(course); }}><Ban className="size-4" /></Button>}
                </div></TableCell>
              </tr>;
            })}
          </TableBody>
        </Table>
      </TableScrollArea>
      <DataTableFooter rowCount={courses.length} totalItems={totalCourses} itemLabel="môn học theo lớp" page={page} totalPages={totalPages} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
    </section>

    <Modal open={createOpen} title="Thêm môn cho lớp" description="Thiết lập môn học, phân công giáo viên và cấu hình sổ điểm trong một lần." onClose={() => { if (!busy) setCreateOpen(false); }} width="max-w-5xl" bodyClassName="max-h-[70vh] overflow-y-auto" footer={<>
      <Button variant="outline" disabled={busy} onClick={() => setCreateOpen(false)}>Hủy</Button>
      <Button permission="course_offerings.create" type="submit" form="course-offering-create-form" disabled={busy || !canCreate}>{busy && <LoaderCircle className="size-4 animate-spin" />}{busy ? "Đang thêm..." : "Thêm môn cho lớp"}</Button>
    </>}>
      <form id="course-offering-create-form" onSubmit={(event) => void createCourse(event)}>
      {createError && <p role="alert" className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{createError}</p>}
      <fieldset disabled={busy} className="grid gap-4 sm:grid-cols-2">
        <CustomSelect label="Năm học" value={yearId} disabled={busy} options={[{ value: "", label: "Chọn năm học" }, ...createYears.map((year) => ({ value: year.id, label: year.name }))]} onValueChange={(value) => { setYearId(value); setTermId(""); setClassId(""); setCreateTeacherId(""); }} />
        <CustomSelect label="Học kỳ" value={termId} disabled={busy || !yearId} options={[{ value: "", label: "Chọn học kỳ" }, ...yearTerms.map((term) => ({ value: term.id, label: `${term.name} · ${termStatusLabels[term.status] ?? term.status}` }))]} onValueChange={(value) => { setTermId(value); setCreateTeacherId(""); }} />
        <CustomSelect label="Lớp" value={classId} disabled={busy || !yearId} searchable searchPlaceholder="Tìm lớp học..." options={[{ value: "", label: "Chọn lớp" }, ...yearClasses.map((schoolClass) => ({ value: schoolClass.id, label: schoolClass.name }))]} onValueChange={(value) => { setClassId(value); setCreateTeacherId(""); }} />
        <CustomSelect label="Môn học" value={subjectId} disabled={busy} searchable searchPlaceholder="Tìm môn học..." options={[{ value: "", label: "Chọn môn học" }, ...activeSubjects.map((subject) => ({ value: subject.id, label: [subject.vietnameseName || subject.name, subject.code].filter(Boolean).join(" · ") }))]} onValueChange={(value) => { setSubjectId(value); setCreateTeacherId(""); }} />
      </fieldset>
      {!createYears.length && <p className="mt-3 text-sm text-amber-700">Chưa có năm học đang diễn ra hoặc sắp diễn ra để thêm môn.</p>}
      <p className="mt-3 text-sm text-slate-500">Môn học áp dụng cho toàn bộ học sinh trong lớp.</p>
      {termId && classId && subjectId && !createChecked && !createCheckFailed && <p role="status" className="mt-3 flex items-center gap-2 text-sm text-slate-500"><LoaderCircle className="size-4 animate-spin" />Đang kiểm tra môn học và phân công giáo viên…</p>}
      {createCheckFailed && <div role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">Không thể kiểm tra môn học đã có. Vui lòng thử lại trước khi thêm.<Button variant="ghost" size="sm" onClick={() => setCreateCheckVersion((version) => version + 1)}>Thử lại</Button></div>}
      {alreadyAdded && <p role="alert" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{existingTeachers
        ? `Giáo viên ${existingTeachers} đã được gán dạy môn ${createSubjectName} của lớp ${createClassName} trong ${createTermName}. Không thể thêm trùng.`
        : `Môn ${createSubjectName} đã được thêm cho lớp ${createClassName} trong ${createTermName}. Hãy chỉnh sửa môn học hiện có để phân công giáo viên.`}</p>}
      {!activeSubjects.length && <p className="mt-3 text-sm text-amber-700">Chưa có môn học hoạt động. <Link className="underline" href="/admin/subjects">Thêm môn học</Link> trước khi thêm môn cho lớp.</p>}
      <label className="mt-4 block text-sm font-bold text-slate-700">Tên hiển thị môn học
        <Input className="mt-2 w-full" value={createTitle} maxLength={120} placeholder={defaultCreateTitle || "Tự động theo môn, lớp và học kỳ"} disabled={busy} onChange={(event) => setCreateTitle(event.target.value)} />
      </label>
      <p className="mt-1 text-xs text-slate-500">Để trống để dùng tên tự động.</p>
      <section className="mt-5 border-t border-slate-100 pt-4" aria-label="Phân công giáo viên">
        <h3 className="font-bold text-slate-900">Giáo viên phụ trách</h3>
        <CustomSelect className="mt-3" label="Giáo viên" value={createTeacherId} searchable searchPlaceholder="Tìm giáo viên..." disabled={busy || !createChecked || alreadyAdded} options={[{ value: "", label: "Chưa phân công" }, ...teachers.map((teacher) => ({ value: teacher.id, label: teacher.fullName }))]} onValueChange={setCreateTeacherId} />
        <p className="mt-2 text-xs text-slate-500">Mỗi lớp–môn có một giáo viên phụ trách. Có thể phân công sau, trước khi bắt đầu giảng dạy.</p>
      </section>
      <section className="mt-5 border-t border-slate-100 pt-4" aria-label="Cấu hình sổ điểm">
        <h3 className="font-bold text-slate-900">Cấu hình sổ điểm</h3>
        <div className="mt-3 flex flex-wrap items-end gap-3 rounded-xl border border-blue-100 bg-blue-50/40 p-4"><GradebookPolicyFields policy={createPolicy} onChange={setCreatePolicy} disabled={busy} /></div>
        <p className="mt-2 text-xs text-slate-500">Sổ điểm được tạo cùng môn học, theo lớp và học kỳ đã chọn.</p>
      </section>
      <p className="mt-4 text-xs text-slate-500">Môn học được lưu ở trạng thái bản nháp. Sau khi thêm, vào cấu hình để bắt đầu giảng dạy.</p>
      </form>
    </Modal>

    <Modal open={Boolean(selected) && selectedMode === "view"} title={`${selectedMode === "view" ? "Xem" : "Chỉnh sửa"} môn học${selected ? `: ${selected.displayName}` : ""}`} description={selectedMode === "view" ? "Thông tin môn học, giáo viên, học sinh và sổ điểm." : "Quản lý giáo viên, học sinh và sổ điểm của môn học."} onClose={() => { if (!busy) setSelectedId(""); }} width="max-w-5xl" bodyClassName="max-h-[76vh] overflow-y-auto">
      {error && <p role="alert" className="mb-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {message && <p role="status" className="mb-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{message}</p>}
      {membersLoading && <p className="flex items-center gap-2 text-sm text-slate-500"><LoaderCircle className="size-4 animate-spin" />Đang tải thông tin môn học...</p>}
      {selected && !membersLoading && members && selectedMode === "view" && <CourseOfferingDetails course={selected} members={members} roster={roster} subjectName={selected.subject?.vietnameseName || selected.subject?.name || subjects.find((row) => row.id === selected.subjectId)?.vietnameseName || subjects.find((row) => row.id === selected.subjectId)?.name || "--"} className={selected.schoolClass?.name ?? classes.find((row) => row.id === selected.primaryClassId)?.name ?? "--"} yearName={years.find((row) => row.id === selected.academicYearId)?.name ?? "--"} termName={selected.term?.name ?? terms.find((row) => row.id === selected.termId)?.name ?? "--"} statusLabel={courseStatusLabel(selected)} />}

    </Modal>
    {selected && selectedMode === "edit" && <CourseOfferingEditor key={selected.id} course={selected} teachers={teachers}
      yearName={years.find((row) => row.id === selected.academicYearId)?.name ?? "--"}
      termName={selected.term?.name ?? terms.find((row) => row.id === selected.termId)?.name ?? "--"}
      subjectName={selected.subject?.vietnameseName || selected.subject?.name || subjects.find((row) => row.id === selected.subjectId)?.vietnameseName || subjects.find((row) => row.id === selected.subjectId)?.name || "--"}
      className={selected.schoolClass?.name ?? classes.find((row) => row.id === selected.primaryClassId)?.name ?? "--"}
      onClose={() => setSelectedId("")} onSaved={(updated) => {
        setCourses((rows) => rows.map((row) => row.id === updated.id ? updated : row));
        setSelectedId(""); setMessage("Đã cập nhật môn học và phân công giảng dạy");
      }} />}
    <CourseOfferingCopyModal open={copyOpen} years={years} terms={terms} classes={classes} onClose={() => setCopyOpen(false)} onCopied={(result, target) => {
      if (!result.createdCount) return;
      // Show the new drafts: they are in the target term.
      setSearch(""); setSubmittedSearch(""); setSubjectFilter(""); setTeacherFilter(""); setAssignmentFilter(""); setClassFilter(""); setGradeFilter("");
      setYearFilter(target.academicYearId); setTermFilter(target.id); setStatusFilter("DRAFT"); setPage(1);
      setMessage(`Đã sao chép ${result.createdCount} môn học`);
      refresh();
    }} />
    <ConfirmationDialog open={bulkAction !== null} title={bulkAction === "close" ? "Kết thúc nhiều môn học" : "Bắt đầu giảng dạy nhiều môn"} onClose={() => setBulkAction(null)} onConfirm={() => void runBulk()} loading={busy} confirmVariant={bulkAction === "close" ? "danger" : "primary"} confirmLabel={bulkAction === "close" ? "Kết thúc" : "Bắt đầu giảng dạy"}>
      {bulkAction === "close"
        ? <p>Kết thúc <b>{checkedOpen.length}</b> môn đang giảng dạy. Môn đã kết thúc không mở lại được và không còn hiển thị là đang học với học sinh.</p>
        : <p>Mở <b>{checkedDrafts.length}</b> môn bản nháp cho giáo viên và học sinh. Môn chưa đủ điều kiện (ví dụ thiếu giáo viên chính, học kỳ chưa diễn ra) được giữ nguyên và báo lại.</p>}
    </ConfirmationDialog>
    <CourseOfferingImportModal open={importOpen} years={years} terms={terms} onClose={() => setImportOpen(false)} onImported={(result) => {
      if (!result.createdCount) return;
      setMessage(`Đã import ${result.createdCount} môn học theo lớp`);
      refresh();
    }} />
    <WorkbookImportModal open={teacherImportOpen} title="Import phân công giảng dạy" description="Gán giáo viên cho các môn đã có trong một học kỳ từ tệp Excel." permission="course_offerings.assign"
      scope={{ field: "termId", label: "Học kỳ", options: openTerms.map((term) => ({ value: term.id, label: `${term.name} · ${years.find((year) => year.id === term.academicYearId)?.name ?? ""}` })), initial: openTerms.find((term) => term.status === "ACTIVE")?.id ?? openTerms[0]?.id ?? "" }}
      notes={<><p><b>Trang PHAN_CONG</b>: CLASS_CODE, SUBJECT_CODE (bắt buộc), PRIMARY_TEACHER (tên tài khoản của một giáo viên phụ trách).</p><p className="mt-1">Mỗi lớp–môn chỉ có một giáo viên. Chỉ gán cho môn đã được tạo cho lớp; dòng lỗi được báo lại.</p></>}
      templatePath="/course-offerings/teacher-import-template" templateName="mau-phan-cong-giang-day.xlsx" uploadPath="/course-offerings/import-teachers"
      summary={(result) => `Đã phân công ${result.assignedCount ?? 0}/${result.totalRows} dòng, ${result.skippedCount ?? 0} dòng không có gì thay đổi.`}
      onClose={() => setTeacherImportOpen(false)} onImported={refresh} />
    <ConfirmationDialog open={Boolean(cancelTarget)} title="Hủy môn học bản nháp" onClose={() => setCancelTarget(null)} onConfirm={() => void cancelDraft()} loading={busy} confirmVariant="danger" confirmLabel="Hủy bản nháp" cancelLabel="Giữ lại">
      <p>Môn học <b>{cancelTarget?.displayName}</b> sẽ chuyển sang trạng thái <b>Đã hủy</b>, không còn hiển thị với giáo viên và học sinh. Lịch sử thao tác vẫn được giữ lại.</p>
      <p className="mt-2 text-xs text-slate-500">Chỉ hủy được khi môn chưa có nội dung, bài tập, bài kiểm tra hoặc điểm.</p>
      <Textarea className="mt-3" label="Lý do (không bắt buộc)" value={cancelReason} maxLength={500} placeholder="Ví dụ: tạo nhầm lớp" onChange={(event) => setCancelReason(event.target.value)} />
    </ConfirmationDialog>
  </div>;
}
