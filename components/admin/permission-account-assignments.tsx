"use client";

import { useEffect, useRef, useState } from "react";
import { Check, ChevronRight, LoaderCircle, RotateCcw, Save, Search, ShieldCheck, UserRound, UsersRound } from "lucide-react";
import { authenticatedRequest } from "@/lib/auth-api";
import { normalizeSearchKeyword } from "@/lib/search-keyword";
import { Button } from "@/components/ui/button";
import { Checkbox, CustomSelect, Input } from "@/components/ui/form-control";
import { DebouncedSearchInput } from "@/components/ui/debounced-search-input";
import { Pagination } from "@/components/ui/pagination";
import { useConfirmation } from "@/components/ui/use-confirmation";

interface Group {
  id: string;
  name: string;
  permissions: string[];
  defaultFor?: string;
}
interface Account {
  id: string;
  fullName: string;
  accountName: string;
  role: string;
  groupIds: string[];
  custom: boolean;
}
interface AccountsPage {
  items: Account[];
  meta: { page: number; limit: number; total: number; totalPages: number };
}
interface SavedPolicy {
  policy: { groups: Group[]; assignments: Record<string, string[]> };
}
const roleLabels: Record<string, string> = {
  ADMIN: "Quản trị viên", TEACHER: "Giáo viên", STUDENT: "Học sinh", PARENT: "Phụ huynh",
};
const roleOptions = Object.entries(roleLabels).map(([value, label]) => ({ value, label }));
const sameGroups = (a: string[], b: string[]) => a.length === b.length && a.every((id) => b.includes(id));

