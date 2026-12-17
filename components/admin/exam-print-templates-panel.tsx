"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { Copy, FileText, LoaderCircle, Plus, Save, Star, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox, Input } from "@/components/ui/form-control";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { useActionNotification } from "@/components/ui/action-notification";
import { usePermissions } from "@/context/permissions-context";
import { useTenant } from "@/context/tenant-context";
import { defaultExamPrintConfig, examPrintTemplateService, validExamPrintConfig, type ExamPrintTemplate, type ExamPrintTemplateInput } from "@/lib/exam-print-templates";
import { presetConfig } from "@/lib/exam-template-presets";
import { ExamPrintConfigFields } from "./exam-print-config-fields";
import { ExamPrintTemplatePreview } from "./exam-print-template-preview";

const blank = (): ExamPrintTemplateInput => {
  const p = presetConfig("CHECK_45")!;
  return { name: "", config: { ...defaultExamPrintConfig, title: p.title, subjectName: p.subjectName, durationMinutes: p.minutes, structureCode: p.code, structureNote: p.note, sections: structuredClone(p.sections) }, isDefault: false, revision: 0 };
};
const inputOf = (item: ExamPrintTemplate): ExamPrintTemplateInput => ({ name: item.name, config: { ...item.config, subjectName: item.config.subjectName || "Toán học", structureCode: item.config.structureCode || "CUSTOM", sections: structuredClone(item.config.sections ?? presetConfig("CHECK_45")!.sections) }, isDefault: item.isDefault, revision: item.revision });
const errorText = (cause: unknown) => cause instanceof Error ? cause.message : "Không thể lưu mẫu đề";

