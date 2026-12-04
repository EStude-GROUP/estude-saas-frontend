"use client";

import { useState } from "react";
import { ArchiveRestore, LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { ApiError, authenticatedRequest } from "@/lib/auth-api";
import { cn } from "@/lib/cn";

type Kind = "year" | "term" | "class";
interface TrashItem { id: string; kind: Kind; name: string; context: string; deletedAt: string }

const kinds: Record<Kind, { label: string; path: string; permission: string }> = {
  year: { label: "Năm học", path: "academic-years", permission: "academic.delete" },
  term: { label: "Học kỳ", path: "terms", permission: "academic.delete" },
  class: { label: "Lớp học", path: "classes", permission: "classes.delete" },
};

const errorText = (error: unknown, fallback: string) => error instanceof ApiError ? error.message : fallback;

/** Lists soft-deleted years, terms and classes and brings them back one at a time. */
export function AcademicTrashButton({ className, compact, onRestored }: { className?: string; compact?: boolean; onRestored: () => void }) {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<TrashItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [restoring, setRestoring] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");

  async function load() {
    setLoading(true);
    try { setItems(await authenticatedRequest<TrashItem[]>("/academic-trash")); }
    catch (cause) { setError(errorText(cause, "Không thể tải dữ liệu đã xóa")); }
    finally { setLoading(false); }
  }

  function show() { setOpen(true); setError(""); setDone(""); setItems([]); void load(); }

  async function restore(item: TrashItem) {
    setRestoring(item.id); setError(""); setDone("");
    try {
      await authenticatedRequest(`/${kinds[item.kind].path}/${encodeURIComponent(item.id)}/restore`, { method: "POST" });
      setDone(`Đã khôi phục ${kinds[item.kind].label.toLowerCase()} ${item.name}.${item.kind === "class" ? "" : " Trạng thái là Sắp diễn ra."}`);
      onRestored();
      await load();
    } catch (cause) { setError(errorText(cause, "Không thể khôi phục")); }
    finally { setRestoring(""); }
  }

  return <>
    <Button permission="academic.read" variant="outline" size="sm" className={cn(className)} aria-label="Dữ liệu đã xóa" title="Dữ liệu đã xóa" onClick={show}>
      <ArchiveRestore className="size-4" />{compact ? null : "Đã xóa"}
    </Button>
    <Modal open={open} title="Dữ liệu đã xóa" description="Năm học, học kỳ và lớp học đã xóa mềm." width="max-w-2xl" bodyClassName="max-h-[70vh] overflow-y-auto" onClose={() => { if (!restoring) setOpen(false); }}>
      {error && <p role="alert" className="mb-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{error}</p>}
      {done && <p role="status" className="mb-3 rounded-xl bg-emerald-50 p-3 text-sm text-emerald-700">{done}</p>}
      {loading && !items.length ? <p className="py-6 text-center text-sm text-slate-500">Đang tải...</p>
        : !items.length ? <p className="py-6 text-center text-sm text-slate-500">Không có mục nào đã xóa.</p>
          : <ul className="divide-y divide-slate-100">{items.map((item) => <li key={item.id} className="flex items-center justify-between gap-3 py-3">
            <div className="min-w-0">
              <p className="truncate font-bold text-slate-900">{item.name}</p>
              <p className="text-xs text-slate-500">{kinds[item.kind].label}{item.context ? ` · ${item.context}` : ""} · xóa ngày {new Date(item.deletedAt).toLocaleDateString("vi-VN")}</p>
            </div>
            <Button permission={kinds[item.kind].permission} size="sm" variant="secondary" disabled={Boolean(restoring)} aria-label={`Khôi phục ${item.name}`} onClick={() => void restore(item)}>
              {restoring === item.id ? <LoaderCircle className="size-3.5 animate-spin" /> : null}Khôi phục
            </Button>
          </li>)}</ul>}
    </Modal>
  </>;
}
