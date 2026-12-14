"use client";

import { useEffect, useState } from "react";
import { AlertTriangle, ArrowRight, CheckCircle2, Eye, LoaderCircle, Search, UsersRound, XCircle } from "lucide-react";
import Link from "@/components/ui/portal-link";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableEmptyRow, TableHead, TableHeader, TableLoadingBarRow } from "@/components/ui/data-table";
import { DataTableFooter } from "@/components/ui/data-table-footer";
import { CustomSelect, Input } from "@/components/ui/form-control";
import { Modal } from "@/components/ui/modal";
import { TableScrollArea } from "@/components/ui/table-scroll-area";
import { academicDataService } from "@/lib/assessment-api";
import { ApiError, authenticatedRequest } from "@/lib/auth-api";
import { courseOfferingApi, type CourseOffering } from "@/lib/course-offering-api";
import { matchesSearchKeyword } from "@/lib/search-keyword";

interface TeacherLoad {
  teacherId: string; fullName: string; accountName: string;
  primaryCourses: number; coCourses: number; classes: number; subjects: number;
  assignments?: number; reviewCourses?: number;
}
type AssignmentFilter = "all" | "assigned" | "unassigned" | "review";
const message = (error: unknown, fallback: string) => error instanceof ApiError ? error.message : fallback;
// Keep the new UI compatible while the API and frontend roll out separately.
const assignmentCount = (row: TeacherLoad) => row.assignments ?? row.primaryCourses + row.coCourses;
const needsReview = (row: TeacherLoad) => (row.reviewCourses ?? row.coCourses) > 0;

