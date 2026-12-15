"use client";

import { useEffect, useState } from "react";
import Link from "@/components/ui/portal-link";
import { CalendarClock, CheckCircle2, ChevronRight, ClipboardCheck, Download, LoaderCircle, MessageCircleQuestion, TrendingDown, UserX, CalendarX, UsersRound } from "lucide-react";
import { AssessmentShell, ErrorPanel, LoadingPanel } from "@/components/assessment/assessment-shell";
import { Button } from "@/components/ui/button";
import { dashboardService } from "@/lib/dashboard-api";
import type { TeacherAlertReason, TeacherClosingItem, TeacherGradeItem, TeacherGroupStat, TeacherOverview, TeacherQuestionInsight, TeacherStudentAlert } from "@/types/dashboard";

const HOUR = 60 * 60 * 1000;

export function formatScore(value: number | null): string {
  return value === null ? "—" : value.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
}

export function formatPercent(value: number | null): string {
  return value === null ? "—" : `${Math.round(value * 100)}%`;
}

/** "3 giờ", "2 ngày": how long ago something happened or how long is left. */
export function formatSpan(milliseconds: number): string {
  const hours = Math.max(0, Math.round(milliseconds / HOUR));
  if (hours < 1) return "dưới 1 giờ";
  if (hours < 48) return `${hours} giờ`;
  return `${Math.round(hours / 24)} ngày`;
}

const BANDS = [
  { key: "excellent", label: "Giỏi", hint: "từ 8", color: "bg-emerald-500" },
  { key: "good", label: "Khá", hint: "6,5 đến dưới 8", color: "bg-sky-500" },
  { key: "average", label: "Trung bình", hint: "5 đến dưới 6,5", color: "bg-amber-400" },
  { key: "weak", label: "Yếu", hint: "dưới 5", color: "bg-rose-500" },
] as const;

const REASON_STYLES: Record<TeacherAlertReason["kind"], { icon: typeof TrendingDown; tone: string }> = {
  DECLINING: { icon: TrendingDown, tone: "bg-rose-50 text-rose-700" },
  MISSED: { icon: UserX, tone: "bg-amber-50 text-amber-700" },
  ABSENT: { icon: CalendarX, tone: "bg-violet-50 text-violet-700" },
};

