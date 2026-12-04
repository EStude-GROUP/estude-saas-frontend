"use client";

import { defineToolbarFilter, ResponsiveFilterToolbar } from "@/components/ui/responsive-filter-toolbar";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Edit3, Layers, LoaderCircle, Plus, Search, Settings2, Trash2, Upload, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Table, TableBody, TableCell, TableEmptyRow, TableHead, TableHeader, TableLoadingBarRow } from "@/components/ui/data-table";
import { DataTableFooter } from "@/components/ui/data-table-footer";
import { CustomSelect, Input, Checkbox } from "@/components/ui/form-control";
import { Modal } from "@/components/ui/modal";
import { useActionNotification } from "@/components/ui/action-notification";
import { academicDataService } from "@/lib/assessment-api";
import { ExportExcelButton, WorkbookImportModal } from "@/components/admin/workbook-tools";
import { AcademicTrashButton } from "@/components/admin/academic-trash";
import { GradeLevelManager } from "@/components/admin/grade-level-manager";
import { matchesSearchKeyword } from "@/lib/search-keyword";
import { ApiError } from "@/lib/auth-api";
import type { AcademicYear, GradeLevel, SchoolClass } from "@/types/assessment";
import { ClassStudentAssignmentContent } from "@/components/admin/class-assignment-panel";
import { useRouter } from "@/lib/portal-navigation";
import { TableScrollArea } from "@/components/ui/table-scroll-area";

const noGradeLevel = "00000000-0000-0000-0000-000000000000";
const statusOptions = [
  { value: "", label: "Tất cả trạng thái" },
  { value: "ACTIVE", label: "Đang hoạt động" },
  { value: "INACTIVE", label: "Ngừng hoạt động" },
];

function errorMessage(error: unknown, fallback: string) {
  if (!(error instanceof ApiError)) return fallback;
  return error.details.length ? error.details.join(" · ") : error.message;
}