export function ExamPrintTemplatesPanel() {
  const { can } = usePermissions();
  const tenant = useTenant();
  const { notify } = useActionNotification();
  const [search, setSearch] = useState("");
  const [templates, setTemplates] = useState<ExamPrintTemplate[]>([]);
  const [selected, setSelected] = useState<ExamPrintTemplate | null>(null);
  const [form, setForm] = useState<ExamPrintTemplateInput>(blank);
  const [baseline, setBaseline] = useState(() => JSON.stringify(blank()));
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [discardOpen, setDiscardOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const pending = useRef<(() => void) | null>(null);
  const inFlight = useRef(false);
  const dirty = JSON.stringify(form) !== baseline;
  const editable = can("system_settings.update");
  const valid = form.name.trim().length >= 2 && form.name.trim().length <= 100 && validExamPrintConfig(form.config);
  const schoolName = tenant?.branding.displayName || tenant?.name || "";

  function open(item: ExamPrintTemplate | null, copy = false) {
    const value = item ? inputOf(item) : blank();
    if (copy) { value.name = `${value.name.slice(0, 88)} (bản sao)`; value.revision = 0; value.isDefault = false; }
    setSelected(copy ? null : item); setForm(value); setBaseline(JSON.stringify(copy ? blank() : value)); setError("");
  }
  function navigate(action: () => void) {
    if (busy) return;
    if (dirty) { pending.current = action; setDiscardOpen(true); }
    else action();
  }
  useEffect(() => {
    let active = true;
    examPrintTemplateService.list().then(items => {
      if (!active) return;
      setTemplates(items); const item = items.find(row => row.isDefault) ?? items[0] ?? null;
      const value = item ? inputOf(item) : blank(); setSelected(item); setForm(value); setBaseline(JSON.stringify(value));
    }).catch(cause => active && setError(errorText(cause))).finally(() => active && setLoading(false));
    return () => { active = false; };
  }, []);
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [dirty]);

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current || !editable || !valid) return;
    inFlight.current = true; setBusy(true); setError("");
    try {
      const item = selected ? await examPrintTemplateService.update(selected.id, form) : await examPrintTemplateService.create(form);
      open(item); setTemplates(await examPrintTemplateService.list()); notify("Đã lưu mẫu đề", { key: "exam-print-template-saved" });
    } catch (cause) { setError(errorText(cause)); }
    finally { inFlight.current = false; setBusy(false); }
  }
  async function remove() {
    if (!selected || selected.isDefault || inFlight.current || !editable) return;
    inFlight.current = true; setBusy(true); setError("");
    try {
      await examPrintTemplateService.remove(selected.id, selected.revision); setDeleteOpen(false);
      const items = await examPrintTemplateService.list(); setTemplates(items); open(items.find(item => item.isDefault) ?? items[0] ?? null);
      notify("Đã xóa mẫu đề", { key: "exam-print-template-deleted" });
    } catch (cause) { setError(errorText(cause)); setDeleteOpen(false); }
    finally { inFlight.current = false; setBusy(false); }
  }
  if (loading) return <p className="flex items-center gap-2 p-4 text-sm text-slate-500"><LoaderCircle className="size-4 animate-spin" />Đang tải mẫu đề...</p>;
  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 shadow-card">
      <div><h1 className="font-bold text-slate-900">Mẫu đề kiểm tra</h1><p className="mt-1 text-sm text-slate-500">Quản lý cấu trúc đề và cách trình bày. Bản xem trước dùng câu hỏi minh họa.</p></div>
      <Button permission="system_settings.update" disabled={busy} onClick={() => navigate(() => open(null))}><Plus className="size-4" />Thêm mẫu đề</Button>
    </div>
    {error ? <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700">{error}</p> : null}
    <div className="grid items-start gap-4 lg:grid-cols-[230px_minmax(0,1fr)]">
      <aside className="max-h-[80vh] overflow-y-auto rounded-xl border border-slate-200 bg-white p-2 shadow-card lg:sticky lg:top-20" aria-label="Danh sách mẫu đề">
        <div className="mb-2"><Input aria-label="Tìm mẫu đề" placeholder="Tìm mẫu đề..." value={search} onChange={e=>setSearch(e.target.value)} /></div>
        {templates.filter(item=>item.name.toLocaleLowerCase("vi").includes(search.toLocaleLowerCase("vi"))).map(item => <Button variant="plain" type="button" key={item.id} disabled={busy} onClick={() => navigate(() => open(item))} aria-pressed={selected?.id === item.id} className={`mb-1 flex w-full items-start gap-2 rounded-lg p-3 text-left text-sm transition ${selected?.id === item.id ? "bg-brand-50 text-brand-700" : "text-slate-700 hover:bg-slate-50"}`}><FileText className="mt-0.5 size-4 shrink-0" /><span className="min-w-0"><span className="block break-words font-bold">{item.name}</span>{item.config.sections?.length ? <span className="mt-1 block text-xs font-normal text-slate-500">{item.config.durationMinutes ? `${item.config.durationMinutes} phút` : "Theo bài kiểm tra"} · {item.config.sections.reduce((sum,s)=>sum+s.count,0)} câu · {item.config.sections.length} phần</span> : null}{item.isDefault ? <span className="mt-1 flex items-center gap-1 text-xs"><Star className="size-3" />Mặc định</span> : null}</span></Button>)}
        {!templates.length ? <p className="p-3 text-sm text-slate-500">Chưa có mẫu đề.</p> : null}
      </aside>
      <div className="grid min-w-0 items-start gap-4 2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <form onSubmit={event => void save(event)} className="min-w-0 space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3"><h2 className="font-bold text-slate-900">{selected ? "Chỉnh sửa mẫu đề" : "Mẫu đề mới"}</h2>{dirty ? <span className="text-xs text-amber-700">Có thay đổi chưa lưu</span> : null}</div>
          <Input label="Tên mẫu đề" required minLength={2} maxLength={100} value={form.name} disabled={busy || !editable} placeholder="Ví dụ: Đề giữa kỳ khối 12" onChange={e => setForm({ ...form, name: e.target.value })} />
          <ExamPrintConfigFields value={form.config} onChange={config => setForm({ ...form, config })} disabled={busy || !editable} schoolName={schoolName} />
          <label className="flex items-center gap-2 border-t border-slate-100 pt-4 text-sm font-semibold text-slate-700"><Checkbox checked={form.isDefault} disabled={busy || !editable || selected?.isDefault} onChange={e => setForm({ ...form, isDefault: e.target.checked })} />Đặt làm mẫu mặc định của thư viện</label>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <div className="flex gap-1">
              {selected ? <Button permission="system_settings.update" variant="ghost" size="sm" disabled={busy} onClick={() => navigate(() => open(selected, true))}><Copy className="size-4" />Nhân bản</Button> : null}
              {selected ? <Button permission="system_settings.update" variant="danger" size="sm" disabled={busy || selected.isDefault} title={selected.isDefault ? "Đặt mẫu khác làm mặc định trước khi xóa" : "Xóa mẫu đề"} onClick={() => setDeleteOpen(true)}><Trash2 className="size-4" />Xóa</Button> : null}
            </div>
            <Button permission="system_settings.update" type="submit" disabled={busy || !valid || !dirty}>{busy ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}Lưu mẫu đề</Button>
          </div>
        </form>
        <ExamPrintTemplatePreview config={form.config} schoolName={schoolName} timezone={tenant?.branding.timezone} />
      </div>
    </div>
    <ConfirmationDialog open={discardOpen} title="Bỏ thay đổi chưa lưu?" confirmLabel="Bỏ thay đổi" onClose={() => { pending.current = null; setDiscardOpen(false); }} onConfirm={() => { setDiscardOpen(false); const action = pending.current; pending.current = null; action?.(); }}><p>Các chỉnh sửa của mẫu hiện tại chưa được lưu.</p></ConfirmationDialog>
    <ConfirmationDialog open={deleteOpen} title="Xóa mẫu đề?" confirmLabel="Xóa mẫu" confirmVariant="danger" loading={busy} onClose={() => setDeleteOpen(false)} onConfirm={() => void remove()}><p>Mẫu “{selected?.name}” sẽ không còn trong thư viện mẫu. Nội dung bài kiểm tra đã tạo vẫn được giữ nguyên.</p></ConfirmationDialog>
  </div>;
}
