/* eslint-disable @next/next/no-img-element */
import { answerKeyText, paperTotalPoints, type PaperPart, type PaperQuestion, type PaperVersion } from "@/lib/exam-paper";
import { formatPoints, ROMAN, type ThptPart } from "@/lib/thpt";

export interface PaperMeta {
  title: string;
  subjectName: string;
  minutes: number;
  schoolName?: string;
  subtitle?: string;
  examDate?: string;
  examTime?: string;
  fontSize?: number;
  showTitle?: boolean;
  showSubject?: boolean;
  showDuration?: boolean;
  showCandidateInfo?: boolean;
  showCode?: boolean;
  showQuestionCount?: boolean;
  footerText?: string;
}

const bubble = "inline-grid size-[18px] place-items-center rounded-full border border-slate-700 text-[9px] font-bold leading-none";
const partNumber = (version: PaperVersion, part: ThptPart) => ROMAN[version.parts.findIndex((item) => item.part === part)];

function QuestionBlock({ q, number }: { q: PaperQuestion; number: number }) {
  const showImage = q.imageEnabled && q.imageUrl;
  const showText = !showImage || q.imageLayout === "FIGURE";
  const longOptions = q.options.some((o) => o.text.length > 38);
  return (
    <div className="break-inside-avoid pb-3">
      <p className="whitespace-pre-line"><b>Câu {number}.</b>{showText ? ` ${q.content}` : ""}</p>
      {showImage ? <img src={q.imageUrl ?? ""} alt={q.imageLayout === "FIGURE" ? `Hình minh họa câu ${number}` : `Nội dung câu ${number}`} className="print-question-image" /> : null}
      {q.type === "TRUE_FALSE_SET" ? (
        <ul className="mt-1 space-y-0.5 pl-4">
          {q.options.map((o) => <li key={o.id}>{o.label}) {o.text}</li>)}
        </ul>
      ) : q.options.length > 0 ? (
        <ul className={`mt-1 grid gap-x-6 gap-y-0.5 pl-4 ${longOptions ? "grid-cols-1" : "grid-cols-2"}`}>
          {q.options.map((o) => <li key={o.id}><b>{o.label}.</b> {o.text}</li>)}
        </ul>
      ) : null}
    </div>
  );
}

function PartBlock({ part }: { part: PaperPart }) {
  return (
    <section className="mt-4">
      <h3 className="font-bold">{part.title}</h3>
      <p className="mb-2 italic">{part.instruction}</p>
      {part.questions.map((q, index) => <QuestionBlock key={q.id} q={q} number={index + (part.startNumber ?? 1)} />)}
    </section>
  );
}

