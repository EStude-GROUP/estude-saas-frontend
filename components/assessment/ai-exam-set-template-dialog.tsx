"use client";

import { useEffect, useState } from "react";
import { FileText, LoaderCircle } from "lucide-react";
import { Modal } from "@/components/ui/modal";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/form-control";
import { examPrintTemplateService, type ExamPrintTemplate } from "@/lib/exam-print-templates";
import { examSetTemplateStructure, type ExamSetTemplate } from "@/lib/ai-exam-set-template";
import { formatPoints } from "@/lib/thpt";

export function AiExamSetTemplateDialog({ open, fallbackMinutes, onClose, onSelect }: {
  open: boolean; fallbackMinutes: number; onClose: () => void; onSelect: (template: ExamSetTemplate) => void;
}) {
  const [templates, setTemplates] = useState<ExamPrintTemplate[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!open) return;
    let active = true;
    setLoading(true); setError("");
    examPrintTemplateService.list().then((rows) => { if (active) setTemplates(rows); })
      .catch((cause) => { if (active) setError(cause instanceof Error ? cause.message : "Không tải được mẫu đề của trường."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [open, revision]);
  const rows = templates.filter((template) => template.name.toLocaleLowerCase("vi").includes(search.trim().toLocaleLowerCase("vi")));
  return <Modal open={open} title="Chọn mẫu bộ đề" description="Các mẫu do quản trị viên lưu tại Cấu hình hệ thống → Mẫu đề kiểm tra. Áp dụng cho bộ đề này, không thay đổi mẫu của trường."
    onClose={onClose} width="max-w-3xl" mobileSheet>
    <Input aria-label="Tìm mẫu bộ đề" placeholder="Tìm mẫu đề..." value={search} onChange={(event) => setSearch(event.target.value)} />
    {loading ? <p className="flex items-center gap-2 py-8 text-sm text-slate-500"><LoaderCircle className="size-4 animate-spin" />Đang tải mẫu đề...</p>
      : error ? <div role="alert" className="space-y-3 py-4 text-sm text-rose-700"><p>{error}</p><Button variant="outline" onClick={() => setRevision((value) => value + 1)}>Thử lại</Button></div>
      : <div className="mt-4 max-h-[55dvh] space-y-3 overflow-y-auto">
        {rows.map((template) => {
          let issue = "";
          try { examSetTemplateStructure(template, fallbackMinutes); } catch (cause) { issue = cause instanceof Error ? cause.message : "Mẫu chưa dùng được."; }
          const sections = template.config.sections ?? [];
          return <article key={template.id} className="rounded-xl border border-slate-200 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><h3 className="flex items-center gap-2 font-bold text-slate-800"><FileText className="size-4 shrink-0 text-brand-600" />{template.name}{template.isDefault ? <span className="text-xs font-medium text-brand-600">Mặc định</span> : null}</h3>
                <p className="mt-1 text-xs text-slate-500">{template.config.durationMinutes ? `${template.config.durationMinutes} phút` : "Theo thời lượng bộ đề"} · {sections.reduce((sum, section) => sum + section.count, 0)} câu · {formatPoints(sections.reduce((sum, section) => sum + section.points, 0))} điểm</p>
              </div>
              <Button size="sm" variant="outline" disabled={Boolean(issue)} aria-label={`Dùng mẫu ${template.name}`} onClick={() => { onSelect({ id: template.id, name: template.name, revision: template.revision, config: template.config }); onClose(); }}>Dùng mẫu</Button>
            </div>
            <ul className="mt-3 space-y-1 text-xs text-slate-600">{sections.map((section, index) => <li key={index}>{section.title} · {section.count} câu · {formatPoints(section.points)} điểm</li>)}</ul>
            {issue ? <p className="mt-2 text-xs text-amber-700">{issue}</p> : null}
          </article>;
        })}
        {!rows.length ? <p className="py-6 text-center text-sm text-slate-500">{search ? "Không tìm thấy mẫu phù hợp." : "Trường chưa có mẫu đề. Liên hệ quản trị viên để thêm mẫu."}</p> : null}
      </div>}
  </Modal>;
}
