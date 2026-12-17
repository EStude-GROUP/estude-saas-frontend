"use client";

import { DateInput } from "@/components/ui/date-input";
import { Checkbox, CustomSelect, Input, Textarea } from "@/components/ui/form-control";
import type { ExamPrintTemplateConfig, PrintDateMode, SchoolNameMode } from "@/lib/exam-print-templates";

export function ExamPrintConfigFields({ value, onChange, disabled = false, schoolName }: {
  value: ExamPrintTemplateConfig;
  onChange: (value: ExamPrintTemplateConfig) => void;
  disabled?: boolean;
  schoolName: string;
}) {
  const update = <K extends keyof ExamPrintTemplateConfig>(key: K, next: ExamPrintTemplateConfig[K]) => onChange({ ...value, [key]: next });
  return <fieldset disabled={disabled} className="min-w-0 space-y-5">
    <section className="space-y-3">
      <h3 className="text-sm font-bold text-slate-900">Đầu đề và tên trường</h3>
      <Input label="Tiêu đề trên bản in" value={value.title} maxLength={200} placeholder="Để trống để lấy tên bài kiểm tra" onChange={e => update("title", e.target.value)} />
      <Input label="Dòng phụ / năm học" value={value.subtitle} maxLength={200} placeholder="Ví dụ: Năm học 2026–2027" onChange={e => update("subtitle", e.target.value)} />
      <CustomSelect label="Tên trường trên đề" value={value.schoolMode} options={[{ value: "CURRENT", label: "Lấy tên trường hiện tại" }, { value: "HIDDEN", label: "Không hiển thị tên trường" }, { value: "CUSTOM", label: "Nhập tên khác" }]} onValueChange={next => update("schoolMode", next as SchoolNameMode)} />
      {value.schoolMode === "CURRENT" ? <p className="text-xs text-slate-500">{schoolName || "Tự động lấy tên trường tại thời điểm in."}</p> : null}
      {value.schoolMode === "CUSTOM" ? <Input label="Tên trường tùy chỉnh" required maxLength={200} value={value.customSchoolName} onChange={e => update("customSchoolName", e.target.value)} /> : null}
    </section>
    <section className="space-y-3 border-t border-slate-100 pt-4">
      <h3 className="text-sm font-bold text-slate-900">Ngày và thời gian</h3>
      <div className="grid gap-3 sm:grid-cols-2">
        <CustomSelect label="Ngày kiểm tra" value={value.dateMode} options={[{ value: "EXAM", label: "Lấy ngày mở bài kiểm tra" }, { value: "CUSTOM", label: "Chọn ngày cố định" }, { value: "HIDDEN", label: "Không hiển thị" }]} onValueChange={next => update("dateMode", next as PrintDateMode)} />
        <CustomSelect label="Giờ bắt đầu" value={value.timeMode} options={[{ value: "EXAM", label: "Lấy giờ mở bài kiểm tra" }, { value: "CUSTOM", label: "Chọn giờ cố định" }, { value: "HIDDEN", label: "Không hiển thị" }]} onValueChange={next => update("timeMode", next as PrintDateMode)} />
        {value.dateMode === "CUSTOM" ? <DateInput label="Ngày cố định" type="date" required value={value.customDate} onChange={e => update("customDate", e.target.value)} /> : null}
        {value.timeMode === "CUSTOM" ? <DateInput label="Giờ cố định" type="time" required value={value.customTime} onChange={e => update("customTime", e.target.value)} /> : null}
        <Input label="Thời lượng mặc định (phút)" type="number" min={0} max={1440} step={1} required value={value.durationMinutes} hint="0: lấy thời lượng bài kiểm tra" onChange={e => update("durationMinutes", Number(e.target.value))} />
        <CustomSelect label="Cỡ chữ Times New Roman" value={String(value.fontSize)} options={[12, 13, 14].map(size => ({ value: String(size), label: `${size} pt` }))} onValueChange={next => update("fontSize", Number(next))} />
      </div>
      <p className="text-xs leading-5 text-slate-500">Giáo viên có thể đổi ngày, giờ và thời lượng khi in. Các thiết lập này không thay đổi lịch làm bài online.</p>
    </section>
    <section className="space-y-3 border-t border-slate-100 pt-4">
      <h3 className="text-sm font-bold text-slate-900">Nội dung hiển thị</h3>
      <div className="grid gap-3 text-sm text-slate-700 sm:grid-cols-2">
        {([['showCandidateInfo', 'Họ tên, lớp, số báo danh'], ['showCode', 'Mã đề'], ['showQuestionCount', 'Số câu và tổng điểm'], ['showAnswerSheet', 'Kèm phiếu trả lời'], ['showAnswerKey', 'Kèm đáp án / hướng dẫn chấm']] as const).map(([key, label]) => <label key={key} className="flex items-start gap-2"><Checkbox checked={value[key]} onChange={e => update(key, e.target.checked)} />{label}</label>)}
      </div>
      <Textarea label="Lưu ý cuối đề" rows={3} maxLength={1000} value={value.footerText} placeholder="Để trống để ẩn lưu ý cuối đề" onChange={e => update("footerText", e.target.value)} />
    </section>
  </fieldset>;
}