export function ClassManagementPanel() {
  const router = useRouter();
  const { notify } = useActionNotification();
  const [classes, setClasses] = useState<SchoolClass[]>([]);
  const [years, setYears] = useState<AcademicYear[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [yearFilter, setYearFilter] = useState("");
  const [gradeFilter, setGradeFilter] = useState("");
  const [gradeLevels, setGradeLevels] = useState<GradeLevel[]>([]);
  const [gradeManagerOpen, setGradeManagerOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<SchoolClass | null>(null);
  const [deleteClass, setDeleteClass] = useState<SchoolClass | null>(null);
  const [form, setForm] = useState({ academicYearId: "", code: "", name: "", gradeLevelId: "", isActive: true });
  const [saving, setSaving] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [editTab, setEditTab] = useState<"info" | "members">("info");

  const filteredClasses = useMemo(() => classes.filter((item) => {
    const matchesSearch = matchesSearchKeyword(item.keyword, search);
    const matchesStatus = !statusFilter || (statusFilter === "ACTIVE" ? item.isActive : !item.isActive);
    const matchesYear = !yearFilter || item.academicYearId === yearFilter;
    const matchesGrade = !gradeFilter || (gradeFilter === "NONE" ? !item.gradeLevelId : item.gradeLevelId === gradeFilter);
    return matchesSearch && matchesStatus && matchesYear && matchesGrade;
  }), [classes, search, statusFilter, yearFilter, gradeFilter]);
  const totalPages = Math.max(1, Math.ceil(filteredClasses.length / pageSize));
  const pagedClasses = filteredClasses.slice((page - 1) * pageSize, page * pageSize);
  const yearOptions = years.map((year) => ({ value: year.id, label: year.name }));
  const gradeLevelOptions = gradeLevels.map((level) => ({ value: level.id, label: level.name }));
  const loadGradeLevels = async () => { setGradeLevels(await academicDataService.getGradeLevels()); };

  const importYears = years.filter((year) => year.status !== "COMPLETED");
  const exportPath = () => {
    const params = new URLSearchParams();
    if (yearFilter) params.set("academicYearId", yearFilter);
    if (gradeFilter && gradeFilter !== "NONE") params.set("gradeLevelId", gradeFilter);
    return `/classes/export${params.size ? `?${params}` : ""}`;
  };

  async function load() {
    setIsLoading(true); setError("");
    try {
      const [loadedClasses, loadedYears, loadedLevels] = await Promise.all([academicDataService.getClasses(undefined, true), academicDataService.getAcademicYears(true), academicDataService.getGradeLevels()]);
      setClasses(loadedClasses); setYears(loadedYears); setGradeLevels(loadedLevels);
    } catch (cause) { setError(errorMessage(cause, "Không thể tải danh sách lớp học")); }
    finally { setIsLoading(false); }
  }

  useEffect(() => { void load(); }, []);
  useEffect(() => { if (page > totalPages) setPage(totalPages); }, [page, totalPages]);

  function openCreate() {
    setEditingClass(null);
    setEditTab("info");
    setForm({ academicYearId: years.find((year) => year.status === "ACTIVE")?.id ?? years[0]?.id ?? "", code: "", name: "", gradeLevelId: "", isActive: true });
    setIsModalOpen(true);
  }

  function openEdit(item: SchoolClass) {
    setEditingClass(item);
    setEditTab("info");
    setForm({ academicYearId: item.academicYearId, code: item.code, name: item.name, gradeLevelId: item.gradeLevelId ?? "", isActive: item.isActive });
    setIsModalOpen(true);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setSaving(true); setError("");
    try {
      const payload = { ...form, gradeLevelId: form.gradeLevelId || noGradeLevel };
      if (editingClass) await academicDataService.updateClass(editingClass.id, payload);
      else await academicDataService.createClass(payload);
      setIsModalOpen(false); await load();
      notify(editingClass ? "Đã cập nhật lớp học" : "Đã tạo lớp học", { key: "class-saved" });
    } catch (cause) { setError(errorMessage(cause, "Không thể lưu lớp học")); }
    finally { setSaving(false); }
  }

  async function handleDelete() {
    if (!deleteClass) return;
    setSaving(true); setError("");
    try { await academicDataService.deleteClass(deleteClass.id); setDeleteClass(null); await load(); notify("Đã ngừng sử dụng lớp học", { key: "class-deleted" }); }
    catch (cause) { setError(errorMessage(cause, "Không thể xóa lớp học")); }
    finally { setSaving(false); }
  }

  return <div className="w-full">
    <div className="rounded-lg border border-slate-200 bg-white p-2.5 shadow-card">
      <ResponsiveFilterToolbar
 search={<Input containerClassName="search-field" icon={Search} value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} placeholder="Tìm theo mã hoặc tên lớp" />}
 filters={[
 defineToolbarFilter({ id: "year", label: "Năm học", width: 190, active: Boolean(yearFilter), value: String(yearFilter), defaultValue: "", onChange: (value) => { setYearFilter(value); setPage(1); }, render: (value, onChange) => (<CustomSelect value={value} options={[{ value: "", label: "Tất cả năm học" }, ...yearOptions]} buttonClassName="!h-[42px] !rounded-lg !ring-0" ariaLabel="Lọc theo năm học" onValueChange={onChange} />) }),
 defineToolbarFilter({ id: "grade", label: "Khối", width: 170, active: Boolean(gradeFilter), value: String(gradeFilter), defaultValue: "", onChange: (value) => { setGradeFilter(value); setPage(1); }, render: (value, onChange) => (<CustomSelect value={value} options={[{ value: "", label: "Tất cả khối" }, ...gradeLevelOptions, { value: "NONE", label: "Chưa gán khối" }]} buttonClassName="!h-[42px] !rounded-lg !ring-0" ariaLabel="Lọc theo khối" onValueChange={onChange} />) }),
 defineToolbarFilter({ id: "status", label: "Trạng thái", width: 200, active: Boolean(statusFilter), value: String(statusFilter), defaultValue: "", onChange: (value) => { setStatusFilter(value); setPage(1); }, render: (value, onChange) => (<CustomSelect value={value} options={statusOptions} buttonClassName="!h-[42px] !rounded-lg !ring-0" ariaLabel="Lọc theo trạng thái" onValueChange={onChange} />) })
 ]}

 actions={<div className="flex shrink-0 flex-wrap justify-end gap-2"><AcademicTrashButton className="!h-[42px] !rounded-lg" onRestored={() => void load()} /><ExportExcelButton permission="classes.read" path={exportPath} filename="danh-sach-lop.xlsx" /><Button permission="classes.create" variant="outline" className="!h-[42px] !rounded-lg" onClick={() => setImportOpen(true)}><Upload className="size-4" />Import Excel</Button><Button permission="classes.update" variant="outline" className="!h-[42px] !rounded-lg" onClick={() => setGradeManagerOpen(true)}><Layers className="size-4" />Quản lý khối</Button><Button permission="classes.create" className="!h-[42px] !rounded-lg" onClick={openCreate}><Plus className="size-4" />Thêm lớp học</Button></div>}
 />
    </div>
    <section className="mt-2 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-card">
      {error ? <p className="m-4 flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-700"><XCircle className="size-4" />{error}</p> : null}
      <TableScrollArea><Table className="min-w-[980px]"><TableHeader className="!bg-brand-600 !text-white"><tr><TableHead className="w-14 text-center">#</TableHead><TableHead>Mã lớp</TableHead><TableHead>Tên lớp</TableHead><TableHead>Khối</TableHead><TableHead>Năm học</TableHead><TableHead>Trạng thái</TableHead><TableHead className="w-64 text-right">Thao tác</TableHead></tr></TableHeader><TableBody>{isLoading ? <TableLoadingBarRow colSpan={7} /> : null}{!isLoading && pagedClasses.length === 0 ? <TableEmptyRow colSpan={7} message="Không tìm thấy lớp học" /> : null}{!isLoading ? pagedClasses.map((item, index) => <tr key={item.id} className="transition hover:bg-slate-50/70"><TableCell className="text-center text-xs text-slate-400">{(page - 1) * pageSize + index + 1}</TableCell><TableCell className="font-mono text-sm font-bold text-brand-700">{item.code}</TableCell><TableCell className="font-bold text-slate-900">{item.name}</TableCell><TableCell className="text-sm text-slate-600">{gradeLevels.find((level) => level.id === item.gradeLevelId)?.name ?? <span className="text-slate-400">Chưa gán</span>}</TableCell><TableCell className="text-sm text-slate-600">{years.find((year) => year.id === item.academicYearId)?.name ?? "--"}</TableCell><TableCell><span className={`rounded-full px-2.5 py-1 text-xs font-bold ${item.isActive ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-500"}`}>{item.isActive ? "Đang hoạt động" : "Ngừng hoạt động"}</span></TableCell><TableCell><div className="flex justify-end gap-1"><Button permission="course_offerings.read" variant="ghost" size="sm" aria-label={`Môn học theo lớp ${item.name}`} title="Môn học theo lớp" onClick={() => router.push(`/admin/course-offerings?classId=${encodeURIComponent(item.id)}`)}><Settings2 className="size-4" /></Button><Button permission="classes.update" variant="ghost" size="sm" aria-label={`Sửa ${item.name}`} onClick={() => openEdit(item)}><Edit3 className="size-4" /></Button><Button permission="classes.delete" variant="ghost" size="sm" className="text-rose-600 hover:bg-rose-50" aria-label={`Xóa ${item.name}`} onClick={() => setDeleteClass(item)}><Trash2 className="size-4" /></Button></div></TableCell></tr>) : null}</TableBody></Table></TableScrollArea>
      <DataTableFooter rowCount={pagedClasses.length} totalItems={filteredClasses.length} itemLabel="lớp học" page={page} totalPages={totalPages} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={(size) => { setPageSize(size); setPage(1); }} />
    </section>
    <Modal open={isModalOpen} title={editingClass ? "Chỉnh sửa lớp học" : "Thêm lớp học"} description="Lớp học luôn thuộc một năm học cụ thể." onClose={() => setIsModalOpen(false)} width={editingClass ? "max-w-5xl" : "max-w-lg"} bodyClassName={editingClass ? "max-h-[78vh] overflow-y-auto" : undefined} footer={editTab === "members" ? <Button variant="outline" onClick={() => setIsModalOpen(false)}>Đóng</Button> : <Button permission={editingClass ? "classes.update" : "classes.create"} type="submit" form="class-form" disabled={saving}>{saving ? <LoaderCircle className="size-4 animate-spin" /> : null}{editingClass ? "Lưu thay đổi" : "Thêm lớp học"}</Button>}>
      {editingClass ? <div role="tablist" aria-label="Nội dung lớp học" className="mb-4 flex gap-1 rounded-xl bg-slate-100 p-1">
        {([["info", "Thông tin lớp"], ["members", "Chủ nhiệm và học sinh"]] as const).map(([key, label]) => <Button key={key} variant="plain" role="tab" aria-selected={editTab === key} className={`flex-1 rounded-lg px-3 py-2 text-sm font-bold ${editTab === key ? "bg-white text-brand-700 shadow-sm" : "text-slate-500"}`} onClick={() => setEditTab(key)}>{label}</Button>)}
      </div> : null}
      {editTab === "info" ? <form id="class-form" onSubmit={(event) => void handleSubmit(event)} className="grid gap-4"><div className="grid gap-4 sm:grid-cols-2"><CustomSelect label="Năm học" value={form.academicYearId} options={yearOptions} onValueChange={(value) => setForm({ ...form, academicYearId: value })} /><CustomSelect label="Khối" value={form.gradeLevelId} options={[{ value: "", label: "Chưa xác định" }, ...gradeLevelOptions]} onValueChange={(value) => setForm({ ...form, gradeLevelId: value })} /></div><div className="grid gap-4 sm:grid-cols-2"><Input label="Mã lớp" required value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} /><Input label="Tên lớp" required value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></div><label className="flex items-center gap-2 text-sm font-semibold"><Checkbox type="checkbox" checked={form.isActive} onChange={(event) => setForm({ ...form, isActive: event.target.checked })} />Đang hoạt động</label></form> : null}
      {editingClass && editTab === "members" ? <>
        <p className="rounded-xl border border-blue-100 bg-blue-50 p-3 text-xs text-blue-800">Mỗi thao tác phân công, thêm, chuyển hoặc xóa học sinh được lưu ngay, không cần bấm Lưu.</p>
        <ClassStudentAssignmentContent classId={editingClass.id} />
      </> : null}
    </Modal>
    <WorkbookImportModal open={importOpen} title="Import lớp học và học sinh" description="Tạo lớp và xếp học sinh vào lớp cho một năm học từ tệp Excel." permission="classes.create"
      scope={{ field: "academicYearId", label: "Năm học", options: importYears.map((year) => ({ value: year.id, label: year.name })), initial: importYears.find((year) => year.status === "ACTIVE")?.id ?? importYears[0]?.id ?? "" }}
      notes={<><p><b>Trang LOP</b>: CLASS_CODE (bắt buộc), CLASS_NAME, GRADE_LEVEL, HOMEROOM_TEACHER (tên tài khoản giáo viên).</p><p><b>Trang HOC_SINH</b>: CLASS_CODE, STUDENT_ACCOUNT (đều bắt buộc).</p><p className="mt-1">Lớp đã có được giữ nguyên, chỉ bổ sung giáo viên chủ nhiệm nếu lớp chưa có. Dòng lỗi được báo lại, có thể import lại cùng tệp.</p></>}
      templatePath="/classes/import-template" templateName="mau-lop-hoc.xlsx" uploadPath="/classes/import"
      summary={(result) => `Tạo ${result.createdCount ?? 0} lớp, ${result.existingCount ?? 0} lớp đã có, thêm ${result.studentsAddedCount ?? 0} học sinh (bỏ qua ${result.studentsSkippedCount ?? 0}).`}
      onClose={() => setImportOpen(false)} onImported={() => void load()} />
    <GradeLevelManager open={gradeManagerOpen} levels={gradeLevels} onClose={() => setGradeManagerOpen(false)} onChanged={loadGradeLevels} />
    <ConfirmationDialog open={Boolean(deleteClass)} title="Xác nhận xóa mềm" onClose={() => setDeleteClass(null)} onConfirm={() => void handleDelete()} loading={saving} confirmVariant="danger" confirmLabel="Xóa mềm"><p>Lớp học <b>{deleteClass?.name}</b> sẽ được ngừng sử dụng và không bị xóa vật lý khỏi cơ sở dữ liệu.</p></ConfirmationDialog>
  </div>;
}