export function PermissionAccountAssignments({ groups, revision, busy, onSave, onDirtyChange }: {
  groups: Group[];
  revision: number;
  busy: boolean;
  onSave: (accountId: string, groupIds: string[] | null) => Promise<SavedPolicy | undefined>;
  onDirtyChange: (dirty: boolean) => void;
}) {
  const { confirm, confirmDialog } = useConfirmation();
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useState({ search: "", role: "", assignment: "", groupId: "", page: 1 });
  const [data, setData] = useState<AccountsPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(0);
  const [selected, setSelected] = useState<Account | null>(null);
  const [groupIds, setGroupIds] = useState<string[]>([]);
  const [groupSearch, setGroupSearch] = useState("");
  const detailRef = useRef<HTMLElement>(null);
  const dirty = Boolean(selected && !sameGroups(selected.groupIds, groupIds));
  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);
  useEffect(() => {
    let active = true;
    setLoading(true);
    setError("");
    const query = new URLSearchParams({ ...filters, page: String(filters.page), limit: "20" });
    authenticatedRequest<AccountsPage>(`/permissions/users?${query}`)
      .then((result) => {
        if (!active) return;
        // A saved assignment may no longer match the current filters.
        if (filters.page > 1 && filters.page > Math.max(1, result.meta.totalPages)) {
          setFilters((current) => ({ ...current, page: Math.max(1, result.meta.totalPages) }));
        } else setData(result);
      })
      .catch((cause: unknown) => { if (active) setError(cause instanceof Error ? cause.message : "Không thể tải tài khoản"); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [filters, revision, retry]);

  function filter(key: "search" | "role" | "assignment" | "groupId", value: string) {
    setFilters((current) => current[key] === value ? current : { ...current, [key]: value, page: 1 });
  }
  function clearFilters() {
    setSearch("");
    setFilters({ search: "", role: "", assignment: "", groupId: "", page: 1 });
  }
  async function choose(account: Account) {
    if (selected?.id === account.id) return;
    if (dirty && !(await confirm({ title: "Bỏ thay đổi chưa lưu", message: "Bỏ các thay đổi nhóm quyền của tài khoản đang chọn?", confirmLabel: "Bỏ thay đổi", tone: "danger" }))) return;
    setSelected(account);
    setGroupIds([...account.groupIds]);
    setGroupSearch("");
    if (window.matchMedia("(max-width: 1023px)").matches) detailRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }
  async function save(ids: string[] | null) {
    if (!selected) return;
    const result = await onSave(selected.id, ids);
    if (!result) return;
    const custom = Object.hasOwn(result.policy.assignments, selected.id);
    const savedIds = custom ? result.policy.assignments[selected.id] : result.policy.groups.filter((group) => group.defaultFor === selected.role).map((group) => group.id);
    setSelected({ ...selected, custom, groupIds: savedIds });
    setGroupIds([...savedIds]);
  }
  const selectedGroups = groups.filter((group) => groupIds.includes(group.id));
  const permissionCount = new Set(selectedGroups.flatMap((group) => group.permissions)).size;
  const visibleGroups = groups.filter((group) => normalizeSearchKeyword(group.name).includes(normalizeSearchKeyword(groupSearch)));
  const hasFilters = Boolean(search || filters.search || filters.role || filters.assignment || filters.groupId);

  return <div className="space-y-4">
    <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2"><UsersRound className="size-5 text-brand-600" /><h2 className="font-bold text-slate-900">Tìm tài khoản để gán quyền</h2></div>
        {hasFilters && <Button variant="ghost" size="sm" onClick={clearFilters}><RotateCcw className="size-3.5" />Xóa bộ lọc</Button>}
      </div>
      <div className="grid items-end gap-3 md:grid-cols-2 xl:grid-cols-[minmax(240px,1.5fr)_repeat(3,minmax(150px,1fr))]">
        <div className="space-y-1.5"><label htmlFor="permission-account-search" className="text-sm font-semibold text-slate-700">Tìm kiếm</label>
          <DebouncedSearchInput containerClassName="!w-full !max-w-none" id="permission-account-search" value={search} onValueChange={setSearch} onSearch={(value) => filter("search", value)} maxLength={100} placeholder="Họ tên, tài khoản, email, số điện thoại" />
        </div>
        <CustomSelect label="Vai trò" ariaLabel="Lọc theo vai trò" value={filters.role} options={[{ value: "", label: "Tất cả vai trò" }, ...roleOptions]} onValueChange={(value) => filter("role", value)} />
        <CustomSelect label="Cách gán quyền" ariaLabel="Lọc theo cách gán quyền" value={filters.assignment} options={[{ value: "", label: "Tất cả cách gán" }, { value: "default", label: "Nhóm mặc định" }, { value: "custom", label: "Gán riêng" }]} onValueChange={(value) => filter("assignment", value)} />
        <CustomSelect label="Nhóm quyền" ariaLabel="Lọc theo nhóm quyền" value={filters.groupId} searchable options={[{ value: "", label: "Tất cả nhóm quyền" }, ...groups.map((group) => ({ value: group.id, label: group.name }))]} onValueChange={(value) => filter("groupId", value)} />
      </div>
    </div>
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(340px,1fr)]">
      <section className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white" aria-label="Danh sách tài khoản">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3"><h3 className="text-sm font-bold">Tài khoản <span className="ml-1 rounded-md bg-slate-100 px-2 py-0.5 text-xs text-slate-600">{loading ? "…" : (data?.meta.total ?? 0).toLocaleString("vi-VN")}</span></h3><span className="text-xs text-slate-500">Chọn để chỉnh nhóm quyền</span></div>
        <div className="max-h-[420px] overflow-y-auto lg:max-h-[60vh]" aria-busy={loading}>
          {loading ? <div role="status" className="flex items-center justify-center gap-2 p-12 text-sm text-slate-500"><LoaderCircle className="size-4 animate-spin" />Đang tải tài khoản…</div>
            : error ? <div className="space-y-3 p-8 text-center"><p role="alert" className="text-sm text-rose-700">{error}</p><Button variant="outline" size="sm" onClick={() => setRetry((value) => value + 1)}>Thử lại</Button></div>
              : !data?.items.length ? <div className="space-y-2 px-4 py-12 text-center"><Search className="mx-auto size-7 text-slate-300" /><p className="text-sm font-semibold">Không tìm thấy tài khoản</p><p className="text-xs text-slate-500">Thử tên không dấu hoặc thay đổi bộ lọc.</p>{hasFilters && <Button variant="secondary" size="sm" onClick={clearFilters}>Xóa bộ lọc</Button>}</div>
                : data.items.map((account) => {
                  const active = selected?.id === account.id;
                  const names = groups.filter((group) => account.groupIds.includes(group.id)).map((group) => group.name);
                  return <Button key={account.id} variant="plain" disabled={busy} aria-pressed={active} onClick={() => void choose(account)} className={`flex w-full items-center gap-3 border-b border-slate-100 px-4 py-3 text-left transition-colors last:border-b-0 ${active ? "bg-brand-50 shadow-[inset_3px_0_0_rgb(var(--brand-600))]" : "hover:bg-slate-50"}`}>
                    <span className={`grid size-9 shrink-0 place-items-center rounded-full ${active ? "bg-brand-100 text-brand-700" : "bg-slate-100 text-slate-500"}`}>{active ? <Check className="size-4" /> : <UserRound className="size-4" />}</span>
                    <span className="min-w-0 flex-1 space-y-1">
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1"><span className="break-words text-sm font-bold text-slate-900">{account.fullName}</span><span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">{roleLabels[account.role] ?? "Tài khoản"}</span></span>
                      <span className="block break-all text-xs text-slate-500">{account.accountName} <span className="px-1 text-slate-300">·</span> {account.custom ? "Gán riêng" : "Nhóm mặc định"}</span>
                      <span className="block truncate text-xs text-slate-600" title={names.join(", ")}>{names.length ? names.join(", ") : "Chưa có nhóm quyền"}</span>
                    </span><ChevronRight className={`size-4 shrink-0 ${active ? "text-brand-600" : "text-slate-300"}`} />
                  </Button>;
                })}
        </div>
        {!loading && !error && data && data.meta.total > 0 && <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3"><span className="text-xs text-slate-500">{(data.meta.page - 1) * data.meta.limit + 1}–{Math.min(data.meta.page * data.meta.limit, data.meta.total)} / {data.meta.total.toLocaleString("vi-VN")} tài khoản</span><Pagination page={data.meta.page} totalPages={data.meta.totalPages} onChange={(page) => setFilters((current) => ({ ...current, page }))} /></div>}
      </section>
      <section ref={detailRef} aria-label="Chỉnh nhóm quyền tài khoản" className="min-w-0 scroll-mt-4 overflow-hidden rounded-xl border border-slate-200 bg-white lg:sticky lg:top-4">
        {!selected ? <div className="flex min-h-80 flex-col items-center justify-center gap-3 p-8 text-center"><span className="rounded-2xl bg-brand-50 p-4 text-brand-600"><ShieldCheck className="size-8" /></span><h3 className="font-bold text-slate-900">Chọn tài khoản để bắt đầu</h3><p className="max-w-xs text-sm leading-6 text-slate-500">Tìm tài khoản trong danh sách, sau đó chọn các nhóm quyền được phép sử dụng.</p></div> : <>
          <div className="space-y-3 border-b border-slate-100 p-4 sm:p-5">
            <div className="flex items-start justify-between gap-3"><div className="min-w-0"><h3 className="break-words text-lg font-bold text-slate-900">{selected.fullName}</h3><p className="mt-1 break-all text-sm text-slate-500">{selected.accountName} · {roleLabels[selected.role] ?? "Tài khoản"}</p></div><ShieldCheck className="mt-1 size-5 shrink-0 text-brand-600" /></div>
            <div className="flex flex-wrap items-center gap-2 text-xs"><span className={`rounded-md px-2 py-1 font-semibold ${selected.custom ? "bg-blue-50 text-brand-700" : "bg-slate-100 text-slate-600"}`}>{selected.custom ? "Đang dùng nhóm gán riêng" : "Đang dùng nhóm mặc định"}</span>{dirty && <span className="text-amber-700">Có thay đổi chưa lưu</span>}</div>
          </div>
          <div className="space-y-4 p-4 sm:p-5">
            <div className="flex items-center justify-between gap-2"><h4 className="text-sm font-bold">Chọn nhóm quyền</h4><span className="text-xs text-slate-500">Đã chọn {groupIds.length}/{groups.length}</span></div>
            <Input icon={Search} aria-label="Tìm nhóm quyền để gán" placeholder="Tìm nhóm quyền…" value={groupSearch} onChange={(event) => setGroupSearch(event.target.value)} />
            <div className="max-h-80 space-y-2 overflow-y-auto">
              {visibleGroups.map((group) => <label key={group.id} className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors ${groupIds.includes(group.id) ? "border-brand-200 bg-brand-50" : "border-slate-200 hover:bg-slate-50"}`}>
                <Checkbox disabled={busy} className="mt-0.5" checked={groupIds.includes(group.id)} onChange={(event) => setGroupIds(event.target.checked ? [...groupIds, group.id] : groupIds.filter((id) => id !== group.id))} />
                <span className="min-w-0"><span className="block break-words text-sm font-semibold text-slate-800">{group.name}</span><span className="mt-1 block text-xs text-slate-500">{group.permissions.length} quyền{group.defaultFor ? ` · Mặc định cho ${roleLabels[group.defaultFor]?.toLowerCase() ?? "tài khoản"}` : " · Nhóm tùy chỉnh"}</span></span>
              </label>)}
              {!visibleGroups.length && <p className="py-5 text-center text-sm text-slate-500">Không có nhóm quyền phù hợp.</p>}
            </div>
            <div className={`rounded-lg p-3 text-xs leading-5 ${!groupIds.length ? "bg-amber-50 text-amber-800" : "bg-slate-50 text-slate-600"}`}>
              {groupIds.length ? <><strong>{groupIds.length} nhóm · {permissionCount} quyền</strong><br />Khi lưu, các nhóm đã chọn thay thế nhóm mặc định của tài khoản.</> : "Chưa chọn nhóm nào. Lưu cấu hình này sẽ thu hồi toàn bộ quyền chức năng của tài khoản."}
            </div>
          </div>
          <div className="flex flex-wrap gap-2 border-t border-slate-100 bg-slate-50/60 p-4 sm:px-5">
            <Button disabled={busy || !dirty} onClick={() => void save(groupIds)}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}Lưu nhóm quyền</Button>
            <Button variant="outline" disabled={busy || (!selected.custom && !dirty)} onClick={() => void save(null)}><RotateCcw className="size-4" />Dùng nhóm mặc định</Button>
          </div>
        </>}
      </section>
    </div>
    {confirmDialog}
  </div>;
}
