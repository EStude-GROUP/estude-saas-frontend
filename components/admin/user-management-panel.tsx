"use client";

import { VietnamAddressFields } from "@/components/ui/vietnam-address-fields";

import { defineToolbarFilter, ResponsiveFilterToolbar } from "@/components/ui/responsive-filter-toolbar";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { useRouter, useSearchParams } from "@/lib/portal-navigation";
import { usePermissions } from "@/context/permissions-context";
import { Download, Eye, LoaderCircle, Pencil, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AuditActor } from "@/components/admin/audit-actor";
import {
  Table,
  TableBody,
  TableCell,
  TableEmptyRow,
  TableHead,
  TableHeader,
  TableLoadingBarRow,
} from "@/components/ui/data-table";
import { ColumnPicker, useColumns, type ColumnOption } from "@/components/ui/column-picker";
import { DataTableFooter } from "@/components/ui/data-table-footer";
import { DateRangePicker, DateInput } from "@/components/ui/date-range-picker";
import { DebouncedSearchInput } from "@/components/ui/debounced-search-input";
import { Checkbox, CustomSelect, Input } from "@/components/ui/form-control";
import { Modal } from "@/components/ui/modal";
import { BulkAccountBar, useAccountSelection, useCanBulkAccounts } from "@/components/admin/bulk-account-actions";
import { ApiError, authenticatedBlobRequest, authenticatedRequest } from "@/lib/auth-api";
import { useActionNotification } from "@/components/ui/action-notification";
import type { User, UserRole, UserStatus } from "@/types/auth";
import type { UsersPage } from "@/types/users";
import { TableScrollArea } from "@/components/ui/table-scroll-area";

type ManagedRole = Extract<UserRole, "TEACHER" | "STUDENT" | "PARENT">;

const roleLabels: Record<ManagedRole, string> = {
  TEACHER: "Giáo viên",
  STUDENT: "Học sinh",
  PARENT: "Phụ huynh",
};

const exportFileNames: Record<ManagedRole, string> = {
  TEACHER: "danh-sach-giao-vien.xlsx",
  STUDENT: "danh-sach-hoc-sinh.xlsx",
  PARENT: "danh-sach-phu-huynh.xlsx",
};

const statusFilterOptions = [
  { value: "", label: "Tất cả trạng thái" },
  { value: "PENDING", label: "Chờ đăng nhập" },
  { value: "ACTIVE", label: "Đang hoạt động" },
  { value: "LOCKED", label: "Đã khóa" },
  { value: "INACTIVE", label: "Ngừng hoạt động" },
];

const statusLabels: Record<UserStatus, string> = {
  PENDING: "Chờ đăng nhập",
  ACTIVE: "Đang hoạt động",
  LOCKED: "Đã khóa",
  INACTIVE: "Ngừng hoạt động",
};

// Name, account, status and actions are always shown.
function optionalColumns(role: ManagedRole): ColumnOption[] {
  const student = role === "STUDENT";
  return [
    { key: "birthday", label: role === "PARENT" ? "Năm sinh" : "Ngày sinh" },
    { key: "gender", label: "Giới tính" },
    ...(role !== "PARENT" ? [{ key: "province", label: "Tỉnh/Thành phố", hidden: student }] : []),
    ...(!student ? [{ key: "email", label: "Email" }] : []),
    { key: "phone", label: "Số điện thoại" },
    ...(student ? [{ key: "course", label: "Niên khóa", hidden: true }] : []),
    ...(role !== "PARENT" ? [{ key: "classes", label: student ? "Lớp" : "Lớp học phân công" }] : []),
    { key: "lastLogin", label: "Lần đăng nhập cuối", hidden: student },
    { key: "actor", label: "Người thực hiện", hidden: student },
  ];
}

const stickyHead = "sticky left-0 z-20 bg-brand-600";
const stickyCell = "sticky left-0 z-[1] bg-white group-hover:bg-slate-50";

function formatDate(value: string | null): string {
  if (!value) return "--";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatDateOnly(value?: string | null): string {
  if (!value) return "--";
  return new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  }).format(new Date(value));
}

function formatBirthYear(value?: string | null): string {
  if (!value) return "--";
  const year = new Date(value).getFullYear();
  return Number.isNaN(year) ? "--" : String(year);
}

