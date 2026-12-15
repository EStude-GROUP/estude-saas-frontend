"use client";

import { useState } from "react";
import { Search } from "lucide-react";
import Link from "@/components/ui/portal-link";
import { Checkbox, Input } from "@/components/ui/form-control";
import { Table, TableBody, TableCell, TableEmptyRow, TableHead, TableHeader } from "@/components/ui/data-table";
import { TableScrollArea } from "@/components/ui/table-scroll-area";
import { matchesSearchKeyword, normalizeSearchKeyword } from "@/lib/search-keyword";

interface CourseStudent {
  id: string;
  name: string;
  account?: string;
}

export function CourseStudentTable({ students, selection }: {
  students: CourseStudent[];
  selection?: {
    ids: string[];
    disabled: boolean;
    onChange: (id: string, checked: boolean) => void;
  };
}) {
  const [search, setSearch] = useState("");
  const visibleStudents = students.filter((student) => matchesSearchKeyword(normalizeSearchKeyword(student.name, student.account), search));

  return <div className="overflow-hidden rounded-lg border border-slate-200 bg-white">
    <div className="flex flex-col gap-2 border-b border-slate-100 p-3 sm:flex-row sm:items-center sm:justify-between">
      <Input
        type="search"
        icon={Search}
        aria-label="Tìm học sinh theo tên hoặc tên tài khoản"
        placeholder="Tìm tên học sinh hoặc tên tài khoản"
        value={search}
        onChange={(event) => setSearch(event.target.value)}
        onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}
        containerClassName="w-full sm:max-w-sm"
      />
      {search.trim() && <p role="status" className="shrink-0 text-xs text-slate-500">{visibleStudents.length} / {students.length} học sinh</p>}
    </div>
    <TableScrollArea className="!max-h-[min(18rem,40dvh)]" aria-label="Danh sách học sinh của môn học">
      <Table className="table-fixed">
        <TableHeader className="!bg-brand-600 !text-white">
          <tr>
            {selection && <TableHead scope="col" className="w-10 !px-2 text-center"><span className="sr-only">Chọn</span></TableHead>}
            <TableHead scope="col" className="w-14 !px-2 text-center">STT</TableHead>
            <TableHead scope="col" className="!whitespace-normal !px-3">Họ và tên</TableHead>
            <TableHead scope="col" className="w-[34%] !whitespace-normal !px-3 sm:w-48">Tên tài khoản</TableHead>
          </tr>
        </TableHeader>
        <TableBody>
          {!visibleStudents.length && <TableEmptyRow colSpan={selection ? 4 : 3} message={students.length ? "Không tìm thấy học sinh phù hợp." : "Chưa có học sinh."} />}
          {visibleStudents.map((student, index) => <tr key={student.id} className="group relative cursor-pointer transition hover:bg-blue-50/60">
            {selection && <TableCell className="relative z-10 !px-2 text-center"><Checkbox
              aria-label={`Chọn học sinh ${student.name}`}
              checked={selection.ids.includes(student.id)}
              disabled={selection.disabled}
              onChange={(event) => selection.onChange(student.id, event.target.checked)}
            /></TableCell>}
            <TableCell className="!px-2 text-center text-slate-400">{index + 1}</TableCell>
            <TableCell className="break-words !px-3 font-semibold text-slate-900"><Link
              href={`/admin/users/students/${encodeURIComponent(student.id)}`}
              prefetch={false}
              aria-label={`Xem chi tiết học sinh ${student.name}`}
              className="block group-hover:text-brand-700 before:absolute before:inset-0 focus-visible:outline-none focus-visible:before:ring-2 focus-visible:before:ring-inset focus-visible:before:ring-brand-400"
            >{student.name}</Link></TableCell>
            <TableCell className="break-words !px-3 text-slate-500">{student.account || "—"}</TableCell>
          </tr>)}
        </TableBody>
      </Table>
    </TableScrollArea>
  </div>;
}
