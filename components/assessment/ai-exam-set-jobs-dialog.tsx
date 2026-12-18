"use client";

import { useState } from "react";
import { Clock3, Plus, RefreshCw } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form-control";
import type { AiExamSet } from "@/types/ai-exam-set";

const labels = { QUEUED: "Đang chờ", PROCESSING: "Đang tạo", FAILED: "Cần thử lại", READY: "Chờ duyệt", APPROVED: "Đã lưu" };
export function AiExamSetJobsDialog({ open, jobs, selectedId, busy, error, onClose, onOpen, onCreate }: {
  open: boolean; jobs: AiExamSet[]; selectedId?: string; busy: boolean; error?: string;
  onClose: () => void; onOpen: (id: string, retry?: boolean) => Promise<boolean>; onCreate: () => void;
}) {
  const [filter, setFilter] = useState("ALL");
  const [search, setSearch] = useState("");
  const rows = jobs.filter((job) => (filter === "ALL" || filter === "ACTIVE" && ["QUEUED", "PROCESSING"].includes(job.status) || job.status === filter) && job.input.title.toLocaleLowerCase("vi").includes(search.trim().toLocaleLowerCase("vi")));
  return <Modal open={open} title="Tiến trình tạo bộ đề AI" description="Bộ đề tiếp tục được xử lý khi bạn rời trang. Mở lại để xem, duyệt hoặc sử dụng kết quả."
    onClose={onClose} width="max-w-4xl" mobileSheet
    footer={<><span className="mr-auto text-xs text-slate-500">Tối đa 3 bộ đề đang xử lý · 50 bộ gần nhất</span><Button size="sm" disabled={busy} onClick={() => { onCreate(); onClose(); }}><Plus className="size-4" />Tạo bộ mới</Button></>}>
    {error ? <p role="alert" className="mb-3 text-sm text-rose-700">{error}</p> : null}
    <div className="mb-4 flex flex-wrap gap-3">
      <div role="group" aria-label="Lọc bộ đề" className="flex flex-wrap gap-1">
        {[["ALL", "Tất cả"], ["ACTIVE", "Đang xử lý"], ["READY", "Chờ duyệt"], ["APPROVED", "Đã lưu"], ["FAILED", "Lỗi"]].map(([value, label]) => <Button key={value} variant={filter === value ? "secondary" : "ghost"} size="sm" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</Button>)}
      </div>
      <Input aria-label="Tìm bộ đề" placeholder="Tìm theo tên bộ đề..." value={search} onChange={(e) => setSearch(e.target.value)} />
    </div>
    <div className="max-h-[55dvh] space-y-2 overflow-y-auto">
      {rows.map((job) => <article key={job.id} className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3 ${job.id === selectedId ? "border-brand-300 bg-brand-50" : "border-slate-200"}`}>
        <div className="min-w-0 flex-1"><p className="break-words text-sm font-bold">{job.input.title}</p><p className="mt-1 text-xs text-slate-500">{new Date(job.createdAt).toLocaleString("vi-VN")} · {labels[job.status]} · {job.completed}/{job.quantity} câu</p>
          <progress aria-label={`Tiến độ ${job.input.title}`} max={job.quantity} value={job.completed} className="mt-2 h-1.5 w-full accent-sky-500" />
        </div>
        <div className="flex gap-2">
          {job.status === "FAILED" ? <Button size="sm" variant="ghost" disabled={busy} onClick={() => void onOpen(job.id, true)}><RefreshCw className="size-4" />Thử lại</Button> : null}
          <Button size="sm" variant="outline" disabled={busy} onClick={async () => { if (await onOpen(job.id)) onClose(); }}>{["READY", "APPROVED"].includes(job.status) ? "Xem bộ đề" : "Chi tiết"}</Button>
        </div>
      </article>)}
      {!rows.length ? <p className="py-8 text-center text-sm text-slate-500"><Clock3 className="mx-auto mb-2 size-7" />Chưa có bộ đề phù hợp.</p> : null}
    </div>
  </Modal>;
}
