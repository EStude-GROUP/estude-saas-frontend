"use client";

import { useEffect, useState, type FormEvent } from "react";
import { GraduationCap, KeyRound, LoaderCircle, Lock, LockOpen, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { CustomSelect, Input } from "@/components/ui/form-control";
import { Modal } from "@/components/ui/modal";
import { usePermissions } from "@/context/permissions-context";
import { academicDataService } from "@/lib/assessment-api";
import { ApiError, authenticatedRequest } from "@/lib/auth-api";
import type { User } from "@/types/auth";

/** The server limit for one bulk account request. */
export const maxBulkAccounts = 100;

interface BulkResult { changedCount: number; errors: { id: string; name: string; message: string }[] }
type Action = "lock" | "unlock" | "password" | "class";

const errorText = (error: unknown, fallback: string) =>
  error instanceof ApiError ? (error.details.length ? error.details.join(" · ") : error.message) : fallback;

/** Selected accounts, kept across pages and cleared when the filter changes. Administrators are never selectable. */
export function useAccountSelection(filterKey: string) {
  const [selected, setSelected] = useState<Map<string, User>>(new Map());
  useEffect(() => { setSelected((current) => current.size ? new Map() : current); }, [filterKey]);
  const selectable = (user: User) => user.role !== "ADMIN";
  return {
    users: Array.from(selected.values()),
    selectable,
    has: (id: string) => selected.has(id),
    toggle: (user: User) => setSelected((current) => {
      const next = new Map(current);
      if (!next.delete(user.id) && next.size < maxBulkAccounts) next.set(user.id, user);
      return next;
    }),
    togglePage: (page: User[]) => setSelected((current) => {
      const rows = page.filter(selectable);
      const next = new Map(current);
      if (rows.every((user) => next.has(user.id))) rows.forEach((user) => next.delete(user.id));
      else rows.forEach((user) => { if (next.size < maxBulkAccounts) next.set(user.id, user); });
      return next;
    }),
    pageChecked: (page: User[]) => {
      const rows = page.filter(selectable);
      return rows.length > 0 && rows.every((user) => selected.has(user.id));
    },
    clear: () => setSelected(new Map()),
  };
}

export function useCanBulkAccounts() {
  const { can } = usePermissions();
  return can("accounts.status") || can("accounts.reset_password") || can("classes.assign");
}

export function BulkAccountBar({ users, onClear, onChanged }: { users: User[]; onClear: () => void; onChanged: () => void }) {
  const [action, setAction] = useState<Action | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [report, setReport] = useState<{ message: string; errors: BulkResult["errors"] } | null>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [classes, setClasses] = useState<{ value: string; label: string }[]>([]);
  const [classId, setClassId] = useState("");
  const studentsOnly = users.length > 0 && users.every((user) => user.role === "STUDENT");

  function close() {
    if (busy) return;
    setAction(null); setError(""); setPassword(""); setConfirmPassword(""); setClassId("");
  }

  function open(next: Action) {
    setReport(null); setError(""); setAction(next);
    if (next !== "class") return;
    void Promise.all([academicDataService.getClasses(), academicDataService.getAcademicYears()])
      .then(([loaded, years]) => setClasses(loaded.filter((item) => item.isActive).map((item) => ({
        value: item.id,
        label: `${item.name} · ${years.find((year) => year.id === item.academicYearId)?.name ?? ""}`,
      }))))
      .catch((cause) => setError(errorText(cause, "Không thể tải danh sách lớp")));
  }

  async function run(task: () => Promise<{ message: string; errors: BulkResult["errors"] }>) {
    setBusy(true); setError("");
    try {
      const done = await task();
      setReport(done);
      setAction(null); setPassword(""); setConfirmPassword(""); setClassId("");
      onClear();
      onChanged();
    } catch (cause) { setError(errorText(cause, "Không thể thực hiện thao tác hàng loạt")); }
    finally { setBusy(false); }
  }

  const bulk = (body: Record<string, string>, label: string) => run(async () => {
    const result = await authenticatedRequest<BulkResult>("/users/bulk", {
      method: "POST",
      body: JSON.stringify({ ids: users.map((user) => user.id), ...body }),
    });
    return { message: `Đã ${label} ${result.changedCount}/${users.length} tài khoản`, errors: result.errors };
  });

  function submitPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (password !== confirmPassword) { setError("Mật khẩu nhập lại không khớp"); return; }
    void bulk({ action: "password", newPassword: password, confirmNewPassword: confirmPassword }, "đặt lại mật khẩu cho");
  }

  const assign = () => run(async () => {
    const result = await academicDataService.assignClassStudents(classId, users.map((user) => user.id));
    const already = result.alreadyInClassCount ? `, ${result.alreadyInClassCount} học sinh đã ở trong lớp` : "";
    return { message: `Đã thêm ${result.addedCount} học sinh vào lớp${already}`, errors: [] };
  });

  const alert = error ? <p role="alert" className="rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p> : null;
  const spinner = busy ? <LoaderCircle className="size-4 animate-spin" /> : null;

  return <>
    {users.length > 0 && <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg border border-blue-200 bg-blue-50 px-3 py-2">
      <span className="mr-auto text-sm font-bold text-brand-700">Đã chọn {users.length} tài khoản{users.length >= maxBulkAccounts ? " (tối đa)" : ""}</span>
      <Button permission="accounts.status" size="sm" variant="outline" onClick={() => open("lock")}><Lock className="size-3.5" />Khóa</Button>
      <Button permission="accounts.status" size="sm" variant="outline" onClick={() => open("unlock")}><LockOpen className="size-3.5" />Mở khóa</Button>
      <Button permission="accounts.reset_password" size="sm" variant="outline" onClick={() => open("password")}><KeyRound className="size-3.5" />Đặt lại mật khẩu</Button>
      {studentsOnly && <Button permission="classes.assign" size="sm" variant="outline" onClick={() => open("class")}><GraduationCap className="size-3.5" />Gán lớp</Button>}
      <Button size="sm" variant="ghost" onClick={onClear}><X className="size-3.5" />Bỏ chọn</Button>
    </div>}
    {report && <div role="status" className="mt-2 rounded-lg border border-slate-200 bg-white p-3 text-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="font-bold text-slate-800">{report.message}</p>
        <Button size="sm" variant="ghost" aria-label="Đóng kết quả" onClick={() => setReport(null)}><X className="size-3.5" /></Button>
      </div>
      {report.errors.length > 0 && <ul className="mt-2 max-h-40 space-y-1 overflow-y-auto border-t border-slate-100 pt-2 text-xs text-rose-600">
        {report.errors.map((item) => <li key={item.id}>{item.name ? `${item.name}: ` : ""}{item.message}</li>)}
      </ul>}
    </div>}

    <ConfirmationDialog open={action === "lock" || action === "unlock"} title={action === "lock" ? "Khóa tài khoản đã chọn" : "Mở khóa tài khoản đã chọn"} onClose={close} loading={busy} confirmVariant={action === "lock" ? "danger" : "primary"} confirmLabel={action === "lock" ? "Khóa" : "Mở khóa"}
      onConfirm={() => void bulk({ action: "status", status: action === "lock" ? "LOCKED" : "ACTIVE" }, action === "lock" ? "khóa" : "mở khóa")}>
      <p>{action === "lock" ? `${users.length} tài khoản sẽ không đăng nhập được cho đến khi được mở lại.` : `${users.length} tài khoản sẽ được đăng nhập trở lại.`}</p>
      {alert}
    </ConfirmationDialog>

    <Modal open={action === "password"} title="Đặt lại mật khẩu hàng loạt" description={`Áp dụng cùng một mật khẩu cho ${users.length} tài khoản.`} width="max-w-md" onClose={close}
      footer={<Button permission="accounts.reset_password" type="submit" form="bulk-password-form" disabled={busy || !password || !confirmPassword}>{spinner}Đặt lại mật khẩu</Button>}>
      <form id="bulk-password-form" className="grid gap-3" onSubmit={submitPassword}>
        <Input label="Mật khẩu mới" type="password" autoComplete="new-password" required value={password} onChange={(event) => setPassword(event.target.value)} />
        <Input label="Nhập lại mật khẩu mới" type="password" autoComplete="new-password" required value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} />
        {alert}
      </form>
    </Modal>

    <Modal open={action === "class"} title="Gán lớp cho học sinh đã chọn" description={`${users.length} học sinh sẽ được thêm cùng lúc. Nếu có em đang thuộc lớp khác trong năm học đó thì không em nào được thêm.`} width="max-w-md" onClose={close}
      footer={<Button permission="classes.assign" disabled={busy || !classId} onClick={() => void assign()}>{spinner}Gán vào lớp</Button>}>
      <div className="grid gap-3">
        <CustomSelect label="Lớp" value={classId} placeholder="Chọn lớp" options={classes} onValueChange={setClassId} />
        {alert}
      </div>
    </Modal>
  </>;
}
