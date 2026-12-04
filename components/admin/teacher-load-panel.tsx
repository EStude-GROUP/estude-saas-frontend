"use client";

import { useEffect, useState } from "react";
import { Search, XCircle } from "lucide-react";
import { Table, TableBody, TableCell, TableEmptyRow, TableHead, TableHeader, TableLoadingBarRow } from "@/components/ui/data-table";
import { CustomSelect, Input } from "@/components/ui/form-control";
import { TableScrollArea } from "@/components/ui/table-scroll-area";
import { academicDataService } from "@/lib/assessment-api";
import { ApiError, authenticatedRequest } from "@/lib/auth-api";
import { matchesSearchKeyword } from "@/lib/search-keyword";

interface TeacherLoad { teacherId: string; fullName: string; accountName: string; primaryCourses: number; coCourses: number; classes: number; subjects: number; annualPeriods: number; coursesWithoutPeriods: number }

const message = (error: unknown, fallback: string) => error instanceof ApiError ? error.message : fallback;

export function TeacherLoadPanel() {
  const [terms, setTerms] = useState<{ value: string; label: string }[]>([]);
  const [termId, setTermId] = useState("");
  const [rows, setRows] = useState<TeacherLoad[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    void Promise.all([academicDataService.getAcademicYears(true), academicDataService.getTerms()])
      .then(([years, loaded]) => {
        const live = loaded.filter((term) => !term.deletedAt);
        setTerms(live.map((term) => ({ value: term.id, label: `${term.name} · ${years.find((year) => year.id === term.academicYearId)?.name ?? ""}` })));
        const first = live.find((term) => term.status === "ACTIVE") ?? live[0];
        if (first) setTermId(first.id);
        else setLoading(false);
      })
      .catch((cause) => { setError(message(cause, "Không thể tải học kỳ")); setLoading(false); });
  }, []);

  useEffect(() => {
    if (!termId) return;
    let current = true;
    setLoading(true); setError("");
    void authenticatedRequest<TeacherLoad[]>(`/teacher-loads?termId=${encodeURIComponent(termId)}`)
      .then((result) => { if (current) setRows(result); })
      .catch((cause) => { if (current) { setRows([]); setError(message(cause, "Không thể tải báo cáo số tiết")); } })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [termId]);

  const shown = rows.filter((row) => matchesSearchKeyword(`${row.fullName} ${row.accountName}`, search));
  const teaching = rows.filter((row) => row.primaryCourses + row.coCourses > 0).length;

  return <div className="w-full">
    <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-white p-2.5 shadow-card">
      <Input containerClassName="min-w-[220px] flex-1" icon={Search} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Tìm giáo viên theo tên hoặc tài khoản" />
      <div className="w-64"><CustomSelect value={termId} placeholder="Chưa có học kỳ" options={terms} ariaLabel="Chọn học kỳ" buttonClassName="!h-[42px] !rounded-lg !ring-0" onValueChange={setTermId} /></div>
    </div>
    <section className="mt-2 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-card">
      {error && <p role="alert" className="m-4 flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-700"><XCircle className="size-4" />{error}</p>}
      <p className="border-b border-slate-100 px-4 py-3 text-sm text-slate-600"><b>{teaching}</b>/{rows.length} giáo viên được phân công trong học kỳ này. Số tiết lấy theo cấu hình số tiết cả năm của sổ điểm; cột học kỳ là ước tính bằng một nửa.</p>
      <TableScrollArea>
        <Table className="min-w-[900px]">
          <TableHeader className="!bg-brand-600 !text-white"><tr><TableHead>Giáo viên</TableHead><TableHead className="text-center">Môn dạy chính</TableHead><TableHead className="text-center">Môn đồng giảng</TableHead><TableHead className="text-center">Số lớp</TableHead><TableHead className="text-center">Số môn học</TableHead><TableHead className="text-center">Tiết/năm</TableHead><TableHead className="text-center">Tiết/học kỳ (ước tính)</TableHead></tr></TableHeader>
          <TableBody>
            {loading && <TableLoadingBarRow colSpan={7} />}
            {!loading && !shown.length && <TableEmptyRow colSpan={7} message="Không có giáo viên phù hợp" />}
            {!loading && shown.map((row) => <tr key={row.teacherId}>
              <TableCell className="whitespace-nowrap"><p className="font-bold text-slate-900">{row.fullName}</p><p className="font-mono text-xs text-slate-400">{row.accountName}</p></TableCell>
              <TableCell className="text-center">{row.primaryCourses}</TableCell>
              <TableCell className="text-center">{row.coCourses}</TableCell>
              <TableCell className="text-center">{row.classes}</TableCell>
              <TableCell className="text-center">{row.subjects}</TableCell>
              <TableCell className="text-center font-bold">{row.annualPeriods}{row.coursesWithoutPeriods > 0 && <span className="block whitespace-nowrap text-xs font-normal text-amber-600">{row.coursesWithoutPeriods} môn chưa cấu hình</span>}</TableCell>
              <TableCell className="text-center">{Math.round(row.annualPeriods / 2)}</TableCell>
            </tr>)}
          </TableBody>
        </Table>
      </TableScrollArea>
    </section>
  </div>;
}