function AlertList({ items }: { items: TeacherStudentAlert[] }) {
  return (
    <ul className="grid gap-px bg-slate-100 md:grid-cols-2">
      {items.map((item) => (
        <li key={item.studentId} className="min-w-0 bg-white">
          <Link href={`/teacher/students/${item.studentId}`} className="group flex h-full items-start gap-3 p-4 transition-colors hover:bg-brand-50/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-400 sm:px-5">
            <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">
              {item.name.trim().split(/\s+/).slice(-2).map((part) => part[0]).join("")}
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                <div className="min-w-0">
                  <p className="break-words text-sm font-bold text-slate-900 group-hover:text-brand-700">{item.name}</p>
                  <p className="mt-0.5 break-all text-xs text-slate-500">{item.code}</p>
                </div>
                {item.className ? <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-semibold text-slate-600">{item.className}</span> : null}
              </div>
              <ul className="mt-2 flex flex-wrap gap-1.5">
                {item.reasons.map((reason) => {
                  const style = REASON_STYLES[reason.kind];
                  const Icon = style.icon;
                  return (
                    <li key={reason.kind} className={`inline-flex max-w-full items-start gap-1.5 rounded-md px-2 py-1 text-xs font-medium leading-5 ${style.tone}`}>
                      <Icon className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" /> <span className="min-w-0 break-words">{reason.detail}</span>
                    </li>
                  );
                })}
              </ul>
            </div>
            <ChevronRight className="mt-2 size-4 shrink-0 text-slate-400 transition-colors group-hover:text-brand-600" aria-hidden="true" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

export function questionAdvice(flag: TeacherQuestionInsight["flag"]): string {
  switch (flag) {
    case "TOO_DIFFICULT":
      return "Quá khó: dưới 30% học sinh làm đúng. Kiểm tra lại đáp án và cách diễn đạt, hoặc chuyển sang mức khó hơn.";
    case "OFTEN_WRONG":
      return "Nhiều học sinh làm sai: nên ôn lại nội dung này trên lớp và xem lại đáp án trong ngân hàng câu hỏi.";
    case "TOO_EASY":
      return "Quá dễ: trên 90% học sinh làm đúng. Có thể chuyển sang mức dễ hơn hoặc thay bằng câu phân hóa tốt hơn.";
  }
}

function QuestionList({ items, tone }: { items: TeacherQuestionInsight[]; tone: string }) {
  return (
    <ul className="grid gap-2">
      {items.map((item) => (
        <li key={item.questionId} className="rounded-lg border border-slate-100 p-3">
          <p className="line-clamp-2 text-sm font-semibold text-slate-900">{item.content}</p>
          <div className="mt-2 flex items-center gap-2">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={`${formatPercent(item.accuracy)} học sinh làm đúng`}>
              <span className={`block h-full ${tone}`} style={{ width: `${Math.round(item.accuracy * 100)}%` }} />
            </div>
            <span className="w-24 text-right text-xs font-bold text-slate-700">{formatPercent(item.accuracy)} làm đúng</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">
            {item.answered} lượt trả lời{item.wrongChoice ? ` · hay chọn nhầm ${item.wrongChoice.label} (${formatPercent(item.wrongChoice.share)})` : ""}
          </p>
          <p className="mt-1 text-xs text-slate-600">{questionAdvice(item.flag)}</p>
          <Link href={`/teacher/question-bank/${item.questionId}/edit`} className="mt-1.5 inline-flex items-center gap-1 text-xs font-semibold text-brand-600 hover:underline">
            Xem trong ngân hàng câu hỏi <ChevronRight className="size-3.5" />
          </Link>
        </li>
      ))}
    </ul>
  );
}

function TaskCard({ icon, title, count, tone, href, children, empty }: { icon: React.ReactNode; title: string; count: number; tone: string; href?: string; children?: React.ReactNode; empty: string }) {
  return (
    <section className="flex min-w-0 flex-col rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className={`grid size-10 shrink-0 place-items-center rounded-lg ${tone}`}>{icon}</span>
          <h3 className="text-sm font-bold leading-5 text-slate-700">{title}</h3>
        </div>
        <span className="shrink-0 text-3xl font-extrabold tabular-nums text-slate-900" aria-label={`${count} mục`}>{count}</span>
      </div>
      {count === 0 ? (
        <p className="mt-4 flex items-start gap-2 border-t border-slate-100 pt-3 text-sm leading-5 text-slate-500"><CheckCircle2 className="mt-0.5 size-4 shrink-0 text-emerald-500" /> {empty}</p>
      ) : (
        <div className="mt-4 flex-1 border-t border-slate-100 pt-3">{children}</div>
      )}
      {href && count > 0 ? (
        <Link href={href} className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:underline">
          Xem tất cả <ChevronRight className="size-4" />
        </Link>
      ) : null}
    </section>
  );
}

function GradeList({ items, now }: { items: TeacherGradeItem[]; now: number }) {
  return (
    <ul className="grid gap-2">
      {items.map((item) => (
        <li key={item.examId}>
          <Link href={`/teacher/exams/${item.examId}/submissions`} className="block rounded-lg border border-slate-100 p-2.5 hover:border-brand-200 hover:bg-brand-50/40">
            <p className="truncate text-sm font-semibold text-slate-900">{item.title}</p>
            <p className="text-xs text-slate-500">
              {item.subjectName} · {item.className} · <b className="text-slate-700">{item.pending} bài chờ chấm</b>
              {item.oldestAt ? ` · chờ ${formatSpan(now - new Date(item.oldestAt).getTime())}` : ""}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function ClosingList({ items, now }: { items: TeacherClosingItem[]; now: number }) {
  return (
    <ul className="grid gap-2">
      {items.map((item) => (
        <li key={item.examId}>
          <Link href={`/teacher/exams/${item.examId}/submissions`} className="block rounded-lg border border-slate-100 p-2.5 hover:border-brand-200 hover:bg-brand-50/40">
            <p className="truncate text-sm font-semibold text-slate-900">{item.title}</p>
            <p className="text-xs text-slate-500">
              {item.subjectName} · {item.className} · còn {formatSpan(new Date(item.endsAt).getTime() - now)} ·{" "}
              <b className="text-rose-600">{item.notDone}/{item.recipients} chưa nộp</b>
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function Stat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div title={hint}>
      <p className="text-xs font-medium leading-5 text-slate-500">{label}</p>
      <p className="mt-1 text-xl font-extrabold tabular-nums text-slate-900">{value}</p>
    </div>
  );
}

function GroupCard({ group }: { group: TeacherGroupStat }) {
  const total = BANDS.reduce((sum, band) => sum + group.distribution[band.key], 0);
  const points = group.recent.filter((point) => point.average !== null);
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-card">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-base font-bold text-slate-900">{group.subjectName} <span className="font-medium text-slate-500">· {group.className}</span></h3>
        <p className="text-xs text-slate-500">{group.students} học sinh · {group.exams} bài kiểm tra</p>
      </header>
      {group.graded === 0 ? (
        <p className="mt-4 rounded-lg bg-slate-50 p-3 text-sm text-slate-500">Chưa có bài nào được chấm xong nên chưa có thống kê.</p>
      ) : (
        <>
          <div className="mt-4 grid grid-cols-3 gap-3 rounded-lg bg-slate-50 p-3">
            <Stat label="Điểm trung bình" value={formatScore(group.average)} hint="Trên thang 10, lấy lần làm tốt nhất của mỗi học sinh" />
            <Stat label="Tỉ lệ đạt" value={formatPercent(group.passRate)} hint="Theo điểm đạt của từng bài kiểm tra, mặc định 5/10" />
            <Stat label="Lượt có điểm" value={String(group.graded)} />
          </div>
          <div className="mt-4">
            <div className="flex h-3 overflow-hidden rounded-full bg-slate-100" role="img" aria-label={BANDS.map((band) => `${band.label} ${group.distribution[band.key]}`).join(", ")}>
              {BANDS.map((band) => group.distribution[band.key] > 0 ? <span key={band.key} className={band.color} style={{ width: `${(group.distribution[band.key] / total) * 100}%` }} /> : null)}
            </div>
            <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate-600">
              {BANDS.map((band) => (
                <li key={band.key} className="flex items-center gap-1.5" title={`${band.label}: ${band.hint}`}>
                  <span className={`size-2.5 rounded-full ${band.color}`} /> {band.label} <b className="text-slate-900">{group.distribution[band.key]}</b>
                </li>
              ))}
            </ul>
          </div>
          {points.length > 0 ? (
            <div className="mt-4">
              <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Điểm trung bình các bài gần đây</p>
              <ol className="mt-2 flex h-28 items-end gap-2">
                {points.map((point) => (
                  <li key={point.examId} className="flex h-full min-w-0 flex-1 flex-col justify-end" title={`${point.title}: điểm TB ${formatScore(point.average)}, đạt ${formatPercent(point.passRate)}, ${point.graded}/${point.recipients} học sinh có điểm`}>
                    <span className="mb-1 text-center text-xs font-bold text-slate-700">{formatScore(point.average)}</span>
                    <span className="block rounded-t-md bg-brand-500" style={{ height: `${Math.max(4, ((point.average ?? 0) / 10) * 80)}%` }} />
                    <span className="mt-1 truncate text-center text-[11px] text-slate-500">{point.title}</span>
                  </li>
                ))}
              </ol>
            </div>
          ) : null}
        </>
      )}
    </article>
  );
}

export function TeacherOverviewPage() {
  const [overview, setOverview] = useState<TeacherOverview | null>(null);
  const [error, setError] = useState("");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  async function exportReport() {
    setExporting(true);
    setExportError("");
    try {
      const blob = await dashboardService.exportTeacherReport();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `bao-cao-giao-vien-${new Date().toISOString().slice(0, 10)}.xlsx`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setExportError(cause instanceof Error ? cause.message : "Không thể xuất báo cáo");
    } finally {
      setExporting(false);
    }
  }

  useEffect(() => {
    let active = true;
    dashboardService
      .getTeacherOverview()
      .then((value) => active && setOverview(value))
      .catch((cause) => active && setError(cause instanceof Error ? cause.message : "Không thể tải tổng quan"));
    return () => {
      active = false;
    };
  }, []);

  const now = overview ? new Date(overview.generatedAt).getTime() : 0;
  return (
    <AssessmentShell>
      {error ? <ErrorPanel message={error} /> : null}
      {!overview && !error ? <LoadingPanel /> : null}
      {overview ? (
        <div className="grid min-w-0 gap-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-sm leading-6 text-slate-500">Theo dõi công việc và tình hình học tập của các lớp đang dạy.</p>
            <div className="flex flex-wrap items-center gap-3">
              {exportError ? <p role="alert" className="text-sm font-semibold text-rose-600">{exportError}</p> : null}
              <Button variant="outline" disabled={exporting} onClick={() => void exportReport()} title="Tải file Excel gồm tổng quan lớp, bảng điểm, học sinh cần chú ý và phân tích câu hỏi">
                {exporting ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />} Xuất báo cáo
              </Button>
            </div>
          </div>
          <section aria-label="Cần xử lý ngay">
            <h2 className="mb-3 text-base font-bold text-slate-900">Cần xử lý ngay</h2>
            <div className="grid gap-4 lg:grid-cols-3">
              <TaskCard icon={<ClipboardCheck className="size-5 text-brand-700" />} tone="bg-brand-50" title="Bài chờ chấm" count={overview.toGradeTotal} empty="Không có bài nào chờ chấm.">
                <GradeList items={overview.toGrade} now={now} />
              </TaskCard>
              <TaskCard icon={<CalendarClock className="size-5 text-amber-700" />} tone="bg-amber-50" title="Sắp hết hạn, còn chưa nộp" count={overview.closingSoon.length} empty="Không có bài nào sắp hết hạn trong 3 ngày tới.">
                <ClosingList items={overview.closingSoon} now={now} />
              </TaskCard>
              <TaskCard icon={<MessageCircleQuestion className="size-5 text-rose-700" />} tone="bg-rose-50" title="Yêu cầu hỗ trợ chưa trả lời" count={overview.openSupport} href="/teacher/support-requests" empty="Không có yêu cầu hỗ trợ nào đang chờ.">
                <p className="text-sm text-slate-600">Học sinh đang chờ bạn phản hồi về lộ trình học.</p>
              </TaskCard>
            </div>
          </section>
          <section aria-label="Học sinh cần chú ý" className="min-w-0 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
            <header className="flex items-start gap-3 border-b border-slate-100 p-4 sm:px-5">
              <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-amber-50 text-amber-700"><UsersRound className="size-5" aria-hidden="true" /></span>
              <div>
                <h2 className="text-base font-bold text-slate-900">Học sinh cần chú ý{overview.attentionTotal > 0 ? <span className="ml-2 inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-xs font-bold text-amber-800"> ({overview.attentionTotal})</span> : ""}</h2>
                <p className="mt-1 text-xs leading-5 text-slate-500">Điểm giảm liên tiếp 3 bài, chưa nộp từ 2 bài đã kết thúc, hoặc vắng quá ngưỡng cảnh báo.</p>
              </div>
            </header>
            {overview.attention.length === 0 ? (
              <p className="flex items-center gap-2 p-5 text-sm text-slate-500"><CheckCircle2 className="size-4 shrink-0 text-emerald-500" /> Chưa có học sinh nào cần chú ý.</p>
            ) : (
              <>
                <AlertList items={overview.attention} />
                {overview.attentionTotal > overview.attention.length ? (
                  <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 bg-slate-50/60 px-4 py-3 sm:px-5">
                    <div className="text-xs leading-5 text-slate-500">
                      <p className="font-semibold text-slate-700">Đang hiển thị {overview.attention.length} / {overview.attentionTotal} học sinh</p>
                      <p>Còn {overview.attentionTotal - overview.attention.length} học sinh nữa, xem đầy đủ trong file xuất báo cáo.</p>
                    </div>
                    <Button variant="outline" size="sm" disabled={exporting} onClick={() => void exportReport()}>
                      {exporting ? <LoaderCircle className="size-4 animate-spin" /> : <Download className="size-4" />} Xuất danh sách đầy đủ
                    </Button>
                  </footer>
                ) : null}
              </>
            )}
          </section>
          <section aria-label="Kết quả theo lớp và môn">
            <div className="mb-3 space-y-1">
              <h2 className="text-base font-bold text-slate-900">Kết quả theo lớp và môn</h2>
              <p className="text-xs leading-5 text-slate-500">{overview.passMarkNotice}</p>
            </div>
            {overview.groups.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-slate-500">Chưa có bài kiểm tra nào được công bố cho lớp của bạn.</p>
            ) : (
              <div className="grid gap-4 xl:grid-cols-2">
                {overview.groups.map((group) => <GroupCard key={`${group.classId}-${group.subjectId}`} group={group} />)}
              </div>
            )}
          </section>
          <section aria-label="Phân tích câu hỏi">
            <div className="mb-3 space-y-1">
              <h2 className="text-base font-bold text-slate-900">Phân tích câu hỏi</h2>
              <p className="text-xs leading-5 text-slate-500">Từ 20 bài gần nhất, chỉ tính câu có ít nhất 10 lượt trả lời.</p>
            </div>
            {overview.hardQuestions.length === 0 && overview.easyQuestions.length === 0 ? (
              <p className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-500"><CheckCircle2 className="size-4 text-emerald-500" /> Chưa có câu hỏi nào quá khó hoặc quá dễ, hoặc chưa đủ lượt làm bài để kết luận.</p>
            ) : (
              <div className="grid gap-4 lg:grid-cols-2">
                <div>
                  <h3 className="mb-2 text-sm font-bold text-slate-900">Câu cả lớp hay sai</h3>
                  {overview.hardQuestions.length === 0 ? <p className="text-sm text-slate-500">Không có.</p> : <QuestionList items={overview.hardQuestions} tone="bg-rose-500" />}
                </div>
                <div>
                  <h3 className="mb-2 text-sm font-bold text-slate-900">Câu quá dễ</h3>
                  {overview.easyQuestions.length === 0 ? <p className="text-sm text-slate-500">Không có.</p> : <QuestionList items={overview.easyQuestions} tone="bg-emerald-500" />}
                </div>
              </div>
            )}
          </section>
        </div>
      ) : null}
    </AssessmentShell>
  );
}