function displayValue(value?: string | null): string {
  return value?.trim() || "--";
}

function formatGender(gender?: User["gender"]): string {
  if (gender === "M") return "Nam";
  if (gender === "F") return "Nữ";
  return "--";
}

function getInitial(fullName: string): string {
  return fullName.trim().split(/\s+/).at(-1)?.charAt(0).toUpperCase() ?? "?";
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (!(error instanceof ApiError)) return fallback;
  return error.details.length > 0 ? error.details.join(" · ") : error.message;
}

function getStatusClass(status: UserStatus): string {
  if (status === "ACTIVE") return "bg-emerald-50 text-emerald-700";
  if (status === "LOCKED") return "bg-rose-50 text-rose-700";
  if (status === "PENDING") return "bg-amber-50 text-amber-700";
  return "bg-slate-100 text-slate-600";
}

function getAssignedClassLabel(schoolClass: NonNullable<User["assignedClass"]>): string {
  return schoolClass.name && schoolClass.name !== schoolClass.code
    ? `${schoolClass.code} · ${schoolClass.name}`
    : schoolClass.code || schoolClass.name;
}

function AssignedClassesCell({ user }: { user: User }) {
  if (user.role === "STUDENT") {
    return user.assignedClass ? (
      <span className="inline-flex rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-brand-700">
        {getAssignedClassLabel(user.assignedClass)}
      </span>
    ) : <span className="text-slate-400">--</span>;
  }

  const assignedClasses = user.assignedClasses ?? [];
  if (assignedClasses.length === 0) return <span className="text-slate-400">--</span>;
  return (
    <div className="flex max-h-24 min-w-64 flex-wrap gap-1.5 overflow-y-auto py-1">
      {assignedClasses.map((schoolClass) => (
        <span key={schoolClass.id} className="inline-flex rounded-lg bg-blue-50 px-2.5 py-1.5 text-xs font-bold text-brand-700">
          {getAssignedClassLabel(schoolClass)}
        </span>
      ))}
    </div>
  );
}

