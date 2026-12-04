"use client";

import { useEffect, useState, type FormEvent } from "react";
import { LoaderCircle, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { Input } from "@/components/ui/form-control";
import { Modal } from "@/components/ui/modal";
import { academicDataService } from "@/lib/assessment-api";
import { ApiError } from "@/lib/auth-api";
import type { GradeLevel } from "@/types/assessment";

type Draft = { name: string; sortOrder: string };
const toDraft = (level: GradeLevel): Draft => ({ name: level.name, sortOrder: String(level.sortOrder) });
const validDraft = (draft: Draft) => draft.name.trim().length > 0 && /^\d+$/.test(draft.sortOrder) && Number(draft.sortOrder) <= 1000;

/** The school's own catalogue of grade levels: add, rename, order and remove. */
export function GradeLevelManager({ open, levels, onClose, onChanged }: {
  open: boolean;
  levels: GradeLevel[];
  onClose: () => void;
  /** Reloads the catalogue after a successful change. */
  onChanged: () => Promise<void>;
}) {
  const [drafts, setDrafts] = useState<Record<string, Draft>>({});
  const [added, setAdded] = useState<Draft>({ name: "", sortOrder: "0" });
  const [removeTarget, setRemoveTarget] = useState<GradeLevel | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    setDrafts(Object.fromEntries(levels.map((level) => [level.id, toDraft(level)])));
  }, [levels]);
  useEffect(() => {
    if (open) { setError(""); setAdded({ name: "", sortOrder: "0" }); }
  }, [open]);

  async function run(action: () => Promise<unknown>, after?: () => void) {
    if (busy) return;
    setBusy(true); setError("");
    try { await action(); after?.(); await onChanged(); }
    catch (cause) { setError(cause instanceof ApiError ? cause.message : "Không thể lưu khối"); }
    finally { setBusy(false); setRemoveTarget(null); }
  }

  const payload = (draft: Draft) => ({ name: draft.name.trim(), sortOrder: Number(draft.sortOrder) });

  function create(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!validDraft(added)) return;
    void run(() => academicDataService.createGradeLevel(payload(added)), () => setAdded({ name: "", sortOrder: "0" }));
  }

  return <>
    <Modal open={open} title="Quản lý khối" description="Danh mục khối của trường. Khối được sắp theo số thứ tự tăng dần." width="max-w-2xl" bodyClassName="max-h-[70vh] overflow-y-auto" onClose={() => { if (!busy) onClose(); }} footer={<Button variant="outline" disabled={busy} onClick={onClose}>Đóng</Button>}>
      {error && <p role="alert" className="mb-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      <div className="space-y-2">
        {!levels.length && <p className="text-sm text-slate-500">Chưa có khối nào.</p>}
        {levels.map((level) => {
          const draft = drafts[level.id] ?? toDraft(level);
          const changed = draft.name.trim() !== level.name || draft.sortOrder !== String(level.sortOrder);
          const edit = (next: Partial<Draft>) => setDrafts((current) => ({ ...current, [level.id]: { ...draft, ...next } }));
          return <div key={level.id} className="grid grid-cols-[minmax(0,1fr)_6rem_auto] items-center gap-2">
            <Input aria-label={`Tên khối ${level.name}`} value={draft.name} maxLength={60} disabled={busy} onChange={(event) => edit({ name: event.target.value })} />
            <Input aria-label={`Thứ tự khối ${level.name}`} type="number" min={0} max={1000} value={draft.sortOrder} disabled={busy} onChange={(event) => edit({ sortOrder: event.target.value })} />
            <div className="flex gap-1">
              <Button permission="classes.update" variant="ghost" size="sm" disabled={busy || !changed || !validDraft(draft)} aria-label={`Lưu khối ${level.name}`} title="Lưu thay đổi" onClick={() => void run(() => academicDataService.updateGradeLevel(level.id, payload(draft)))}><Save className="size-4" /></Button>
              <Button permission="classes.delete" variant="ghost" size="sm" className="text-rose-600 hover:bg-rose-50" disabled={busy} aria-label={`Xóa khối ${level.name}`} title="Xóa khối" onClick={() => { setError(""); setRemoveTarget(level); }}><Trash2 className="size-4" /></Button>
            </div>
          </div>;
        })}
      </div>
      <form onSubmit={create} className="mt-4 grid grid-cols-[minmax(0,1fr)_6rem_auto] items-end gap-2 border-t border-slate-100 pt-4">
        <Input label="Tên khối mới" placeholder="Ví dụ: Khối 9" value={added.name} maxLength={60} disabled={busy} onChange={(event) => setAdded({ ...added, name: event.target.value })} />
        <Input label="Thứ tự" type="number" min={0} max={1000} value={added.sortOrder} disabled={busy} onChange={(event) => setAdded({ ...added, sortOrder: event.target.value })} />
        <Button permission="classes.create" type="submit" disabled={busy || !validDraft(added)}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Plus className="size-4" />}Thêm</Button>
      </form>
    </Modal>
    <ConfirmationDialog layerClassName="z-[110]" open={Boolean(removeTarget)} title="Xóa khối" onClose={() => setRemoveTarget(null)} onConfirm={() => { if (removeTarget) void run(() => academicDataService.deleteGradeLevel(removeTarget.id)); }} loading={busy} confirmVariant="danger" confirmLabel="Xóa khối">
      <p>Xóa <b>{removeTarget?.name}</b> khỏi danh mục? Chỉ xóa được khi không còn lớp nào thuộc khối này.</p>
    </ConfirmationDialog>
  </>;
}