function AnswerSheet({ version, meta }: { version: PaperVersion; meta: PaperMeta }) {
  const one = version.parts.find((p) => p.part === 1);
  const two = version.parts.find((p) => p.part === 2);
  const three = version.parts.find((p) => p.part === 3);
  if (!one && !two && !three) return null;
  return (
    <section className="print-sheet break-after-page break-inside-avoid pt-2">
      <h2 className="text-center text-base font-bold uppercase">Phiếu trả lời{meta.showCode !== false ? ` — Mã đề ${version.code}` : ""}</h2>
      <p className="text-center text-xs">{[meta.showSubject !== false ? meta.subjectName : "", meta.showTitle !== false ? meta.title : ""].filter(Boolean).join(" · ")}</p>
      {meta.showCandidateInfo !== false ? <p className="mt-3">Họ, tên thí sinh: ................................................ Lớp: .............. Số báo danh: ..............</p> : null}
      {one ? (
        <div className="mt-4">
          <p className="mb-1 font-bold">PHẦN {partNumber(version, 1)} <span className="font-normal italic">(chọn một phương án, tô kín ô tròn)</span></p>
          <div className="grid grid-cols-4 gap-x-6 gap-y-1.5">
            {one.questions.map((q, index) => (
              <div key={q.id} className="flex items-center gap-1.5">
                <span className="w-6 text-right font-bold">{index + 1}</span>
                {q.options.map((o) => <span key={o.id} className={bubble}>{o.label}</span>)}
              </div>
            ))}
          </div>
        </div>
      ) : null}
      {two ? (
        <div className="mt-5">
          <p className="mb-1 font-bold">PHẦN {partNumber(version, 2)} <span className="font-normal italic">(mỗi ý chọn Đúng hoặc Sai)</span></p>
          <table className="w-full border-collapse text-center text-xs">
            <thead>
              <tr>
                <th className="border border-slate-700 p-1">Câu</th>
                {["a", "b", "c", "d"].map((x) => <th key={x} colSpan={2} className="border border-slate-700 p-1">Ý {x})</th>)}
              </tr>
              <tr>
                <th className="border border-slate-700 p-1" />
                {["a", "b", "c", "d"].flatMap((x) => [<th key={x + "d"} className="border border-slate-700 p-1">Đ</th>, <th key={x + "s"} className="border border-slate-700 p-1">S</th>])}
              </tr>
            </thead>
            <tbody>
              {two.questions.map((q, index) => (
                <tr key={q.id}>
                  <td className="border border-slate-700 p-1 font-bold">{index + 1}</td>
                  {["a", "b", "c", "d"].flatMap((x) => [0, 1].map((k) => <td key={x + k} className="border border-slate-700 p-1"><span className={bubble}>{k === 0 ? "Đ" : "S"}</span></td>))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}
      {three ? (
        <div className="mt-5">
          <p className="mb-1 font-bold">PHẦN {partNumber(version, 3)} <span className="font-normal italic">(điền số, mỗi ô một ký tự, tối đa 4 ô)</span></p>
          <div className="grid grid-cols-3 gap-x-6 gap-y-2">
            {three.questions.map((q, index) => (
              <div key={q.id} className="flex items-center gap-2">
                <span className="w-12 font-bold">Câu {index + 1}</span>
                <span className="flex gap-0.5">{[0, 1, 2, 3].map((k) => <span key={k} className="inline-block h-7 w-6 border border-slate-700" />)}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </section>
  );
}

function AnswerKey({ version, meta }: { version: PaperVersion; meta: PaperMeta }) {
  const explained = version.parts.flatMap((part) => part.questions.map((q, index) => ({ part, q, number: index + 1 }))).filter((item) => item.q.explanation?.trim());
  return (
    <section className="print-key break-after-page pt-2">
      <h2 className="text-center text-base font-bold uppercase">Đáp án{meta.showCode !== false ? ` — Mã đề ${version.code}` : ""}</h2>
      <p className="text-center text-xs">{[meta.showSubject !== false ? meta.subjectName : "", meta.showTitle !== false ? meta.title : ""].filter(Boolean).join(" · ")}</p>
      {version.parts.map((part) => (
        <div key={part.part} className="mt-3 break-inside-avoid">
          <p className="font-bold">{part.title}</p>
          {part.part === 1 ? (
            <p className="mt-1 grid grid-cols-6 gap-x-3 gap-y-0.5">
              {part.questions.map((q, i) => <span key={q.id}><b>{i + 1}.</b> {answerKeyText(q)}</span>)}
            </p>
          ) : (
            <ul className="mt-1 space-y-0.5">
              {part.questions.map((q, i) => <li key={q.id}><b>Câu {i + 1}:</b> {answerKeyText(q)}</li>)}
            </ul>
          )}
          {part.part === 2 ? <p className="mt-1 text-xs italic">Thang điểm mỗi câu: đúng 1 ý được 10%, 2 ý 25%, 3 ý 50%, cả 4 ý 100% số điểm của câu.</p> : null}
        </div>
      ))}
      {explained.length ? (
        <div className="mt-4">
          <p className="font-bold">Hướng dẫn giải / gợi ý chấm</p>
          <ol className="mt-1 space-y-1.5">
            {explained.map(({ part, q, number }) => (
              <li key={q.id} className="break-inside-avoid whitespace-pre-line">
                <b>{partNumber(version, part.part)}.{number}</b> ({formatPoints(q.points)} đ) {q.explanation}
              </li>
            ))}
          </ol>
        </div>
      ) : null}
    </section>
  );
}

export function ExamPaper({ versions, meta, showKey, showSheet, preview = false }: { versions: PaperVersion[]; meta: PaperMeta; showKey: boolean; showSheet: boolean; preview?: boolean }) {
  const hasHeader = Boolean(meta.schoolName || meta.showTitle !== false && meta.title || meta.showSubject !== false && meta.subjectName || meta.showDuration !== false || meta.examDate || meta.examTime || meta.showQuestionCount !== false || meta.subtitle);
  return (
    <div className={`${preview ? "exam-paper-preview" : "print-paper"} mx-auto w-full max-w-[794px] bg-white p-6 text-black shadow-card sm:p-10`} style={{ fontSize: `${meta.fontSize ?? 13}pt` }}>
      {versions.map((version) => {
        const all = version.parts.flatMap((p) => p.questions);
        return (
          <div key={version.code}>
            <section className="break-after-page">
              {hasHeader ? <header className={`grid ${meta.schoolName ? "grid-cols-[1fr_1.4fr]" : "grid-cols-1"} gap-4 border-b border-black pb-3 text-center text-black`}>
                {meta.schoolName ? <div>
                  <p className="font-bold uppercase">{meta.schoolName}</p>
                  <div className="mx-auto mt-2 w-24 border-t border-black" />
                  {meta.showQuestionCount !== false ? <p className="mt-1 text-xs italic">Đề có {all.length} câu · {formatPoints(paperTotalPoints(all))} điểm</p> : null}
                </div> : null}
                <div>
                  {meta.showTitle !== false ? <p className="font-bold uppercase">{meta.title}</p> : null}
                  {meta.subtitle ? <p className="whitespace-pre-line">{meta.subtitle}</p> : null}
                  {meta.showSubject !== false ? <p className="font-bold">Môn: {meta.subjectName}</p> : null}
                  {meta.examDate || meta.examTime ? <p>{meta.examDate ? `Ngày kiểm tra: ${meta.examDate}` : ""}{meta.examDate && meta.examTime ? " · " : ""}{meta.examTime ? `Giờ bắt đầu: ${meta.examTime}` : ""}</p> : null}
                  {meta.showDuration !== false ? <p className="italic">Thời gian làm bài: {meta.minutes} phút, không kể thời gian phát đề</p> : null}
                  {!meta.schoolName && meta.showQuestionCount !== false ? <p className="mt-1 text-xs italic">Đề có {all.length} câu · {formatPoints(paperTotalPoints(all))} điểm</p> : null}
                </div>
              </header> : null}
              {meta.showCandidateInfo !== false || meta.showCode !== false ? <div className="mt-2 flex items-end justify-between gap-4">
                {meta.showCandidateInfo !== false ? <p>Họ và tên: ........................................ Lớp: ............ Số báo danh: ............</p> : <span />}
                {meta.showCode !== false ? <p className="shrink-0 border border-black px-3 py-0.5 font-bold">Mã đề: {version.code}</p> : null}
              </div> : null}
              {version.parts.map((part) => <PartBlock key={`${part.part}:${part.title}`} part={part} />)}
              <p className="mt-6 text-center font-bold">------ HẾT ------</p>
              {meta.footerText !== "" ? <p className="whitespace-pre-line text-center text-xs italic">{meta.footerText ?? "Thí sinh không được sử dụng tài liệu. Cán bộ coi kiểm tra không giải thích gì thêm."}</p> : null}
            </section>
            {showSheet ? <AnswerSheet version={version} meta={meta} /> : null}
            {showKey ? <AnswerKey version={version} meta={meta} /> : null}
          </div>
        );
      })}
    </div>
  );
}
