"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { DateTimePicker } from "@/components/ui/date-range-picker";
import { Input, Textarea } from "@/components/ui/form-control";
import { learningPlanService } from "@/lib/assessment-api";
import type { LearningPlan } from "@/types/assessment";

function localDateTime(value: string | null) {
  if (!value) return "";
  const date = new Date(value);
  const pad = (part: number) => String(part).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function savedDateTime(value: string, original: string | null) {
  if (value === localDateTime(original)) return original ?? "";
  return value ? new Date(value).toISOString() : "";
}

function draftOf(plan: LearningPlan) {
  return {
    title: plan.title,
    summary: plan.summary,
    successCriteria: plan.successCriteria,
    threshold: plan.targetAccuracyPercent === null ? "" : String(plan.targetAccuracyPercent),
    dueAt: localDateTime(plan.dueAt),
    tasks: plan.tasks.filter((task) => task.status === "DRAFT").map((task) => ({
      id: task.id,
      expectedVersion: task.version,
      title: task.title,
      description: task.description,
      dueAt: localDateTime(task.dueAt),
    })),
  };
}

export function LearningPlanDraftEditor({ plan, disabled, onSaved, onDirtyChange, onSavingChange }: {
  plan: LearningPlan;
  disabled?: boolean;
  onSaved: (plan: LearningPlan) => void;
  onDirtyChange: (dirty: boolean) => void;
  onSavingChange: (saving: boolean) => void;
}) {
  const [initial] = useState(() => draftOf(plan));
  const [draft, setDraft] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const pending = useRef(false);
  const dirty = JSON.stringify(draft) !== JSON.stringify(initial);

  useEffect(() => { onDirtyChange(dirty); }, [dirty, onDirtyChange]);

  async function save() {
    if (pending.current || disabled || !dirty) return;
    const problems: string[] = [];
    if (!draft.title.trim()) problems.push("Bổ sung tên kế hoạch.");
    if (!draft.successCriteria.trim()) problems.push("Bổ sung tiêu chí hoàn thành.");
    const threshold = Number(draft.threshold);
    if (!draft.threshold.trim() || !Number.isInteger(threshold) || threshold < 0 || threshold > 100)
      problems.push("Ngưỡng đạt phải là số nguyên từ 0 đến 100%.");
    if (!draft.tasks.length) problems.push("Kế hoạch cần ít nhất một nhiệm vụ.");
    const checkDate = (value: string, label: string) => {
      if (value && (!Number.isFinite(new Date(value).getTime()) || new Date(value).getTime() <= Date.now()))
        problems.push(`${label} phải ở tương lai.`);
    };
    checkDate(draft.dueAt, "Hạn kế hoạch");
    draft.tasks.forEach((task, index) => {
      if (!task.title.trim()) problems.push(`Bổ sung tên nhiệm vụ ${index + 1}.`);
      checkDate(task.dueAt, `Hạn nhiệm vụ ${index + 1}`);
    });
    setErrors(problems);
    if (problems.length) return;
    pending.current = true;
    setSaving(true);
    onSavingChange(true);
    try {
      const saved = await learningPlanService.updatePlan(plan.id, {
        expectedVersion: plan.version,
        reason: "Giáo viên rà soát và lưu bản nháp trước khi công bố",
        title: draft.title.trim(),
        summary: draft.summary.trim(),
        successCriteria: draft.successCriteria.trim(),
        targetAccuracyPercent: threshold,
        dueAt: savedDateTime(draft.dueAt, plan.dueAt),
        tasks: draft.tasks.map((task) => ({
          ...task,
          title: task.title.trim(),
          description: task.description.trim(),
          dueAt: savedDateTime(task.dueAt, plan.tasks.find((item) => item.id === task.id)?.dueAt ?? null),
        })),
      });
      onDirtyChange(false);
      onSaved(saved);
    } catch (cause) {
      setErrors([cause instanceof Error ? cause.message : "Chưa lưu được các điều chỉnh. Hãy thử lưu lại."]);
    } finally {
      pending.current = false;
      setSaving(false);
      onSavingChange(false);
    }
  }

  return (
    <section className="rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
      <h2 className="font-black text-slate-900">Rà soát và chỉnh sửa bản nháp</h2>
      <p className="mt-1 text-sm text-slate-600">Mục tiêu: {plan.objective?.title ?? plan.objectiveId}. Lưu các điều chỉnh, sau đó xem lại nội dung trước khi công bố.</p>
      <form className="mt-4 space-y-4" noValidate onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <fieldset disabled={saving || disabled} className="space-y-4">
          <Input label="Tên kế hoạch" maxLength={200} value={draft.title} onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
          <Textarea label="Nội dung và mục đích" maxLength={4000} value={draft.summary} onChange={(event) => setDraft({ ...draft, summary: event.target.value })} />
          <Textarea label="Tiêu chí hoàn thành" maxLength={2000} value={draft.successCriteria} onChange={(event) => setDraft({ ...draft, successCriteria: event.target.value })} />
          <div className="grid gap-4 sm:grid-cols-2">
            <Input label="Ngưỡng đạt (%)" type="number" min={0} max={100} step={1} value={draft.threshold} onChange={(event) => setDraft({ ...draft, threshold: event.target.value })} />
            <DateTimePicker label="Hạn kế hoạch" value={draft.dueAt} onChange={(dueAt) => setDraft({ ...draft, dueAt })} />
          </div>
          {draft.tasks.map((task, index) => (
            <div key={task.id} className="space-y-3 rounded-lg border border-slate-200 p-4">
              <h3 className="text-sm font-bold">Nhiệm vụ {index + 1}</h3>
              <Input label={`Tên nhiệm vụ ${index + 1}`} maxLength={200} value={task.title} onChange={(event) => setDraft({ ...draft, tasks: draft.tasks.map((item) => item.id === task.id ? { ...item, title: event.target.value } : item) })} />
              <Textarea label={`Nội dung nhiệm vụ ${index + 1}`} maxLength={4000} value={task.description} onChange={(event) => setDraft({ ...draft, tasks: draft.tasks.map((item) => item.id === task.id ? { ...item, description: event.target.value } : item) })} />
              <DateTimePicker label={`Hạn nhiệm vụ ${index + 1}`} value={task.dueAt} onChange={(dueAt) => setDraft({ ...draft, tasks: draft.tasks.map((item) => item.id === task.id ? { ...item, dueAt } : item) })} />
            </div>
          ))}
        </fieldset>
        {errors.length ? <div role="alert" className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700"><p className="font-bold">Chưa lưu được bản nháp</p><ul className="mt-1 list-disc pl-5">{errors.map((error) => <li key={error}>{error}</li>)}</ul></div> : null}
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" disabled={saving || disabled || !dirty}>{saving ? "Đang lưu..." : "Lưu bản nháp"}</Button>
          <p role="status" className="text-sm text-slate-600">{dirty ? "Có điều chỉnh chưa lưu. Lưu bản nháp trước khi công bố." : "Bản nháp đã lưu. Bạn có thể quay lại danh sách hoặc công bố."}</p>
        </div>
      </form>
    </section>
  );
}