export function TeacherLoadPanel() {
  const [terms, setTerms] = useState<{ value: string; label: string }[]>([]);
  const [termId, setTermId] = useState("");
  const [rows, setRows] = useState<TeacherLoad[]>([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<AssignmentFilter>("all");
  const [sort, setSort] = useState("name");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const [selected, setSelected] = useState<TeacherLoad | null>(null);

  useEffect(() => {
    let active = true;
    void Promise.all([academicDataService.getAcademicYears(true), academicDataService.getTerms()])
      .then(([years, loaded]) => {
        if (!active) return;
        const live = loaded.filter((term) => !term.deletedAt);
        setTerms(live.map((term) => ({ value: term.id, label: `${term.name} · ${years.find((year) => year.id === term.academicYearId)?.name ?? ""}` })));
        const first = live.find((term) => term.status === "ACTIVE") ?? live[0];
        if (first) setTermId((current) => live.some((term) => term.id === current) ? current : first.id);
        else { setTermId(""); setRows([]); setLoading(false); }
      })
      .catch((cause) => { if (active) { setError(message(cause, "Không thể tải học kỳ")); setLoading(false); } });
    return () => { active = false; };
  }, [reload]);

  useEffect(() => {
    if (!termId) return;
    let current = true;
    setLoading(true); setError(""); setRows([]);
    void authenticatedRequest<TeacherLoad[]>(`/teacher-loads?termId=${encodeURIComponent(termId)}`)
      .then((result) => { if (current) setRows(result); })
      .catch((cause) => { if (current) setError(message(cause, "Không thể tải thống kê phân công")); })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [termId, reload]);

  const assigned = rows.filter((row) => assignmentCount(row) > 0).length;
  const review = rows.filter(needsReview).length;
  const shown = rows.filter((row) => matchesSearchKeyword(`${row.fullName} ${row.accountName}`, search)
    && (filter === "all" || filter === "assigned" && assignmentCount(row) > 0 || filter === "unassigned" && assignmentCount(row) === 0 || filter === "review" && needsReview(row)))
    .sort((left, right) => (sort === "most" ? assignmentCount(right) - assignmentCount(left) : sort === "least" ? assignmentCount(left) - assignmentCount(right) : 0) || left.fullName.localeCompare(right.fullName, "vi"));
  const totalPages = Math.max(1, Math.ceil(shown.length / pageSize));
  const currentPage = Math.min(page, totalPages);
  const paged = shown.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const ready = !loading && !error && Boolean(termId);
  const manageHref = `/admin/course-offerings?${new URLSearchParams(termId ? { termId } : {})}`;
  function chooseFilter(value: AssignmentFilter) { setFilter(value); setPage(1); }

  return <div className="min-w-0 space-y-4">
    <header className="flex flex-wrap items-start justify-between gap-3">
      <div><h1 className="text-xl font-bold text-slate-900">Phân công giảng dạy</h1><p className="mt-1 text-sm leading-6 text-slate-500">Xem giáo viên phụ trách các lớp và môn học trong từng học kỳ.</p></div>
      <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
        <CustomSelect className="w-full sm:w-64" value={termId} disabled={!terms.length} placeholder="Chưa có học kỳ" options={terms} ariaLabel="Chọn học kỳ" onValueChange={(id) => { setTermId(id); setPage(1); setSelected(null); }} />
        <Link href={manageHref} className="inline-flex min-h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">Quản lý phân công<ArrowRight className="size-4" aria-hidden="true" /></Link>
      </div>
    </header>

    <div className="grid grid-cols-3 gap-2 sm:gap-3" aria-label="Tổng quan phân công">
      {([
        ["all", "Tổng giáo viên", rows.length, UsersRound],
        ["assigned", "Đã phân công", assigned, CheckCircle2],
        ["unassigned", "Chưa phân công", rows.length - assigned, UsersRound],
      ] as const).map(([value, label, count, Icon]) => <Button key={value} variant="plain" disabled={!ready} aria-pressed={filter === value} onClick={() => chooseFilter(value)} className={`flex items-center gap-3 rounded-xl border bg-white p-3 text-left sm:p-4 ${filter === value ? "border-brand-400 ring-1 ring-brand-100" : "border-slate-200 hover:border-brand-300"}`}>
        <span className={`hidden size-10 shrink-0 place-items-center rounded-lg sm:grid ${value === "assigned" ? "bg-emerald-50 text-emerald-700" : value === "unassigned" ? "bg-amber-50 text-amber-700" : "bg-brand-50 text-brand-600"}`}><Icon className="size-5" aria-hidden="true" /></span>
        <span><span className="block min-h-8 text-xs font-semibold text-slate-500 sm:min-h-0">{label}</span><span className="mt-1 block text-2xl font-bold text-slate-900">{ready ? count : "—"}</span></span>
      </Button>)}
    </div>

    {ready && review > 0 && <div role="status" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"><span className="flex items-start gap-2"><AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden="true" />{review} giáo viên có phân công cũ cần rà soát để mỗi lớp–môn có một giáo viên.</span><Button variant="plain" className="min-h-9 font-semibold underline" onClick={() => chooseFilter("review")}>Xem danh sách cần rà soát</Button></div>}
    {error ? <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"><span className="flex items-center gap-2"><XCircle className="size-4" />{error}</span><Button variant="outline" onClick={() => setReload((value) => value + 1)}>Thử lại</Button></div> : <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-100 p-4">
        <Input containerClassName="w-full sm:max-w-sm" icon={Search} aria-label="Tìm giáo viên" value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Tìm tên hoặc tài khoản giáo viên" />
        <CustomSelect className="w-full sm:w-56" value={sort} ariaLabel="Sắp xếp giáo viên" options={[{ value: "name", label: "Tên giáo viên A–Z" }, { value: "most", label: "Phân công: nhiều trước" }, { value: "least", label: "Phân công: ít trước" }]} onValueChange={(value) => { setSort(value); setPage(1); }} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs leading-5 text-slate-500"><span>{loading ? "Đang tải danh sách…" : `${shown.length} giáo viên${filter === "assigned" ? " đã phân công" : filter === "unassigned" ? " chưa phân công" : filter === "review" ? " cần rà soát" : ""}`}</span><span>Một phân công = một môn học tại một lớp.</span></div>
      <div className="sm:hidden">
        {loading ? <p className="p-4 text-sm text-slate-500">Đang tải danh sách…</p> : !paged.length ? <p className="p-4 text-sm text-slate-500">{!terms.length ? "Chưa có học kỳ để xem phân công" : "Không có giáo viên phù hợp với bộ lọc"}</p> : <ul aria-label="Phân công theo giáo viên" className="max-h-[640px] space-y-3 overflow-y-auto p-3">
          {paged.map((row) => <li key={row.teacherId} className="rounded-xl border border-slate-200 p-3">
            <p className="break-words text-sm font-semibold text-slate-900">{row.fullName}</p><p className="mt-0.5 break-words text-xs text-slate-500">{row.accountName}</p>
            <p className={`mt-2 text-xs font-semibold ${needsReview(row) ? "text-amber-700" : assignmentCount(row) ? "text-emerald-700" : "text-slate-500"}`}>{needsReview(row) ? "Cần rà soát" : assignmentCount(row) ? "Đã phân công" : "Chưa phân công"}</p>
            <dl className="mt-3 grid grid-cols-3 gap-2 rounded-lg bg-slate-50 p-2 text-center">{[["Phân công", assignmentCount(row)], ["Lớp", row.classes], ["Môn", row.subjects]].map(([label, value]) => <div key={label}><dt className="text-xs text-slate-500">{label}</dt><dd className="mt-1 text-sm font-bold text-slate-900">{value}</dd></div>)}</dl>
            <Button variant="ghost" className="mt-2 w-full" aria-label={`Xem phân công của ${row.fullName}`} onClick={() => setSelected(row)}><Eye className="size-4" aria-hidden="true" />Xem lớp và môn</Button>
          </li>)}
        </ul>}
      </div>
      <TableScrollArea className="hidden sm:block" aria-label="Thống kê phân công giáo viên">
        <Table className="min-w-[760px]">
          <TableHeader className="!bg-brand-600 !text-white"><tr><TableHead>Giáo viên</TableHead><TableHead className="text-center">Số phân công</TableHead><TableHead className="text-center">Số lớp</TableHead><TableHead className="text-center">Số môn</TableHead><TableHead>Trạng thái</TableHead><TableHead className="text-right">Chi tiết</TableHead></tr></TableHeader>
          <TableBody>
            {loading && <TableLoadingBarRow colSpan={6} />}
            {!loading && !paged.length && <TableEmptyRow colSpan={6} message={!terms.length ? "Chưa có học kỳ để xem phân công" : !rows.length ? "Chưa có giáo viên trong học kỳ này" : "Không có giáo viên phù hợp với bộ lọc"} />}
            {!loading && paged.map((row) => <tr key={row.teacherId} className="hover:bg-slate-50/70">
              <TableCell><p className="font-semibold text-slate-900">{row.fullName}</p><p className="mt-0.5 text-xs text-slate-500">{row.accountName}</p></TableCell>
              <TableCell className="text-center font-bold text-slate-900">{assignmentCount(row)}</TableCell>
              <TableCell className="text-center">{row.classes}</TableCell><TableCell className="text-center">{row.subjects}</TableCell>
              <TableCell><span className={`inline-flex rounded-full px-2.5 py-1 text-xs font-semibold ${needsReview(row) ? "bg-amber-50 text-amber-800" : assignmentCount(row) ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>{needsReview(row) ? "Cần rà soát" : assignmentCount(row) ? "Đã phân công" : "Chưa phân công"}</span></TableCell>
              <TableCell className="text-right"><Button variant="ghost" size="sm" aria-label={`Xem phân công của ${row.fullName}`} onClick={() => setSelected(row)}><Eye className="size-4" aria-hidden="true" />Xem</Button></TableCell>
            </tr>)}
          </TableBody>
        </Table>
      </TableScrollArea>
      {!loading && <DataTableFooter rowCount={paged.length} totalItems={shown.length} itemLabel="giáo viên" page={currentPage} totalPages={totalPages} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />}
    </section>}
    {selected && <TeacherAssignmentDetails teacher={selected} termId={termId} termName={terms.find((term) => term.value === termId)?.label ?? ""} onClose={() => setSelected(null)} />}
  </div>;
}

function TeacherAssignmentDetails({ teacher, termId, termName, onClose }: { teacher: TeacherLoad; termId: string; termName: string; onClose: () => void }) {
  const [courses, setCourses] = useState<CourseOffering[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let active = true;
    setLoading(true); setError(""); setCourses([]);
    void courseOfferingApi.listAll({ teacherId: teacher.teacherId, termId })
      .then((rows) => { if (active) setCourses(rows.filter((row) => row.status !== "ARCHIVED" && !row.cancelled)); })
      .catch((cause) => { if (active) setError(message(cause, "Không thể tải chi tiết phân công")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [teacher.teacherId, termId, reload]);
  const href = `/admin/course-offerings?${new URLSearchParams({ termId, teacherId: teacher.teacherId })}`;
  return <Modal open title={teacher.fullName} description={`${teacher.accountName} · ${termName}`} width="max-w-2xl" onClose={onClose} footer={<><Button variant="outline" onClick={onClose}>Đóng</Button><Link href={href} className="inline-flex min-h-10 items-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-bold text-white hover:bg-brand-700">Điều chỉnh phân công<ArrowRight className="size-4" aria-hidden="true" /></Link></>}>
    {loading ? <p className="flex items-center gap-2 py-6 text-sm text-slate-500"><LoaderCircle className="size-4 animate-spin" />Đang tải phân công…</p> : error ? <div role="alert" className="text-sm text-rose-700"><p>{error}</p><Button variant="outline" className="mt-3" onClick={() => setReload((value) => value + 1)}>Thử lại</Button></div> : courses.length ? <ul className="max-h-[60vh] space-y-3 overflow-y-auto">{courses.map((course) => <li key={course.id} className="rounded-xl border border-slate-200 p-4"><p className="font-semibold text-slate-900">{course.subject?.vietnameseName || course.subject?.name || course.displayName}</p><p className="mt-1 text-sm text-slate-500">{course.schoolClass?.name ?? "Lớp học"} · {course.term?.name ?? termName}</p>{(course.activeTeachers.length > 1 || course.activeTeachers.some((row) => row.role !== "PRIMARY_TEACHER")) && <p className="mt-2 text-xs font-semibold text-amber-700">Cần chọn một giáo viên phụ trách cho lớp–môn này.</p>}</li>)}</ul> : <p className="py-6 text-sm text-slate-500">Giáo viên chưa được phân công lớp–môn nào trong học kỳ này.</p>}
  </Modal>;
}
