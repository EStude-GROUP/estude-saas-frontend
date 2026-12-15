"use client";

import { useEffect, useState } from "react";
import { XCircle } from "lucide-react";
import { Table, TableBody, TableCell, TableEmptyRow, TableHead, TableHeader, TableLoadingBarRow } from "@/components/ui/data-table";
import { DataTableFooter } from "@/components/ui/data-table-footer";
import { DateRangePicker } from "@/components/ui/date-range-picker";
import { DebouncedSearchInput } from "@/components/ui/debounced-search-input";
import { CustomSelect } from "@/components/ui/form-control";
import { defineToolbarFilter, ResponsiveFilterToolbar } from "@/components/ui/responsive-filter-toolbar";
import { TableScrollArea } from "@/components/ui/table-scroll-area";
import { ApiError, authenticatedRequest } from "@/lib/auth-api";

interface Activity { id: string; source: string; action: string; actorName: string; target: string; reason: string; createdAt: string }

const sources: Record<string, string> = {
  ACCOUNT: "Tài khoản", ACADEMIC: "Học vụ", COURSE: "Môn học theo lớp", GRADE: "Điểm số",
  ATTENDANCE: "Điểm danh", PARENT_LINK: "Liên kết phụ huynh", PERMISSION: "Phân quyền",
};

const actions: Record<string, string> = {
  ACCOUNT_CREATED: "Tạo tài khoản", ACCOUNT_STATUS_UPDATED: "Đổi trạng thái tài khoản", ACCOUNT_ROLE_UPDATED: "Đổi vai trò",
  ACCOUNT_PROFILE_ADMIN_UPDATED: "Sửa hồ sơ tài khoản", ACCOUNT_PROFILE_UPDATED: "Cập nhật hồ sơ cá nhân", ACCOUNT_PASSWORD_RESET: "Đặt lại mật khẩu", PASSWORD_CHANGED: "Đổi mật khẩu",
  FIRST_LOGIN_COMPLETED: "Hoàn tất đăng nhập lần đầu", AVATAR_UPDATED: "Đổi ảnh đại diện", DEFAULT_PASSWORD_SETTINGS_UPDATED: "Đổi mật khẩu mặc định",
  "year.save": "Lưu năm học", "year.delete": "Xóa năm học", "year.restore": "Khôi phục năm học",
  "term.save": "Lưu học kỳ", "term.delete": "Xóa học kỳ", "term.restore": "Khôi phục học kỳ",
  "class.save": "Lưu lớp học", "class.delete": "Xóa lớp học", "class.restore": "Khôi phục lớp học",
  "class.import": "Nhập lớp học từ Excel", "class.homeroom.import": "Gán chủ nhiệm từ Excel", "class.member.changed": "Đổi giáo viên của lớp",
  "class.enrollment.changed": "Thay đổi học sinh của lớp", "class.enrollment.transferred": "Chuyển lớp", "class.enrollment.promoted": "Lên lớp",
  "class.promotion": "Lên lớp", "year.promotion": "Chuyển năm học", "year.promotion.schedule": "Hẹn giờ chuyển năm học", "year.promotion.cancel": "Hủy hẹn chuyển năm học",
  "subject.save": "Lưu môn học", "subject.imported": "Nhập môn học từ Excel", "grade_level.save": "Lưu khối", "grade_component.save": "Lưu đầu điểm",
  "assignment.started": "Phân công giáo viên", "assignment.ended": "Kết thúc phân công giáo viên",
  "parent.settings.updated": "Cập nhật cấu hình liên kết phụ huynh",
  CREATED: "Tạo môn cho lớp", UPDATED: "Cập nhật môn học theo lớp", CONFIGURED: "Cập nhật cấu hình môn học theo lớp", DRAFT_CANCELLED: "Hủy bản nháp",
  STATUS_DRAFT: "Chuyển môn học về bản nháp", STATUS_OPEN: "Bắt đầu giảng dạy", STATUS_CLOSED: "Kết thúc giảng dạy", STATUS_ARCHIVED: "Lưu trữ môn học theo lớp",
  TEACHER_ASSIGNED: "Phân công giáo viên", PRIMARY_REPLACED: "Đổi giáo viên phụ trách", TEACHER_ENDED: "Kết thúc phân công",
  STUDENT_ENROLLED: "Thêm học sinh vào môn", STUDENT_WITHDRAWN: "Rút học sinh khỏi môn", CLASS_ROSTER_CHANGED: "Đồng bộ danh sách lớp",
  GRADE_DRAFT_SAVED: "Lưu điểm nháp", GRADE_PUBLISHED: "Công bố điểm", SESSION_OPENED: "Mở điểm danh", SESSION_FINALIZED: "Chốt điểm danh", SESSION_REOPENED: "Mở lại điểm danh",
  RESET_PASSWORD_COMPLETED: "Hoàn tất đặt lại mật khẩu",
  GRADEBOOK_CONFIGURED: "Cập nhật cấu hình sổ điểm", GRADEBOOK_COMMENT_CHANGED: "Cập nhật nhận xét học kỳ",
  GRADE_ITEM_CREATED: "Tạo đầu điểm", GRADE_ITEM_SYNC: "Đồng bộ đầu điểm", GRADE_ITEM_CONFIGURED: "Cập nhật cấu hình đầu điểm",
  MANUAL_ITEM_CREATED: "Tạo đầu điểm thủ công", MANUAL_SLOT_CREATED: "Tạo cột điểm thủ công", OFFICIAL_SLOT_CHANGED: "Thay đổi cột điểm học kỳ",
  LEGACY_PURPOSE_REVIEWED: "Rà soát mục đích đánh giá cũ", TEACHER_REVIEW_UPDATED: "Cập nhật nhận xét chấm bài",
  TRANSFER_MARKS_COPIED: "Chuyển điểm khi chuyển lớp", ACADEMIC_RECORDS_PUBLISHED: "Công bố kết quả học kỳ",
  SELF_STUDY_ADOPTED: "Ghi nhận kết quả tự học vào điểm học kỳ", REPORT_POLICY_UPDATED: "Cập nhật cấu hình báo cáo học tập",
  MARK_CREATED: "Ghi nhận điểm danh học sinh", MARK_UPDATED: "Cập nhật điểm danh học sinh",
  ASSIGNMENT_CREATE: "Tạo bài tập", ASSIGNMENT_UPDATE: "Cập nhật bài tập", ASSIGNMENT_DELETE: "Xóa bài tập", ASSIGNMENT_LIFECYCLE: "Đổi trạng thái bài tập",
  SUBMISSION_CREATED: "Nộp bài tập", GRADE_SAVED: "Lưu kết quả chấm bài tập", GRADE_RETURNED: "Trả kết quả bài tập",
  EXCUSED: "Miễn làm bài tập", EXCUSE_REMOVED: "Hủy miễn làm bài tập", LATE_ENROLLMENT_ASSIGNED: "Giao bài tập cho học sinh mới vào lớp", INDIVIDUAL_EXTENSION: "Gia hạn nộp bài cho học sinh",
};