export function UserManagementPanel({ role }: { role: ManagedRole }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const requestedEditId = searchParams.get("editUser");
  const { can } = usePermissions();
  const canEdit = can("accounts.update");
  const canExport = can("accounts.export");
  const { notify } = useActionNotification();
  const [users, setUsers] = useState<User[]>([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(20);
  const [totalUsers, setTotalUsers] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [createdFrom, setCreatedFrom] = useState("");
  const [createdTo, setCreatedTo] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isExporting, setIsExporting] = useState(false);
  const [listError, setListError] = useState("");
  const [viewedUser, setViewedUser] = useState<User | null>(null);
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [fullName, setFullName] = useState("");
  const [accountName, setAccountName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [phoneNumber, setPhoneNumber] = useState("");
  const [email, setEmail] = useState("");
  const [gender, setGender] = useState("");
  const [birthday, setBirthday] = useState("");
  const [provinceCity, setProvinceCity] = useState("");
  const [wardCommune, setWardCommune] = useState("");
  const [specificAddress, setSpecificAddress] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [editError, setEditError] = useState("");

  const selection = useAccountSelection(`${role}|${submittedSearch}|${statusFilter}|${createdFrom}|${createdTo}`);
  const canBulk = useCanBulkAccounts();
  const columns = useColumns(`estude.columns.${role.toLowerCase()}`, optionalColumns(role));
  const columnCount = 5 + (canBulk ? 1 : 0) + columns.count;

  const buildQuery = useCallback((paginated = true) => {
    const params = new URLSearchParams();
    if (paginated) {
      params.set("page", String(page));
      params.set("limit", String(limit));
    }
    params.set("role", role);
    if (submittedSearch) params.set("search", submittedSearch);
    if (statusFilter) params.set("status", statusFilter);
    if (createdFrom) params.set("createdFrom", createdFrom);
    if (createdTo) params.set("createdTo", createdTo);
    return params;
  }, [
    createdFrom,
    createdTo,
    limit,
    page,
    role,
    statusFilter,
    submittedSearch,
  ]);

  const loadUsers = useCallback(async () => {
    setIsLoading(true);
    setListError("");
    try {
      const result = await authenticatedRequest<UsersPage>(
        `/users?${buildQuery().toString()}`,
      );
      setUsers(result.items);
      setTotalUsers(result.meta.total);
      setTotalPages(Math.max(result.meta.totalPages, 1));
    } catch (error) {
      setListError(
        getErrorMessage(error, "Không thể tải danh sách người dùng"),
      );
    } finally {
      setIsLoading(false);
    }
  }, [buildQuery]);

  async function handleExport() {
    if (!canExport || isExporting) return;
    setIsExporting(true);
    setListError("");
    try {
      const blob = await authenticatedBlobRequest(`/users/export?${buildQuery(false)}`);
      const url = URL.createObjectURL(blob);
      try {
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = exportFileNames[role];
        document.body.appendChild(anchor);
        anchor.click();
        anchor.remove();
      } finally {
        URL.revokeObjectURL(url);
      }
    } catch (error) {
      setListError(getErrorMessage(error, `Không thể xuất Excel danh sách ${roleLabels[role].toLowerCase()}`));
    } finally {
      setIsExporting(false);
    }
  }

  useEffect(() => {
    void loadUsers();
  }, [loadUsers]);

  useEffect(() => {
    setPage(1);
    setViewedUser(null);
    setSelectedUser(null);
  }, [role]);

  const openEditor = useCallback((user: User) => {
    setViewedUser(null);
    setSelectedUser(user);
    setFullName(user.fullName);
    setAccountName(user.accountName);
    setAvatarUrl(user.avatarUrl ?? "");
    setPhoneNumber(user.phoneNumber ?? "");
    setEmail(user.email ?? "");
    setGender(user.gender ?? "");
    setBirthday(user.birthday?.slice(0, 10) ?? "");
    setProvinceCity(user.provinceCity ?? "");
    setWardCommune(user.wardCommune ?? "");
    setSpecificAddress(user.specificAddress ?? "");
    setEditError("");
  }, []);

  useEffect(() => {
    if (!requestedEditId || !canEdit) return;
    let cancelled = false;
    void authenticatedRequest<User>(`/users/${encodeURIComponent(requestedEditId)}`)
      .then((user) => {
        if (cancelled) return;
        if (user.role !== role) {
          setListError("Tài khoản không thuộc nhóm người dùng này.");
          return;
        }
        openEditor(user);
        const query = new URLSearchParams(searchParams.toString());
        query.delete("editUser");
        const directory = { STUDENT: "students", TEACHER: "teachers", PARENT: "parents" }[role];
        router.replace(`/admin/users/${directory}${query.size ? `?${query}` : ""}`, { scroll: false });
      })
      .catch((error) => {
        if (!cancelled) setListError(getErrorMessage(error, "Không thể tải thông tin người dùng cần chỉnh sửa."));
      });
    return () => { cancelled = true; };
  }, [requestedEditId, canEdit, role, openEditor, router, searchParams]);

  function openViewer(user: User) {
    if (user.role === "STUDENT") {
      router.push(`/admin/users/students/${encodeURIComponent(user.id)}`);
      return;
    }
    setViewedUser(user);
  }

  function closeEditor() {
    if (isSaving) return;
    setSelectedUser(null);
    setEditError("");
  }

  async function handleSave(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedUser) return;

    setEditError("");
    setIsSaving(true);
    try {
      await authenticatedRequest<User>(
        `/users/${encodeURIComponent(selectedUser.id)}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            fullName: fullName.trim(),
            accountName: accountName.trim().toLowerCase(),
            avatarUrl: avatarUrl.trim() || null,
            phoneNumber: phoneNumber.trim() || null,
            email: email.trim().toLowerCase() || null,
            gender: gender || null,
            birthday: birthday || null,
            provinceCity: provinceCity.trim() || null,
            wardCommune: wardCommune.trim() || null,
            specificAddress: specificAddress.trim() || null,
          }),
        },
      );
      setSelectedUser(null);
      notify("Đã cập nhật thông tin người dùng", {
        key: "user-information-updated",
      });
      await loadUsers();
    } catch (error) {
      setEditError(
        getErrorMessage(error, "Không thể cập nhật thông tin người dùng"),
      );
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <div className="flex max-h-[calc(100dvh-88px)] min-h-0 w-full flex-col overflow-hidden">
      <div className="shrink-0 rounded-lg border border-slate-200 bg-white p-2.5 shadow-card">
        <ResponsiveFilterToolbar
 search={<DebouncedSearchInput
            className="!h-[42px] !rounded-lg focus:!ring-0"
            value={search}
            onValueChange={setSearch}
            onSearch={(value) => {
              setPage(1);
              setSubmittedSearch(value);
            }}
            placeholder="Tìm theo họ tên hoặc mã người dùng"
          />}
 filters={[
 defineToolbarFilter({ id: "status", label: "Trạng thái", width: 190, active: Boolean(statusFilter), value: String(statusFilter), defaultValue: "", onChange: (value) => {
              setStatusFilter(value);
              setPage(1);
            }, render: (value, onChange) => (<CustomSelect
            value={value}
            options={statusFilterOptions}
            buttonClassName="!h-[42px] !rounded-lg !ring-0"
            ariaLabel="Lọc theo trạng thái"
            onValueChange={onChange}
          />) }),
 defineToolbarFilter({ id: "dates", label: "Ngày tạo", width: 230, active: Boolean(createdFrom || createdTo), fullWidth: true, value: { from: createdFrom, to: createdTo }, defaultValue: { from: "", to: "" }, onChange: (value) => {
              setCreatedFrom(value.from);
              setCreatedTo(value.to);
              setPage(1);
            }, render: (value, onChange) => (<DateRangePicker
            from={value.from}
            to={value.to}
            buttonClassName="!h-[42px] !rounded-lg"
            onChange={onChange}
          />) })
 ]}
 actions={<div className="flex shrink-0 justify-end gap-2"><ColumnPicker state={columns} /><Button
            permission="accounts.export"
            variant="outline"
            className="!h-[42px] !rounded-lg"
            disabled={isExporting}
            onClick={() => void handleExport()}
          >
            {isExporting ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />}
            {isExporting ? "Đang xuất..." : "Xuất Excel"}
          </Button></div>}
 />
      </div>

      <BulkAccountBar users={selection.users} onClear={selection.clear} onChanged={() => void loadUsers()} />

      <section className="mt-2 flex min-h-0 shrink flex-col overflow-hidden rounded-lg border border-slate-200 bg-white shadow-card">
        {listError ? (
          <p className="m-4 flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
            <XCircle className="size-4" /> {listError}
          </p>
        ) : null}

        <TableScrollArea className="min-h-0 shrink">
          <Table className="min-w-full [&_td]:whitespace-nowrap">
            <TableHeader className="sticky top-0 z-10 !bg-brand-600 !text-white">
              <tr>
                {canBulk && <TableHead className="w-12 text-center"><Checkbox type="checkbox" aria-label="Chọn tất cả tài khoản trên trang này" checked={selection.pageChecked(users)} onChange={() => selection.togglePage(users)} /></TableHead>}
                <TableHead className="w-14 text-center">#</TableHead>
                <TableHead className={`min-w-[240px] ${stickyHead}`}>Họ và tên</TableHead>
                <TableHead className="min-w-[150px]">Mã người dùng</TableHead>
                {columns.shown("birthday") && <TableHead>{role === "PARENT" ? "Năm sinh" : "Ngày sinh"}</TableHead>}
                {columns.shown("gender") && <TableHead>Giới tính</TableHead>}
                {columns.shown("province") && <TableHead className="min-w-[170px]">Tỉnh/Thành phố</TableHead>}
                {columns.shown("email") && <TableHead className="min-w-[220px]">Email</TableHead>}
                {columns.shown("phone") && <TableHead>Số điện thoại</TableHead>}
                {columns.shown("course") && <TableHead>Niên khóa</TableHead>}
                {columns.shown("classes") && <TableHead className={role === "STUDENT" ? undefined : "min-w-[270px]"}>{role === "STUDENT" ? "Lớp" : "Lớp học phân công"}</TableHead>}
                <TableHead>Trạng thái</TableHead>
                {columns.shown("lastLogin") && <TableHead>Lần đăng nhập cuối</TableHead>}
                {columns.shown("actor") && <TableHead className="min-w-[220px]">Người thực hiện</TableHead>}
                <TableHead className="min-w-[110px] text-right">
                  Thao tác
                </TableHead>
              </tr>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableLoadingBarRow
                  colSpan={columnCount}
                />
              ) : null}
              {!isLoading && users.length === 0 ? (
                <TableEmptyRow
                  colSpan={columnCount}
                  message={`Không có ${roleLabels[role].toLowerCase()} phù hợp.`}
                />
              ) : (
                users.map((user, index) => (
                  <tr
                    key={user.id}
                    className="group cursor-pointer transition hover:bg-slate-50 focus-visible:bg-blue-50 focus-visible:outline-none"
                    tabIndex={0}
                    onClick={() => openViewer(user)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === " ") {
                        event.preventDefault();
                        openViewer(user);
                      }
                    }}
                  >
                    {canBulk && <TableCell className="text-center">
                      <span className="inline-flex" onClick={(event) => event.stopPropagation()} onKeyDown={(event) => event.stopPropagation()}>
                        {selection.selectable(user) && <Checkbox type="checkbox" aria-label={`Chọn ${user.fullName}`} checked={selection.has(user.id)} onChange={() => selection.toggle(user)} />}
                      </span>
                    </TableCell>}
                    <TableCell className="text-center text-xs text-slate-400">
                      {(page - 1) * limit + index + 1}
                    </TableCell>
                    <TableCell className={stickyCell}>
                      <div className="flex items-center gap-3">
                        <span className="grid size-9 shrink-0 place-items-center rounded-full bg-blue-50 text-sm font-bold text-brand-700">
                          {getInitial(user.fullName)}
                        </span>
                        <span className="font-bold text-slate-900">
                          {user.fullName}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs font-semibold text-brand-700">
                      {user.accountName}
                    </TableCell>
                    {columns.shown("birthday") && <TableCell className="text-xs">{role === "PARENT" ? formatBirthYear(user.birthday) : formatDateOnly(user.birthday)}</TableCell>}
                    {columns.shown("gender") && <TableCell>{formatGender(user.gender)}</TableCell>}
                    {columns.shown("province") && <TableCell>{displayValue(user.provinceCity)}</TableCell>}
                    {columns.shown("email") && <TableCell>{displayValue(user.email)}</TableCell>}
                    {columns.shown("phone") && <TableCell>{displayValue(user.phoneNumber)}</TableCell>}
                    {columns.shown("course") && <TableCell>{displayValue(user.course)}</TableCell>}
                    {columns.shown("classes") && <TableCell className="!whitespace-normal align-top"><AssignedClassesCell user={user} /></TableCell>}
                    <TableCell>
                      <span
                        className={`inline-flex rounded-full px-2.5 py-1 text-xs font-bold ${getStatusClass(user.status)}`}
                      >
                        {statusLabels[user.status]}
                      </span>
                    </TableCell>
                    {columns.shown("lastLogin") && <TableCell className="text-xs text-slate-600">{formatDate(user.lastLoginAt)}</TableCell>}
                    {columns.shown("actor") && <TableCell><AuditActor user={user} /></TableCell>}
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="size-9 !rounded-lg px-0 text-slate-500 hover:bg-blue-50 hover:text-brand-700"
                          onClick={(event) => {
                            event.stopPropagation();
                            openViewer(user);
                          }}
                          aria-label={`Xem thông tin ${user.fullName}`}
                          title="Xem thông tin"
                        >
                          <Eye className="size-4" />
                        </Button>
                        <Button permission="accounts.update"
                          variant="ghost"
                          size="sm"
                          className="size-9 !rounded-lg px-0 text-brand-700 hover:bg-blue-50"
                          onClick={(event) => {
                            event.stopPropagation();
                            openEditor(user);
                          }}
                          aria-label={`Chỉnh sửa thông tin ${user.fullName}`}
                          title="Chỉnh sửa"
                        >
                          <Pencil className="size-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </tr>
                ))
              )}
            </TableBody>
          </Table>
        </TableScrollArea>

        <DataTableFooter
          className="shrink-0 bg-white"
          rowCount={users.length}
          totalItems={totalUsers}
          itemLabel={
            role === "TEACHER"
              ? "giáo viên"
              : role === "PARENT"
                ? "phụ huynh"
                : "học sinh"
          }
          page={page}
          totalPages={totalPages}
          pageSize={limit}
          onPageChange={setPage}
          onPageSizeChange={(pageSize) => {
            setLimit(pageSize);
            setPage(1);
          }}
        />
      </section>

      <Modal
        open={viewedUser !== null}
        title={`Thông tin ${roleLabels[role].toLowerCase()}`}
        description={`Thông tin chi tiết của ${roleLabels[role].toLowerCase()}.`}
        onClose={() => setViewedUser(null)}
        width="max-w-4xl"
      >
        {viewedUser ? (
          <div className="space-y-5">
            <div className="flex items-center gap-3">
              <span className="grid size-12 shrink-0 place-items-center rounded-full bg-blue-50 text-base font-bold text-brand-700">
                {getInitial(viewedUser.fullName)}
              </span>
              <div className="min-w-0">
                <h3 className="truncate text-lg font-extrabold text-slate-950">
                  {viewedUser.fullName}
                </h3>
                <p className="font-mono text-xs font-semibold text-brand-700">
                  {viewedUser.accountName}
                </p>
              </div>
            </div>

            <div className="grid gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs text-slate-400">Đối tượng</p>
                <p className="mt-1 font-bold text-slate-800">
                  {roleLabels[viewedUser.role as ManagedRole]}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Trạng thái</p>
                <p className="mt-1 font-bold text-slate-800">
                  {statusLabels[viewedUser.status]}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Ngày tạo</p>
                <p className="mt-1 font-bold text-slate-800">
                  {formatDate(viewedUser.createdAt)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Lần đăng nhập cuối</p>
                <p className="mt-1 font-bold text-slate-800">
                  {formatDate(viewedUser.lastLoginAt)}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Cập nhật bởi</p>
                <p className="mt-1 font-bold text-slate-800">
                  {viewedUser.updatedByFullName ??
                    viewedUser.updatedByAccountName ??
                    "--"}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Cập nhật lúc</p>
                <p className="mt-1 font-bold text-slate-800">
                  {formatDate(viewedUser.updatedByAt ?? null)}
                </p>
              </div>
            </div>

            <div>
              <h4 className="mb-3 text-sm font-extrabold text-slate-900">
                Thông tin hồ sơ đã import
              </h4>
              <div className="grid gap-x-5 gap-y-4 rounded-xl border border-slate-100 bg-white p-4 text-sm sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <p className="text-xs text-slate-400">Ngày sinh</p>
                  <p className="mt-1 font-semibold text-slate-800">
                    {formatDateOnly(viewedUser.birthday)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Giới tính</p>
                  <p className="mt-1 font-semibold text-slate-800">
                    {formatGender(viewedUser.gender)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Tỉnh/Thành phố</p>
                  <p className="mt-1 font-semibold text-slate-800">
                    {displayValue(viewedUser.provinceCity)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Phường/Xã/Đặc khu</p>
                  <p className="mt-1 font-semibold text-slate-800">
                    {displayValue(viewedUser.wardCommune)}
                  </p>
                </div>
                <div className="sm:col-span-2 lg:col-span-3">
                  <p className="text-xs text-slate-400">Địa chỉ cụ thể</p>
                  <p className="mt-1 font-semibold text-slate-800">
                    {displayValue(viewedUser.specificAddress)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">CCCD</p>
                  <p className="mt-1 font-mono font-semibold text-slate-800">
                    {displayValue(viewedUser.cccd)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Email</p>
                  <p className="mt-1 break-all font-semibold text-slate-800">
                    {displayValue(viewedUser.email)}
                  </p>
                </div>
                <div>
                  <p className="text-xs text-slate-400">Số điện thoại</p>
                  <p className="mt-1 font-semibold text-slate-800">
                    {displayValue(viewedUser.phoneNumber)}
                  </p>
                </div>
                {viewedUser.role === "STUDENT" ? (
                  <>
                    <div>
                      <p className="text-xs text-slate-400">Niên khóa</p>
                      <p className="mt-1 font-semibold text-slate-800">
                        {displayValue(viewedUser.course)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400">Lớp ghi trong hồ sơ</p>
                      <p className="mt-1 font-semibold text-slate-800">
                        {displayValue(viewedUser.grade)}
                      </p>
                    </div>
                  </>
                ) : null}
                {viewedUser.role === "TEACHER" ? (
                  <>
                    <div>
                      <p className="text-xs text-slate-400">Bằng cấp</p>
                      <p className="mt-1 font-semibold text-slate-800">
                        {displayValue(viewedUser.degree)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400">Ngày cấp</p>
                      <p className="mt-1 font-semibold text-slate-800">
                        {formatDateOnly(viewedUser.issueDate)}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs text-slate-400">Ngày tham gia</p>
                      <p className="mt-1 font-semibold text-slate-800">
                        {formatDateOnly(viewedUser.joinDate)}
                      </p>
                    </div>
                  </>
                ) : null}
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <Button
                variant="outline"
                className="!rounded-lg"
                onClick={() => setViewedUser(null)}
              >
                Đóng
              </Button>
              <Button permission="accounts.update"
                className="!rounded-lg"
                onClick={() => openEditor(viewedUser)}
              >
                <Pencil className="size-4" /> Chỉnh sửa
              </Button>
            </div>
          </div>
        ) : null}
      </Modal>

      <Modal
        open={selectedUser !== null}
        title="Cập nhật thông tin người dùng"
        description={`Chỉnh sửa thông tin cơ bản của ${roleLabels[role].toLowerCase()}.`}
        onClose={closeEditor}
        width="max-w-xl"
      >
        <form
          className="space-y-4"
          onSubmit={(event) => void handleSave(event)}
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              className="!rounded-lg"
              label="Họ và tên"
              required
              minLength={2}
              maxLength={150}
              value={fullName}
              onChange={(event) => setFullName(event.target.value)}
              placeholder="Nhập họ và tên"
            />
            <Input
              className="!rounded-lg"
              label="Mã người dùng"
              required
              minLength={3}
              maxLength={50}
              value={accountName}
              onChange={(event) =>
                setAccountName(event.target.value.toLowerCase())
              }
              placeholder="Nhập mã người dùng"
            />
          </div>

          <Input
            className="!rounded-lg"
            label="Ảnh đại diện"
            type="url"
            value={avatarUrl}
            onChange={(event) => setAvatarUrl(event.target.value)}
            placeholder="https://..."
            hint="Có thể để trống nếu chưa có ảnh đại diện."
          />

          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              className="!rounded-lg"
              label="Số điện thoại"
              type="tel"
              maxLength={20}
              value={phoneNumber}
              onChange={(event) => setPhoneNumber(event.target.value)}
              placeholder="Nhập số điện thoại"
            />
            <Input
              className="!rounded-lg"
              label="Email"
              type="email"
              maxLength={254}
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="Nhập email"
            />
            <CustomSelect
              label="Giới tính"
              value={gender}
              options={[
                { value: "", label: "Chưa cập nhật" },
                { value: "M", label: "Nam" },
                { value: "F", label: "Nữ" },
              ]}
              onValueChange={setGender}
            />
            <DateInput
              className="!rounded-lg"
              label="Ngày sinh"
              type="date"
              value={birthday}
              onChange={(event) => setBirthday(event.target.value)}
            />
            <VietnamAddressFields
              value={{ provinceCity, wardCommune, specificAddress }}
              onChange={(address) => {
                setProvinceCity(address.provinceCity);
                setWardCommune(address.wardCommune);
                setSpecificAddress(address.specificAddress);
              }}
            />
          </div>

          {selectedUser ? (
            <div className="grid gap-3 rounded-xl bg-slate-50 p-4 text-sm sm:grid-cols-2">
              <div>
                <p className="text-xs text-slate-400">Đối tượng</p>
                <p className="mt-1 font-bold text-slate-800">
                  {roleLabels[selectedUser.role as ManagedRole]}
                </p>
              </div>
              <div>
                <p className="text-xs text-slate-400">Trạng thái tài khoản</p>
                <p className="mt-1 font-bold text-slate-800">
                  {statusLabels[selectedUser.status]}
                </p>
              </div>
            </div>
          ) : null}

          {editError ? (
            <p className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">
              {editError}
            </p>
          ) : null}

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              className="!rounded-lg"
              disabled={isSaving}
              onClick={closeEditor}
            >
              Hủy
            </Button>
            <Button permission="accounts.update" type="submit" className="!rounded-lg" disabled={isSaving}>
              {isSaving ? (
                <LoaderCircle className="size-4 animate-spin" />
              ) : null}
              Lưu thông tin
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
