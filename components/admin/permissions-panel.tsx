"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Copy,
  LoaderCircle,
  Plus,
  RefreshCw,
  Save,
  Trash2,
} from "lucide-react";
import { authenticatedRequest } from "@/lib/auth-api";
import { usePermissions } from "@/context/permissions-context";
import { Button } from "@/components/ui/button";
import { Input, Checkbox } from "@/components/ui/form-control";
import { PermissionAccountAssignments } from "@/components/admin/permission-account-assignments";
import { useConfirmation } from "@/components/ui/use-confirmation";
import { Modal } from "@/components/ui/modal";

interface Group {
  id: string;
  name: string;
  category: string;
  permissions: string[];
  defaultFor?: string;
}
interface Snapshot {
  revision: number;
  automaticNotification?: {
    recipientCount: number;
    delivered: boolean;
  };
  policy: {
    groups: Group[];
    assignments: Record<string, string[]>;
    history: { at: string; actorName: string; action: string }[];
  };
}
interface Catalog {
  features: {
    key: string;
    name: string;
    category: string;
    actions: string[];
  }[];
  actions: Record<string, string>;
}
const emptyGroup = (): Group => ({
  id: "",
  name: "",
  category: "Nhóm tùy chỉnh",
  permissions: [],
});

export function PermissionsPanel() {
  const { confirm, confirmDialog } = useConfirmation();
  const { can, refresh } = usePermissions();
  const writable = can("authorization.manage");
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [draft, setDraft] = useState<Group>(emptyGroup);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [groupSearch, setGroupSearch] = useState("");
  const [tab, setTab] = useState<"matrix" | "accounts">("matrix");
  const [assignmentDirty, setAssignmentDirty] = useState(false);
  const [reloadVersion, setReloadVersion] = useState(0);
  const [creationDraft, setCreationDraft] = useState<Group | null>(null);
  const [creationError, setCreationError] = useState("");
  const saving = useRef(false);

  const load = useCallback(async () => {
    setError("");
    try {
      const [data, vocabulary] = await Promise.all([
        authenticatedRequest<Snapshot>("/permissions/policy"),
        authenticatedRequest<Catalog>("/permissions/catalog"),
      ]);
      setSnapshot(data);
      setCatalog(vocabulary);
      setDraft(data.policy.groups[0] ?? emptyGroup());
      setDirty(false);
      setAssignmentDirty(false);
      setReloadVersion((value) => value + 1);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Không thể tải cấu hình",
      );
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function choose(group: Group) {
    if (
      dirty &&
      !(await confirm({
        title: "Bỏ thay đổi chưa lưu",
        message: "Bỏ các thay đổi chưa lưu của nhóm hiện tại?",
        confirmLabel: "Bỏ thay đổi",
        tone: "danger",
      }))
    )
      return;
    setDraft({ ...group, permissions: [...group.permissions] });
    setDirty(false);
    setError("");
    setNotice("");
  }
  async function beginCreation(group = emptyGroup()) {
    if (busy || !writable) return;
    if (dirty && !(await confirm({
      title: "Bỏ thay đổi chưa lưu",
      message: "Bỏ các thay đổi chưa lưu của nhóm hiện tại để tạo nhóm mới?",
      confirmLabel: "Bỏ thay đổi",
      tone: "danger",
    }))) return;
    if (dirty) {
      setDraft(snapshot?.policy.groups.find((item) => item.id === draft.id) ?? emptyGroup());
      setDirty(false);
    }
    setCreationDraft({ ...group, permissions: [...group.permissions] });
    setCreationError("");
    setNotice("");
  }
  async function mutate(
    path: string,
    method: string,
    data: Record<string, unknown>,
  ) {
    if (!snapshot || saving.current) return;
    saving.current = true;
    setBusy(true);
    setError("");
    setCreationError("");
    setNotice("");
    const creatingGroup = path === "/permissions/groups" && !data.id;
    try {
      const result = await authenticatedRequest<Snapshot>(path, {
        method,
        body: JSON.stringify({ ...data, revision: snapshot.revision }),
      });
      setSnapshot(result);
      setDirty(false);
      const saved = result.policy.groups.find(
        (group) =>
          (!creatingGroup && group.id === (data.id ?? draft.id)) ||
          (creatingGroup && group.name === String(data.name).trim()),
      );
      if (saved) setDraft(saved);
      else setDraft(result.policy.groups[0] ?? emptyGroup());
      if (creatingGroup) {
        setGroupSearch("");
        setCreationDraft(null);
      }
      const delivery = result.automaticNotification;
      const savedMessage = creatingGroup
        ? `Đã tạo nhóm quyền “${saved?.name ?? String(data.name).trim()}”.`
        : "Đã lưu thay đổi.";
      setNotice(
        delivery?.delivered === false
          ? `${savedMessage} Thông báo tự động chưa thể gửi. Hệ thống đã ghi nhận sự cố để kiểm tra.`
          : delivery?.recipientCount
            ? `${savedMessage} Đã tự động thông báo đến ${delivery.recipientCount} tài khoản bị ảnh hưởng.`
            : creatingGroup
              ? savedMessage
              : `${savedMessage} Không có tài khoản nào bị thay đổi quyền tính năng nên không phát sinh thông báo.`,
      );
      await refresh();
      return result;
    } catch (cause) {
      (creatingGroup ? setCreationError : setError)(
        cause instanceof Error ? cause.message : "Không thể lưu cấu hình",
      );
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  const groups = snapshot?.policy.groups ?? [];

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="flex flex-wrap gap-2"
          role="tablist"
          aria-label="Quản lý phân quyền"
        >
          {(
            [
              ["matrix", "Nhóm quyền / Ma trận"],
              ...(writable ? [["accounts", "Gán cho tài khoản"]] : []),
            ] as [typeof tab, string][]
          ).map(([value, label]) => (
            <Button variant="plain" type="button"
              key={value}
              role="tab"
              aria-selected={tab === value}
              disabled={busy}
              onClick={async () => {
                if (value === tab) return;
                if ((dirty || assignmentDirty) && !(await confirm({ title: "Bỏ thay đổi chưa lưu", message: "Bỏ các thay đổi chưa lưu trước khi chuyển tab?", confirmLabel: "Bỏ thay đổi", tone: "danger" }))) return;
                if (dirty) setDraft(snapshot?.policy.groups.find((group) => group.id === draft.id) ?? emptyGroup());
                setDirty(false);
                setAssignmentDirty(false);
                setNotice("");
                setTab(value);
              }}
              className={`rounded-lg px-4 py-2 text-sm font-bold ${tab === value ? "bg-brand-600 text-white" : "bg-white text-slate-600"}`}
            >
              {label}
            </Button>
          ))}
        </div>
        <Button
          variant="outline"
          disabled={busy}
          onClick={async () => {
            if (
              (!dirty && !assignmentDirty) ||
              (await confirm({
                title: "Tải lại dữ liệu",
                message: "Tải lại và bỏ thay đổi chưa lưu?",
                confirmLabel: "Tải lại",
                tone: "danger",
              }))
            )
              void load();
          }}
        >
          <RefreshCw className="size-4" />
          Tải lại
        </Button>
      </div>
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700"
        >
          {error}
        </p>
      )}
      {notice && (
        <p
          role="status"
          className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700"
        >
          {notice}
        </p>
      )}
      {!snapshot || !catalog ? (
        <LoaderCircle className="size-6 animate-spin text-brand-600" />
      ) : tab === "matrix" ? (
        <div className="grid items-start gap-4 xl:grid-cols-[280px_minmax(0,1fr)]">
          <aside className="space-y-3 rounded-xl border border-slate-200 bg-white p-4">
            <Input
              containerClassName="search-field"
              aria-label="Tìm nhóm quyền"
              placeholder="Tìm nhóm quyền..."
              value={groupSearch}
              onChange={(event) => setGroupSearch(event.target.value)}
            />
            <div className="max-h-[55vh] space-y-3 overflow-y-auto">
              {[...new Set(groups.map((group) => group.category))].map(
                (name) => (
                  <div key={name}>
                    <h2 className="mb-1 text-xs font-bold uppercase text-slate-400">
                      {name}
                    </h2>
                    {groups
                      .filter(
                        (group) =>
                          group.category === name &&
                          group.name
                            .toLocaleLowerCase("vi")
                            .includes(groupSearch.toLocaleLowerCase("vi")),
                      )
                      .map((group) => (
                        <Button variant="plain" type="submit"
                          key={group.id}
                          disabled={busy}
                          onClick={() => choose(group)}
                          className={`mb-1 w-full rounded-lg p-3 text-left text-sm ${group.id === draft.id ? "bg-blue-50 font-bold text-brand-700" : "text-slate-600 hover:bg-slate-50"}`}
                        >
                          {group.name}
                          <span className="mt-1 block text-xs text-slate-400">
                            {group.permissions.length} quyền
                            {group.defaultFor ? " · Mặc định" : ""}
                          </span>
                        </Button>
                      ))}
                  </div>
                ),
              )}
            </div>
            <Button
              permission="authorization.manage"
              className="w-full"
              disabled={busy}
              onClick={() => void beginCreation()}
            >
              <Plus className="size-4" />
              Tạo nhóm quyền
            </Button>
          </aside>
          {draft.id ? <div className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4">
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Tên nhóm quyền"
                maxLength={100}
                disabled={!writable || busy}
                value={draft.name}
                onChange={(event) => {
                  setDraft({ ...draft, name: event.target.value });
                  setDirty(true);
                }}
              />
              <Input
                label="Nhóm module / phân loại"
                maxLength={100}
                disabled={!writable || busy}
                value={draft.category}
                onChange={(event) => {
                  setDraft({ ...draft, category: event.target.value });
                  setDirty(true);
                }}
              />
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                permission="authorization.manage"
                disabled={
                  busy || draft.name.trim().length < 2 || !draft.category.trim()
                }
                onClick={() =>
                  void mutate("/permissions/groups", "POST", {
                    ...(draft.id ? { id: draft.id } : {}),
                    name: draft.name,
                    category: draft.category,
                    permissions: draft.permissions,
                  })
                }
              >
                <Save className="size-4" />
                {busy ? "Đang lưu..." : "Lưu thay đổi"}
              </Button>
              <Button
                permission="authorization.manage"
                variant="outline"
                disabled={busy || !draft.id}
                onClick={() => {
                  void beginCreation({
                    ...draft,
                    id: "",
                    defaultFor: undefined,
                    name: `${draft.name} (bản sao)`,
                  });
                }}
              >
                <Copy className="size-4" />
                Nhân bản
              </Button>
              {!draft.defaultFor && draft.id && (
                <Button
                  permission="authorization.manage"
                  variant="danger"
                  disabled={busy}
                  onClick={async () => {
                    if (
                      await confirm({
                        title: "Xóa nhóm quyền",
                        message: `Xóa nhóm “${draft.name}”?`,
                        confirmLabel: "Xóa",
                        tone: "danger",
                      })
                    )
                      void mutate(
                        `/permissions/groups/${draft.id}`,
                        "DELETE",
                        {},
                      );
                  }}
                >
                  <Trash2 className="size-4" />
                  Xóa nhóm
                </Button>
              )}
            </div>
            <PermissionMatrix
              catalog={catalog}
              permissions={draft.permissions}
              disabled={!writable || busy}
              onChange={(permissions) => {
                setDraft({ ...draft, permissions });
                setDirty(true);
              }}
            />
          </div> : <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500">Chưa có nhóm quyền. Bấm “Tạo nhóm quyền” để thêm nhóm mới.</p>}
        </div>
      ) : (
        <PermissionAccountAssignments
          key={reloadVersion}
          groups={groups}
          revision={snapshot.revision}
          busy={busy}
          onDirtyChange={setAssignmentDirty}
          onSave={(accountId, groupIds) => mutate(`/permissions/users/${accountId}`, "PATCH", { groupIds })}
        />
      )}
      {creationDraft && catalog && (
        <Modal
          open
          title="Tạo nhóm quyền"
          description="Nhập thông tin nhóm và chọn các quyền được phép sử dụng."
          width="min-w-0 max-w-[calc(100vw-2rem)] sm:max-w-6xl"
          bodyClassName="min-w-0 max-h-[65dvh] overflow-y-auto"
          onClose={() => { if (!saving.current) setCreationDraft(null); }}
          footer={<>
            <Button variant="outline" disabled={busy} onClick={() => setCreationDraft(null)}>Hủy</Button>
            <Button
              permission="authorization.manage"
              type="submit"
              form="permission-group-create"
              disabled={busy || creationDraft.name.trim().length < 2 || !creationDraft.category.trim()}
            >
              <Plus className="size-4" />
              {busy ? "Đang tạo..." : "Tạo nhóm quyền"}
            </Button>
          </>}
        >
          <form id="permission-group-create" className="space-y-4" onSubmit={(event) => {
            event.preventDefault();
            if (!writable || creationDraft.name.trim().length < 2 || !creationDraft.category.trim()) return;
            void mutate("/permissions/groups", "POST", {
              name: creationDraft.name.trim(),
              category: creationDraft.category.trim(),
              permissions: creationDraft.permissions,
            });
          }}>
            {creationError && <p role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">{creationError}</p>}
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Tên nhóm quyền"
                placeholder="Ví dụ: Giáo vụ"
                hint="Tên nhóm cần ít nhất 2 ký tự."
                autoFocus
                required
                minLength={2}
                maxLength={100}
                disabled={busy}
                value={creationDraft.name}
                onChange={(event) => setCreationDraft({ ...creationDraft, name: event.target.value })}
              />
              <Input
                label="Nhóm module / phân loại"
                required
                maxLength={100}
                disabled={busy}
                value={creationDraft.category}
                onChange={(event) => setCreationDraft({ ...creationDraft, category: event.target.value })}
              />
            </div>
            <PermissionMatrix
              catalog={catalog}
              permissions={creationDraft.permissions}
              disabled={busy}
              onChange={(permissions) => setCreationDraft({ ...creationDraft, permissions })}
            />
          </form>
        </Modal>
      )}
      {confirmDialog}
    </section>
  );
}


function PermissionMatrix({ catalog, permissions, disabled, onChange }: {
  catalog: Catalog;
  permissions: string[];
  disabled: boolean;
  onChange: (permissions: string[]) => void;
}) {
  const [category, setCategory] = useState("");
  const [featureSearch, setFeatureSearch] = useState("");
  const features = catalog.features.filter((feature) =>
    (!category || feature.category === category) &&
    feature.name.toLocaleLowerCase("vi").includes(featureSearch.toLocaleLowerCase("vi")),
  );
  const actions = Object.keys(catalog.actions);
  function toggle(feature: Catalog["features"][number], action: string, checked: boolean) {
    const next = new Set(permissions);
    const key = `${feature.key}.${action}`;
    if (checked) {
      next.add(key);
      if (feature.actions.includes("read")) next.add(`${feature.key}.read`);
    } else if (action === "read") {
      feature.actions.forEach((item) => next.delete(`${feature.key}.${item}`));
    } else next.delete(key);
    onChange([...next]);
  }
  return <div className="min-w-0 space-y-4">
    <div className="flex flex-wrap gap-2">
      <Button variant="plain" type="button"
        className={`rounded-lg px-3 py-2 text-sm ${!category ? "bg-brand-600 text-white" : "bg-slate-50"}`}
        onClick={() => setCategory("")}
      >
        Tất cả module
      </Button>
      {[
        ...new Set(catalog.features.map((feature) => feature.category)),
      ].map((name) => (
        <Button variant="plain" type="button"
          key={name}
          onClick={() => setCategory(name)}
          className={`rounded-lg px-3 py-2 text-sm ${category === name ? "bg-brand-600 text-white" : "bg-slate-50"}`}
        >
          {name}
        </Button>
      ))}
    </div>
    <Input
      containerClassName="search-field"
      aria-label="Tìm chức năng"
      placeholder="Tìm chức năng..."
      value={featureSearch}
      onChange={(event) => setFeatureSearch(event.target.value)}
      onKeyDown={(event) => { if (event.key === "Enter") event.preventDefault(); }}
    />
    <div className="max-h-[55vh] overflow-auto rounded-lg border border-slate-200">
      <table className="w-full border-collapse text-sm">
        <thead className="sticky top-0 z-10 bg-blue-50">
          <tr>
            <th className="min-w-64 p-3 text-left">Chức năng</th>
            {actions.map((action) => (
              <th
                key={action}
                className="min-w-24 p-3 text-center text-xs text-brand-700"
              >
                {catalog.actions[action]}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {features.map((feature) => (
            <tr key={feature.key} className="border-t border-slate-100">
              <td className="p-3 font-semibold">{feature.name}</td>
              {actions.map((action) => (
                <td key={action} className="p-3 text-center">
                  {feature.actions.includes(action) ? (
                    <Checkbox
                      type="checkbox"
                      aria-label={`${feature.name}: ${catalog.actions[action]}`}
                      className="size-4 accent-brand-600"
                      checked={permissions.includes(
                        `${feature.key}.${action}`,
                      )}
                      disabled={disabled}
                      onChange={(event) =>
                        toggle(feature, action, event.target.checked)
                      }
                    />
                  ) : (
                    <span className="text-slate-300">—</span>
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </div>;
}