// Parent links reuse generic codes such as CREATED.
const linkActions: Record<string, string> = {
  CREATED: "Tạo liên kết", REQUESTED: "Gửi yêu cầu liên kết", APPROVED: "Duyệt liên kết",
  REACTIVATED: "Mở lại liên kết", REVOKED: "Thu hồi liên kết", REJECTED: "Từ chối liên kết", UPDATED_METADATA: "Sửa thông tin liên kết",
};

/** Unknown codes are shown as stored rather than guessed. */
export function activityLabel(source: string, code: string) {
  if (source === "PARENT_LINK") return linkActions[code] ?? code;
  // The general academic journal stores prefixed versions of domain actions.
  if (source === "ACADEMIC" && code.startsWith("parent.link.")) return linkActions[code.slice("parent.link.".length).toUpperCase()] ?? code;
  if (source === "ACADEMIC" && code.startsWith("course.")) return actions[code.slice("course.".length).toUpperCase()] ?? code;
  return actions[code] ?? code;
}

const formatTime = (value: string) => new Intl.DateTimeFormat("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(value));

export function ActivityLogPanel() {
  const [filter, setFilter] = useState({ source: "", search: "", from: "", to: "" });
  const [searchText, setSearchText] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [data, setData] = useState<{ items: Activity[]; total: number }>({ items: [], total: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let current = true;
    const params = new URLSearchParams({ offset: String((page - 1) * limit), limit: String(limit) });
    Object.entries(filter).forEach(([key, value]) => { if (value) params.set(key, value); });
    setLoading(true); setError("");
    void authenticatedRequest<{ items: Activity[]; total: number }>(`/activity-log?${params}`)
      .then((result) => { if (current) setData(result); })
      .catch((cause) => { if (current) { setData({ items: [], total: 0 }); setError(cause instanceof ApiError ? cause.message : "Không thể tải nhật ký thao tác"); } })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [filter, page, limit]);

  const change = (next: Partial<typeof filter>) => { setFilter((value) => ({ ...value, ...next })); setPage(1); };

  return <div className="w-full">
    <div className="rounded-lg border border-slate-200 bg-white p-2.5 shadow-card">
      <ResponsiveFilterToolbar
        search={<DebouncedSearchInput value={searchText} onValueChange={setSearchText} placeholder="Tìm theo người thực hiện hoặc đối tượng" onSearch={(search) => { if (search !== filter.search) change({ search }); }} />}
        filters={[
          defineToolbarFilter({ id: "source", label: "Nhóm", width: 200, active: Boolean(filter.source), value: filter.source, defaultValue: "", onChange: (source) => change({ source }), render: (value, onChange) => <CustomSelect value={value} options={[{ value: "", label: "Tất cả nhóm" }, ...Object.entries(sources).map(([key, label]) => ({ value: key, label }))]} buttonClassName="!h-[42px] !rounded-lg !ring-0" ariaLabel="Lọc theo nhóm thao tác" onValueChange={onChange} /> }),
          defineToolbarFilter({ id: "date", label: "Thời gian", width: 250, active: Boolean(filter.from || filter.to), value: { from: filter.from, to: filter.to }, defaultValue: { from: "", to: "" }, onChange: (range) => change(range), render: (value, onChange) => <DateRangePicker from={value.from} to={value.to} ariaLabel="Lọc theo thời gian" placeholder="Mọi thời gian" buttonClassName="!h-[42px] !rounded-lg" onChange={onChange} onClear={() => onChange({ from: "", to: "" })} /> }),
        ]}
      />
    </div>
    <section className="mt-2 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-card">
      {error && <p role="alert" className="m-4 flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-700"><XCircle className="size-4" />{error}</p>}
      <TableScrollArea>
        <Table className="min-w-[980px]">
          <TableHeader className="!bg-brand-600 !text-white"><tr><TableHead>Thời gian</TableHead><TableHead>Người thực hiện</TableHead><TableHead>Nhóm</TableHead><TableHead>Thao tác</TableHead><TableHead>Đối tượng</TableHead><TableHead>Lý do</TableHead></tr></TableHeader>
          <TableBody>
            {loading && <TableLoadingBarRow colSpan={6} />}
            {!loading && !data.items.length && <TableEmptyRow colSpan={6} message="Không có thao tác phù hợp" />}
            {!loading && data.items.map((item) => <tr key={`${item.source}-${item.id}`}>
              <TableCell className="whitespace-nowrap text-xs text-slate-500">{formatTime(item.createdAt)}</TableCell>
              <TableCell className="font-bold text-slate-900">{item.actorName || "Hệ thống"}</TableCell>
              <TableCell><span className="whitespace-nowrap rounded-full bg-blue-50 px-2.5 py-1 text-xs font-bold text-brand-700">{sources[item.source] ?? item.source}</span></TableCell>
              <TableCell className="text-sm text-slate-700">{activityLabel(item.source, item.action)}</TableCell>
              <TableCell className="text-sm text-slate-600">{item.target || "--"}</TableCell>
              <TableCell className="text-sm text-slate-500">{item.reason || "--"}</TableCell>
            </tr>)}
          </TableBody>
        </Table>
      </TableScrollArea>
      <DataTableFooter rowCount={data.items.length} totalItems={data.total} itemLabel="thao tác" page={page} totalPages={Math.max(1, Math.ceil(data.total / limit))} pageSize={limit} onPageChange={setPage} onPageSizeChange={(size) => { setLimit(size); setPage(1); }} />
    </section>
  </div>;
}
