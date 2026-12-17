"use client";

import { Button } from "@/components/ui/button";
import { EXAM_TEMPLATE_PRESETS, presetConfig } from "@/lib/exam-template-presets";
import { formatPoints } from "@/lib/thpt";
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
  const sections = value.sections ?? presetConfig("CHECK_45")!.sections;
  const setSection = (index: number, patch: Partial<(typeof sections)[number]>) => onChange({ ...value, structureCode: "CUSTOM", sections: sections.map((s,i)=> i===index ? { ...s,...patch } : s) });
  return <fieldset disabled={disabled} className="min-w-0 space-y-5">
    <section className="space-y-3">
      <h3 className="text-sm font-bold text-slate-900">Cấu trúc và dữ liệu mẫu</h3>
      <CustomSelect label="Áp dụng cấu trúc gợi ý" value={value.structureCode || "CHECK_45"} options={[{value:"CUSTOM",label:"Tùy chỉnh"},...EXAM_TEMPLATE_PRESETS.map(p=>({value:p.code,label:`${p.name} · ${p.minutes} phút`}))]} onValueChange={code=>{const p=presetConfig(code); if(p)onChange({...value,structureCode:p.code,structureNote:p.note,subjectName:p.subjectName,title:p.title,durationMinutes:p.minutes,sections:structuredClone(p.sections)});else update("structureCode",code);}} />
      <Input label="Môn học minh họa" maxLength={100} value={value.subjectName || "Toán học"} onChange={e=>update("subjectName",e.target.value)} />
      {value.structureCode?.startsWith("THPT_") ? <a className="block text-xs font-semibold text-brand-700 underline underline-offset-2" href="https://sontaythuong.quangngai.gov.vn/upload/2007044/20261005/QD764-BGDDTsigned-1.pdf" target="_blank" rel="noreferrer">Cấu trúc theo Quyết định 764/QĐ-BGDĐT</a> : null}
      {value.structureNote ? <p className="rounded-lg bg-brand-50 p-3 text-xs leading-5 text-brand-700">{value.structureNote}</p> : null}
      <p className="text-sm font-semibold text-slate-700">{sections.reduce((n,s)=>n+s.count,0)} câu · {sections.length} phần · {formatPoints(sections.reduce((n,s)=>n+s.points,0))} điểm</p>
      {sections.map((s,index)=><div key={index} className="space-y-3 rounded-lg border border-slate-200 p-3">
        <div className="flex items-center justify-between gap-2"><span className="text-xs font-bold text-brand-700">PHẦN {index+1}</span><Button size="sm" variant="ghost" onClick={()=>onChange({...value,structureCode:"CUSTOM",sections:sections.filter((_,i)=>i!==index)})}>Bỏ phần</Button></div>
        <Input label={`Tên phần ${index+1}`} value={s.title} maxLength={200} onChange={e=>setSection(index,{title:e.target.value})} />
        <CustomSelect label={`Dạng câu phần ${index+1}`} value={s.type} options={[{value:"SINGLE_CHOICE",label:"Trắc nghiệm 4 phương án"},{value:"TRUE_FALSE_SET",label:"Đúng / sai (4 ý)"},{value:"SHORT_ANSWER",label:"Trả lời ngắn"},{value:"ESSAY",label:"Tự luận"}]} onValueChange={type=>setSection(index,{type:type as typeof s.type})} />
        <div className="grid grid-cols-2 gap-3"><Input label={`Số câu phần ${index+1}`} type="number" min={1} max={200} required value={s.count} onChange={e=>setSection(index,{count:Number(e.target.value)})} /><Input label={`Tổng điểm phần ${index+1}`} type="number" min={0.01} max={100} step={0.01} required value={s.points} onChange={e=>setSection(index,{points:Number(e.target.value)})} /></div>
        <Textarea label={`Hướng dẫn phần ${index+1}`} rows={2} maxLength={2000} value={s.instruction} onChange={e=>setSection(index,{instruction:e.target.value})} />
      </div>)}
      <Button variant="outline" size="sm" disabled={disabled || sections.length>=10} onClick={()=>onChange({...value,structureCode:"CUSTOM",sections:[...sections,{title:"Phần mới",instruction:"",type:"SINGLE_CHOICE",count:1,points:1}]})}>Thêm phần thi</Button>
    </section>
    <section className="space-y-3 border-t border-slate-100 pt-4">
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
