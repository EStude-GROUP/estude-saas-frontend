"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "@/components/ui/portal-link";
import { CheckCircle2, ClipboardList, FileText, LoaderCircle, Printer, RefreshCw, Sparkles, Trash2, TriangleAlert } from "lucide-react";
import { AssessmentShell, ErrorPanel, LoadingPanel, PageHeading } from "@/components/assessment/assessment-shell";
import { QuestionFigurePreview } from "@/components/assessment/question-figure-preview";
import { Button } from "@/components/ui/button";
import { CustomSelect, Input, Textarea } from "@/components/ui/form-control";
import { ConfirmationDialog } from "@/components/ui/confirmation-dialog";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import { aiQuestionService, aiQuestionSettingsService, academicDataService, questionBankService } from "@/lib/assessment-api";
import { attachFigureImages } from "@/lib/ai-question-figures";
import { savePrintDraft, saveExamSetDraft, type PrintDraft } from "@/lib/exam-print-draft";
import { useRouter } from "@/lib/portal-navigation";
import { getVietnameseSubjectName } from "@/lib/subject-localization";
import { blueprintByCode, splitByDifficulty, suggestBlueprint, totalPoints, type ThptSection } from "@/lib/thpt-blueprints";
import { useAuth } from "@/context/auth-context";
import { ApiError } from "@/lib/auth-api";
import { examSetWorkspaceKey, loadExamSetWorkspace, saveExamSetWorkspace, type ExamSetPhase as Phase, type ExamSetSection as Section, type ExamSetProgress as Progress, type ExamSetUnit as Unit } from "@/lib/ai-exam-set-workspace";
import { formatPoints } from "@/lib/thpt";
import type { Difficulty, GeneratedQuestion, LearningMaterial, Subject, TeacherDifficultySettings } from "@/types/assessment";

const DIFFICULTY_LABELS: Record<Difficulty, string> = { EASY: "Cơ bản", MEDIUM: "Trung bình", HARD: "Khó", VERY_HARD: "Rất khó" };
const message = (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback);

function QuestionCard({ q, section, busy, onRemove, onRegenerate }: { q: GeneratedQuestion; section: ThptSection; busy: boolean; onRemove: () => void; onRegenerate: () => void }) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <p className="font-semibold leading-6 text-slate-900">{q.content}</p>
        <span className="flex shrink-0 gap-1.5"><span className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-600">{DIFFICULTY_LABELS[q.difficulty]}</span><span className="rounded-md bg-blue-50 px-2 py-0.5 text-[11px] font-bold text-blue-700">{formatPoints(section.pointsEach)} đ</span></span>
      </div>
      {q.type === "SHORT_ANSWER" ? (
        <p className="mt-2 rounded-lg border border-emerald-200 bg-emerald-50 p-2 text-sm font-bold text-emerald-800">Đáp án: {q.correctOptionIds.join("  hoặc  ")}</p>
      ) : q.type === "ESSAY" ? null : (
        <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
          {q.options.map((option) => (
            <li key={option.id} className={`rounded-lg border p-2 text-sm ${q.correctOptionIds.includes(option.id) ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-slate-200 text-slate-600"}`}>
              <b className="mr-1.5">{option.label}.</b>
              {option.text}
              {q.type === "TRUE_FALSE_SET" ? <b className="ml-1.5">[{q.correctOptionIds.includes(option.id) ? "Đúng" : "Sai"}]</b> : null}
            </li>
          ))}
        </ul>
      )}
      {q.figure && q.figure.kind !== "NONE" ? <QuestionFigurePreview figure={q.figure} /> : null}
      {q.explanation ? <p className="mt-2 rounded-lg bg-slate-50 p-2 text-xs leading-5 text-slate-600"><b>Lời giải:</b> {q.explanation}</p> : null}
      <div className="mt-2 flex justify-end gap-2">
        <Button permission="ai_questions.create" size="sm" variant="ghost" disabled={busy} onClick={onRegenerate}><RefreshCw className={`size-4 ${busy ? "animate-spin" : ""}`} /> Tạo lại</Button>
        <Button permission="ai_questions.approve" size="sm" variant="ghost" disabled={busy} onClick={onRemove}><Trash2 className="size-4" /> Bỏ câu này</Button>
      </div>
    </article>
  );
}

export function AiExamSetPage() {
  const router = useRouter();
  const { user } = useAuth();
  const workspaceKey = user ? examSetWorkspaceKey(user.id) : "";
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [materials, setMaterials] = useState<LearningMaterial[]>([]);
  const [subjects, setSubjects] = useState<Subject[]>([]);
  const [settings, setSettings] = useState<TeacherDifficultySettings | null>(null);

  const [title, setTitle] = useState("");
  const [subjectId, setSubjectId] = useState("");
  const [materialId, setMaterialId] = useState("");
  const [focus, setFocus] = useState("");
  const [blueprintCode, setBlueprintCode] = useState("MATH");
  const [sections, setSections] = useState<Section[]>(() => blueprintByCode("MATH").sections.map((s) => ({ ...s, enabled: true })));
  const [explain, setExplain] = useState(true);
  const [preferFigures, setPreferFigures] = useState(true);
  const [customizing, setCustomizing] = useState(false);
  const [newSetOpen, setNewSetOpen] = useState(false);
  const [storageError, setStorageError] = useState(false);
  const [folder, setFolder] = useState<{ id: string; name: string } | null>(null);

  const [phase, setPhase] = useState<Phase>("setup");
  const [progress, setProgress] = useState<Record<string, Progress>>({});
  const [questions, setQuestions] = useState<Record<string, GeneratedQuestion[]>>({});
  const [busyIds, setBusyIds] = useState<Set<string>>(new Set());
  const busyQuestionIds = useRef<Set<string>>(new Set());
  const [error, setError] = useState("");
  const [working, setWorking] = useState(false);
  const [done, setDone] = useState<{ draft: PrintDraft; folderName: string; figureFailures: number } | null>(null);
  const [plan, setPlan] = useState<Unit[]>([]);
  const jobKeys = useRef<Record<string, string>>({});
  const jobIds = useRef<Record<string, string>>({});
  const creating = useRef<Set<string>>(new Set());
  const createFailures = useRef<Record<string, number>>({});
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const polling = useRef<Set<string>>(new Set());
  const nextRequestAt = useRef<Record<string, number>>({});
  const approvalInFlight = useRef(false);
  const loadedWorkspaceKey = useRef("");

  useEffect(() => {
    if (!workspaceKey) return;
    let active = true;
    loadedWorkspaceKey.current = "";
    setLoading(true);
    Promise.all([academicDataService.getMaterialLibrary(), academicDataService.getSubjects(), aiQuestionSettingsService.getMine(), academicDataService.getTeacherAssignedClasses()])
      .then(([materialItems, subjectItems, teacherSettings, classes]) => {
        if (!active) return;
        const assigned = new Set(classes.flatMap((item) => item.subjects.filter((row) => row.isActive !== false).map((row) => row.id)));
        const allowedSubjects = subjectItems.filter((item) => item.isActive !== false && !item.deletedAt && assigned.has(item.id));
        const pdfs = materialItems.filter((item) => item.status === "READY" && (item.mimeType === "application/pdf" || item.originalName.toLowerCase().endsWith(".pdf")));
        setMaterials(pdfs);
        setSubjects(allowedSubjects);
        setSettings(teacherSettings);
        loadedWorkspaceKey.current = workspaceKey;
        const saved = loadExamSetWorkspace(workspaceKey);
        if (saved) {
          setTitle(saved.title); setSubjectId(saved.subjectId); setMaterialId(saved.materialId); setFocus(saved.focus);
          setBlueprintCode(saved.blueprintCode); setSections(saved.sections); setExplain(saved.explain); setPreferFigures(saved.preferFigures ?? (saved.phase === "setup"));
          setPlan(saved.plan); setProgress(saved.progress); setQuestions(saved.questions); setFolder(saved.folder); setDone(saved.done);
          jobKeys.current = saved.jobKeys; jobIds.current = saved.jobIds; createFailures.current = saved.createFailures;
          setPhase(saved.phase);
        } else if (allowedSubjects.length === 1) selectSubject(allowedSubjects[0].id, allowedSubjects);
      })
      .catch((cause) => active && setLoadError(message(cause, "Không tải được dữ liệu")))
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspaceKey]);

  useEffect(() => {
    if (loading || loadError || !workspaceKey || loadedWorkspaceKey.current !== workspaceKey) return;
    setStorageError(!saveExamSetWorkspace(workspaceKey, { version: 1, title, subjectId, materialId, focus, blueprintCode, sections, explain, preferFigures, phase, progress, questions, plan, jobKeys: jobKeys.current, jobIds: jobIds.current, createFailures: createFailures.current, folder, done }));
  }, [loading, loadError, workspaceKey, title, subjectId, materialId, focus, blueprintCode, sections, explain, preferFigures, phase, progress, questions, plan, folder, done]);

  function applyBlueprint(code: string) {
    setBlueprintCode(code);
    setSections(blueprintByCode(code).sections.map((s) => ({ ...s, enabled: true })));
  }

  function selectSubject(id: string, list: Subject[] = subjects) {
    setSubjectId(id);
    const subject = list.find((item) => item.id === id);
    const name = subject ? getVietnameseSubjectName(subject) : "";
    applyBlueprint(suggestBlueprint(name));
    const previousName = list.find((item) => item.id === subjectId);
    const previousTitle = previousName ? `Đề luyện tập ${getVietnameseSubjectName(previousName)}` : "";
    setTitle((current) => !current || current === previousTitle ? (name ? `Đề luyện tập ${name}` : "") : current);
    setMaterialId("");
  }

  const subject = subjects.find((item) => item.id === subjectId);
  const subjectName = subject ? getVietnameseSubjectName(subject) : "";
  const blueprint = blueprintByCode(blueprintCode);
  const active = sections.filter((section) => section.enabled && section.count > 0);
  const maxPerJob = settings?.maxQuestionsPerGeneration ?? 200;
  const levels = settings?.effectiveLevels.map((level) => level.code) ?? (["EASY", "MEDIUM", "HARD"] as Difficulty[]);
  const total = totalPoints(active);
  const totalQuestions = active.reduce((sum, section) => sum + section.count, 0);
  const tooMany = active.some((section) => section.count > maxPerJob);
  const material = materials.find((item) => item.id === materialId);
  const materialMismatch = Boolean(material?.assignments?.length && material.assignments.every((item) => item.subjectId !== subjectId));
  const invalidSections = sections.some((section) => section.enabled && (!Number.isInteger(section.count) || section.count < 1 || !Number.isFinite(section.pointsEach) || section.pointsEach <= 0 || section.pointsEach > 10));
  const canStart = Boolean(title.trim() && subject && material && active.length && !tooMany && totalQuestions <= 200 && !invalidSections);
  const levelLabels = Object.fromEntries(settings?.effectiveLevels.map((level) => [level.code, level.label]) ?? Object.entries(DIFFICULTY_LABELS)) as Record<Difficulty, string>;

  const sectionOf = useCallback((key: string) => sections.find((section) => section.key === key), [sections]);
  const orderedKeys = useMemo(() => plan.map((unit) => unit.sectionKey).filter((key, index, all) => all.indexOf(key) === index), [plan]);
  const unitsOf = useCallback((sectionKey: string) => plan.filter((unit) => unit.sectionKey === sectionKey), [plan]);
  const sectionQuestions = useCallback((sectionKey: string) => unitsOf(sectionKey).flatMap((unit) => questions[unit.key] ?? []), [unitsOf, questions]);
  const buildPlan = (): Unit[] =>
    active.flatMap((section) => {
      const parts = section.difficulty === "MIXED" ? splitByDifficulty(section.count, levels) : [{ difficulty: section.difficulty, count: section.count }];
      return parts.map((part, index) => ({ key: `${section.key}:${index}`, sectionKey: section.key, ...part }));
    });
  const sectionDifficultyText = (section: Section) =>
    section.difficulty === "MIXED"
      ? splitByDifficulty(section.count, levels).map((part) => `${part.count} ${levelLabels[part.difficulty].toLowerCase()}`).join(" · ")
      : "";

  // Run each section's jobs one after another (easy first) and poll them; sections run side by side.
  useEffect(() => {
    if (phase !== "generating" || loading || loadedWorkspaceKey.current !== workspaceKey) return;
    let cancelled = false;
    async function advance(sectionKey: string) {
      const unit = unitsOf(sectionKey).find((candidate) => progressRef.current[candidate.key]?.job?.status !== "READY");
      if (!unit) return;
      if ((nextRequestAt.current[unit.key] ?? 0) > Date.now()) return;
      const known = progressRef.current[unit.key]?.job;
      if (!jobIds.current[unit.key]) {
        if (creating.current.has(unit.key) || (createFailures.current[unit.key] ?? 0) >= 3) return;
        creating.current.add(unit.key);
        try {
          jobKeys.current[unit.key] ??= crypto.randomUUID();
          const section = sectionOf(sectionKey);
          const job = await aiQuestionService.createJob(
            {
              materialId,
              subjectId,
              sourceFocus: focus.trim() || undefined,
              learningObjective: `${section?.title ?? ""} của ${title.trim()}`.slice(0, 480),
              questionType: section?.type ?? "SINGLE_CHOICE",
              difficulty: unit.difficulty,
              quantity: unit.count,
              includeExplanation: explain,
              preferFigures,
              defaultPoints: section?.pointsEach,
            },
            jobKeys.current[unit.key],
          );
          if (!cancelled) {
            jobIds.current[unit.key] = job.id;
            setProgress((current) => ({ ...current, [unit.key]: { job, error: "" } }));
            if (job.status === "READY") setQuestions((current) => ({ ...current, [unit.key]: job.questions ?? [] }));
          }
        } catch (cause) {
          if (cancelled) return;
          // Capacity errors wait for another job to finish; permission/validation
          // errors are shown immediately instead of disguised as queueing.
          const capacity = cause instanceof ApiError && (cause.status === 429 || cause.status === 409 && /3 bộ câu hỏi/.test(cause.message));
          if (capacity) nextRequestAt.current[unit.key] = Date.now() + Math.max(4, cause.retryAfterSeconds ?? 8) * 1000;
          createFailures.current[unit.key] = capacity ? 0 : 3;
          setProgress((current) => ({ ...current, [unit.key]: { job: null, error: capacity ? "Đang chờ lượt tạo còn trống…" : message(cause, "Không thể tạo phần này") } }));
        } finally {
          creating.current.delete(unit.key);
        }
        return;
      }
      if (known?.status === "FAILED") return;
      if (polling.current.has(unit.key)) return;
      polling.current.add(unit.key);
      try {
        const job = await aiQuestionService.getJob(jobIds.current[unit.key]);
        if (cancelled) return;
        setProgress((current) => ({ ...current, [unit.key]: { job, error: "" } }));
        if (job.status === "READY") setQuestions((current) => ({ ...current, [unit.key]: job.questions ?? [] }));
      } catch (cause) {
        if (cause instanceof ApiError && cause.status === 429) nextRequestAt.current[unit.key] = Date.now() + Math.max(8, cause.retryAfterSeconds ?? 30) * 1000;
        if (!cancelled) setProgress((current) => ({ ...current, [unit.key]: { job: current[unit.key]?.job ?? null, error: message(cause, "Không đọc được tiến độ") } }));
      } finally {
        polling.current.delete(unit.key);
      }
    }
    const tick = () => void Promise.all(orderedKeys.map((key) => advance(key)));
    tick();
    const timer = window.setInterval(tick, 4000);
    return () => {
      cancelled = true;
      window.clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, plan, loading, workspaceKey]);

  const unitFailed = (unit: Unit) => progress[unit.key]?.job?.status === "FAILED" || (createFailures.current[unit.key] ?? 0) >= 3;
  const allFinished = phase === "generating" && plan.length > 0 && plan.every((unit) => progress[unit.key]?.job?.status === "READY");
  const anyFailed = plan.some(unitFailed);
  useEffect(() => {
    if (allFinished) setPhase("review");
  }, [allFinished]);

  function start() {
    setError("");
    if (!title.trim()) return setError("Hãy nhập tên đề.");
    if (!subject) return setError("Chọn môn học được phân công.");
    if (!material) return setError("Chọn tài liệu nguồn (PDF) đã tải lên thành công.");
    if (!active.length) return setError("Bật ít nhất một phần của đề.");
    if (tooMany) return setError(`Mỗi phần tối đa ${maxPerJob} câu theo cấu hình của trường.`);
    if (totalQuestions > 200 || invalidSections) return setError("Mỗi bộ đề tối đa 200 câu. Số câu và điểm mỗi câu phải lớn hơn 0.");
    const nextPlan = buildPlan();
    if (!nextPlan.length) return setError("Chưa có mức độ khó hợp lệ để tạo đề.");
    jobKeys.current = Object.fromEntries(nextPlan.map((unit) => [unit.key, crypto.randomUUID()]));
    jobIds.current = {};
    createFailures.current = {};
    nextRequestAt.current = {};
    setProgress({});
    setQuestions({});
    setDone(null); setFolder(null);
    setPlan(nextPlan);
    setPhase("generating");
  }

  function newSet() {
    setNewSetOpen(false); setPhase("setup"); setProgress({}); setQuestions({}); setPlan([]); setDone(null); setFolder(null); setError("");
    jobKeys.current = {}; jobIds.current = {}; createFailures.current = {};
    nextRequestAt.current = {};
    setMaterialId(""); setFocus(""); setCustomizing(false);
    if (subject) { applyBlueprint(suggestBlueprint(subjectName)); setTitle(`Đề luyện tập ${subjectName}`); }
  }

  async function retry(unit: Unit) {
    if (busyQuestionIds.current.has(unit.key)) return;
    markBusy(unit.key, true);
    setError("");
    createFailures.current[unit.key] = 0;
    nextRequestAt.current[unit.key] = 0;
    try {
      if (jobIds.current[unit.key]) {
        const job = await aiQuestionService.retryJob(jobIds.current[unit.key]);
        setProgress((current) => ({ ...current, [unit.key]: { job, error: "" } }));
      } else {
        setProgress((current) => ({ ...current, [unit.key]: { job: null, error: "" } }));
      }
    } catch (cause) {
      setError(message(cause, "Không thể thử lại phần này"));
    } finally {
      markBusy(unit.key, false);
    }
  }

  function markBusy(id: string, on: boolean) {
    if (on) busyQuestionIds.current.add(id);
    else busyQuestionIds.current.delete(id);
    setBusyIds((current) => {
      const next = new Set(current);
      if (on) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  async function removeQuestion(q: GeneratedQuestion) {
    if (busyQuestionIds.current.has(q.id) || approvalInFlight.current) return;
    markBusy(q.id, true);
    try {
      await aiQuestionService.reject(q.id);
      setQuestions((current) => Object.fromEntries(Object.entries(current).map(([unitKey, list]) => [unitKey, list.filter((item) => item.id !== q.id)])));
    } catch (cause) {
      setError(message(cause, "Không thể bỏ câu hỏi"));
    } finally {
      markBusy(q.id, false);
    }
  }

  async function regenerate(q: GeneratedQuestion) {
    if (busyQuestionIds.current.has(q.id) || approvalInFlight.current) return;
    markBusy(q.id, true);
    try {
      const next = await aiQuestionService.regenerate(q.id);
      setQuestions((current) => Object.fromEntries(Object.entries(current).map(([unitKey, list]) => [unitKey, list.map((item) => (item.id === q.id ? next : item))])));
    } catch (cause) {
      setError(message(cause, "Không thể tạo lại câu hỏi"));
    } finally {
      markBusy(q.id, false);
    }
  }

  async function approveAll() {
    if (approvalInFlight.current || busyQuestionIds.current.size) return;
    const flat = orderedKeys.flatMap((key) => sectionQuestions(key).map((q) => ({ key, q })));
    if (!flat.length) return setError("Chưa có câu hỏi nào để duyệt.");
    approvalInFlight.current = true;
    setWorking(true);
    setError("");
    try {
      let targetFolder = folder;
      if (!targetFolder) {
        targetFolder = await questionBankService.createFolder({ name: `Đề AI — ${title.trim()}`.slice(0, 80) });
        setFolder(targetFolder);
      }
      const results = await aiQuestionService.approveMany(flat.map((item) => item.q.id), targetFolder.id);
      const figureFailures = await attachFigureImages(results);
      const bankId = new Map(results.map((result) => [result.generatedQuestion.id, result.question.id]));
      const items = flat.flatMap(({ key, q }) => {
        const id = bankId.get(q.id);
        const section = sectionOf(key);
        return id && section ? [{ questionId: id, points: section.pointsEach }] : [];
      });
      if (items.length !== flat.length) throw new Error("Chưa lưu đủ câu hỏi của bộ đề. Hãy thử duyệt lại.");
      setDone({ draft: { title: title.trim(), subjectId, subjectName, minutes: blueprint.minutes, items }, folderName: targetFolder.name, figureFailures });
      setPhase("done");
    } catch (cause) {
      setError(message(cause, "Không thể duyệt bộ đề vào ngân hàng"));
    } finally {
      approvalInFlight.current = false;
      setWorking(false);
    }
  }

  function printSet() {
    if (!done) return;
    savePrintDraft(done.draft);
    router.push("/teacher/question-bank/print");
  }

  function createExam() {
    if (!done) return;
    saveExamSetDraft(done.draft);
    router.push("/teacher/exams/new?fromSet=1");
  }

  if (loading) return <AssessmentShell><LoadingPanel /></AssessmentShell>;
  if (loadError) return <AssessmentShell><ErrorPanel message={loadError} /></AssessmentShell>;

  const reviewCount = orderedKeys.reduce((sum, key) => sum + sectionQuestions(key).length, 0);
  const reviewPoints = orderedKeys.reduce((sum, key) => sum + sectionQuestions(key).length * (sectionOf(key)?.pointsEach ?? 0), 0);
  return (
    <AssessmentShell>
      <div className="space-y-6">
        <PageHeading title="Tạo bộ đề bằng AI" description="Chọn tài liệu, xem lại câu hỏi, rồi dùng bộ đề để in hoặc giao bài kiểm tra." />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <ol aria-label="Các bước tạo bộ đề" className="flex flex-wrap gap-2 sm:gap-4">
            {["Thiết lập đề", "Xem và duyệt", "Sử dụng bộ đề"].map((label, index) => {
              const step = phase === "done" ? 2 : phase === "review" ? 1 : 0;
              return <li key={label} aria-current={step === index ? "step" : undefined} className={`flex items-center gap-2 text-sm font-bold ${step === index ? "text-brand-700" : "text-slate-400"}`}><span className={`grid size-7 place-items-center rounded-full text-xs ${step === index ? "bg-brand-600 text-white" : step > index ? "bg-brand-50 text-brand-700" : "bg-slate-100"}`}>{step > index ? <CheckCircle2 className="size-4" /> : index + 1}</span>{label}</li>;
            })}
          </ol>
          {phase !== "setup" && phase !== "generating" ? <Button variant="outline" size="sm" disabled={working || busyIds.size > 0} onClick={() => setNewSetOpen(true)}>Tạo bộ đề khác</Button> : null}
        </div>
        <ConfirmationDialog open={newSetOpen} title="Tạo bộ đề khác?" confirmLabel="Tạo bộ mới" onClose={() => setNewSetOpen(false)} onConfirm={newSet}><p>Các câu đã tạo vẫn có trong Tiến trình tạo câu hỏi AI. Trang này sẽ chuyển sang cấu hình bộ đề mới.</p></ConfirmationDialog>
        {storageError ? <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Trình duyệt không lưu được trạng thái bộ đề. Hãy giữ trang này mở đến khi hoàn tất.</p> : null}
        {error ? <p role="alert" className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm font-semibold text-rose-700">{error}</p> : null}

        {phase === "setup" ? (
          <form onSubmit={(event) => { event.preventDefault(); start(); }} className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
            <div className="min-w-0 space-y-4">
              <section className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5">
                <div><h2 className="font-bold text-slate-900">Thông tin bộ đề</h2><p className="mt-1 text-sm text-slate-500">Chọn môn bạn giảng dạy và tài liệu phù hợp để tạo câu hỏi.</p></div>
                {!subjects.length ? <p role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Bạn chưa được phân công môn học. Liên hệ quản trị viên để được phân công trước khi tạo đề.</p> : null}
                <div className="grid gap-4 sm:grid-cols-2">
                  <CustomSelect label="Môn học" value={subjectId} options={subjects.map((item) => ({ value: item.id, label: getVietnameseSubjectName(item) }))} placeholder="Chọn môn được phân công" onValueChange={(value) => selectSubject(value)} />
                  <Input label="Tên bộ đề" required value={title} maxLength={80} onChange={(event) => setTitle(event.target.value)} placeholder="Ví dụ: Ôn tập học kỳ I" />
                </div>
                <CustomSelect label="Tài liệu nguồn (PDF)" value={materialId} searchable searchPlaceholder="Tìm tài liệu theo tên..." options={materials.map((item) => ({ value: item.id, label: item.originalName }))} placeholder={materials.length ? "Chọn tài liệu dùng để tạo đề" : "Chưa có tài liệu PDF sẵn sàng"} onValueChange={setMaterialId} />
                {!materials.length ? <p className="text-sm text-slate-500">Tải tài liệu PDF lên <Link className="font-semibold text-brand-700 underline" href="/teacher/materials">Thư viện tài liệu</Link> để bắt đầu.</p> : null}
                {materialMismatch ? <p role="status" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Tài liệu này đang được gán cho môn khác. Hãy kiểm tra nội dung trước khi tạo đề {subjectName}.</p> : null}
                <Textarea label="Nội dung cần ra đề (không bắt buộc)" rows={3} value={focus} maxLength={200} onChange={(event) => setFocus(event.target.value)} placeholder="Ví dụ: Chỉ ra câu hỏi về chương 2, tập trung vào nguyên nhân và kết quả..." />
              </section>
              <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-card">
                <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 p-4 sm:p-5">
                  <div><h2 className="font-bold text-slate-900">Cấu trúc đề{subjectName ? ` ${subjectName}` : ""}</h2><p className="mt-1 text-sm text-slate-500">{subject ? "Đã gợi ý sẵn các phần theo môn học. Bạn có thể dùng ngay hoặc điều chỉnh." : "Chọn môn học để xem cấu trúc gợi ý."}</p></div>
                  <Button variant="outline" size="sm" disabled={!subject} aria-expanded={customizing} onClick={() => setCustomizing((value) => !value)}>{customizing ? "Xong tùy chỉnh" : "Tùy chỉnh cấu trúc"}</Button>
                </div>
                {subject ? <div className="divide-y divide-slate-100">
                  {sections.map((section, index) => <div key={section.key} className={`p-4 sm:p-5 ${!section.enabled ? "bg-slate-50" : ""}`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0"><h3 className="text-sm font-bold text-slate-800">{section.title}</h3><p className="mt-1 text-xs text-slate-500">{section.count} câu · {formatPoints(section.pointsEach)} điểm/câu · <span className="font-semibold text-slate-700">{formatPoints(section.count * section.pointsEach)} điểm</span>{!section.enabled ? " · Không sử dụng" : ""}</p></div>
                      {customizing ? <ToggleSwitch checked={section.enabled} onCheckedChange={(enabled) => setSections((rows) => rows.map((row, i) => i === index ? { ...row, enabled } : row))} aria-label={`Dùng ${section.title}`} /> : <span className="shrink-0 rounded-md bg-brand-50 px-2 py-1 text-xs font-bold text-brand-700">{section.enabled ? `${section.count} câu` : "Đã tắt"}</span>}
                    </div>
                    {customizing ? <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <Input label="Số câu" aria-label={`Số câu ${section.title}`} type="number" min={1} max={maxPerJob} step={1} required disabled={!section.enabled} value={section.count} onChange={(event) => setSections((rows) => rows.map((row, i) => i === index ? { ...row, count: Number(event.target.value) } : row))} />
                      <Input label="Điểm mỗi câu" aria-label={`Điểm mỗi câu ${section.title}`} type="number" min={0.01} max={10} step={0.01} required disabled={!section.enabled} value={section.pointsEach} onChange={(event) => setSections((rows) => rows.map((row, i) => i === index ? { ...row, pointsEach: Number(event.target.value) } : row))} />
                      <CustomSelect label="Độ khó" ariaLabel={`Độ khó ${section.title}`} disabled={!section.enabled} value={section.difficulty} options={[{ value: "MIXED", label: "Phân bổ nhiều mức độ" }, ...levels.map((code) => ({ value: code, label: levelLabels[code] }))]} onValueChange={(value) => setSections((rows) => rows.map((row, i) => i === index ? { ...row, difficulty: value as Section["difficulty"] } : row))} />
                    </div> : null}
                    {section.enabled ? <p className="mt-3 text-xs leading-5 text-slate-500">{section.difficulty === "MIXED" ? sectionDifficultyText(section) : levelLabels[section.difficulty]}</p> : null}
                  </div>)}
                  {customizing ? <div className="px-4 py-3 sm:px-5"><Button variant="ghost" size="sm" onClick={() => applyBlueprint(suggestBlueprint(subjectName))}><RefreshCw className="size-3.5" />Khôi phục cấu trúc gợi ý</Button></div> : null}
                </div> : <div className="p-5 text-sm text-slate-400">Chưa chọn môn học</div>}
                {blueprint.note && subject ? <p className="mx-4 mb-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{blueprint.note}</p> : null}
              </section>
            </div>
            <aside className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 shadow-card sm:p-5 xl:sticky xl:top-20" aria-label="Tóm tắt bộ đề">
              <h2 className="font-bold text-slate-900">Bộ đề của bạn</h2>
              <dl className="space-y-3 text-sm">
                <div className="flex justify-between gap-3"><dt className="text-slate-500">Môn học</dt><dd className="text-right font-semibold text-slate-800">{subjectName || "Chưa chọn"}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-slate-500">Số câu</dt><dd className="font-semibold text-slate-800">{subject ? totalQuestions : "—"}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-slate-500">Tổng điểm</dt><dd className="font-semibold text-slate-800">{subject ? formatPoints(total) : "—"}</dd></div>
                <div className="flex justify-between gap-3"><dt className="text-slate-500">Thời lượng gợi ý</dt><dd className="font-semibold text-slate-800">{subject ? `${blueprint.minutes} phút` : "—"}</dd></div>
              </dl>
              {subject && Math.abs(total - 10) > 0.001 ? <p role="status" className="rounded-lg bg-amber-50 p-2.5 text-xs text-amber-800">Cấu trúc hiện tại có {formatPoints(total)} điểm. Cấu trúc gợi ý có tổng 10 điểm.</p> : null}
              {tooMany || totalQuestions > 200 ? <p role="alert" className="text-xs text-rose-700">Tối đa {maxPerJob} câu mỗi phần và 200 câu mỗi bộ đề.</p> : null}
              <div className="flex items-center justify-between gap-3 border-t border-slate-100 pt-4"><span className="text-sm font-semibold text-slate-700">Kèm lời giải</span><ToggleSwitch checked={explain} onCheckedChange={setExplain} aria-label="Kèm lời giải và hướng dẫn chấm" /></div>
              <div className="flex items-start justify-between gap-3 border-t border-slate-100 pt-4">
                <div><p className="text-sm font-semibold text-slate-700">Ưu tiên hình minh họa</p><p className="mt-1 text-xs leading-5 text-slate-500">Kèm đồ thị, hình học hoặc sơ đồ khi phù hợp với nội dung câu hỏi.</p></div>
                <ToggleSwitch className="shrink-0" checked={preferFigures} onCheckedChange={setPreferFigures} aria-label="Ưu tiên hình minh họa" />
              </div>
              <Button permission="ai_questions.create" type="submit" className="w-full" disabled={!canStart}><Sparkles className="size-4" />Tạo bộ đề</Button>
              <p className="text-xs leading-5 text-slate-500">{!subject ? "Chọn môn học để bắt đầu." : !material ? "Chọn tài liệu PDF trước khi tạo đề." : "Bạn sẽ xem và duyệt câu hỏi trước khi dùng bộ đề. AI có thể cần vài phút để hoàn tất."}</p>
            </aside>
          </form>
        ) : null}

        {phase === "generating" ? (
          <section className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
            <p className="font-bold text-slate-800">AI đang tạo câu hỏi cho bộ đề</p>
            {orderedKeys.map((key) => {
              const section = sectionOf(key);
              const units = unitsOf(key);
              const finished = units.filter((unit) => progress[unit.key]?.job?.status === "READY").length;
              return (
                <div key={key} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <p className="font-semibold text-slate-800">{section?.title}</p>
                    <p className="text-xs font-bold text-slate-500">{finished}/{units.length} đợt</p>
                  </div>
                  <ul className="mt-2 space-y-1.5">
                    {units.map((unit) => {
                      const job = progress[unit.key]?.job;
                      const failed = unitFailed(unit);
                      return (
                        <li key={unit.key} className="flex flex-wrap items-center justify-between gap-3 text-sm">
                          <span className="text-slate-700">
                            {unit.count} câu · {DIFFICULTY_LABELS[unit.difficulty]}
                            <span className="ml-2 text-xs text-slate-500">
                              {failed ? `Lỗi: ${job?.errorCode ?? progress[unit.key]?.error ?? "không rõ"}` : job?.status === "READY" ? "Hoàn tất" : progress[unit.key]?.error || (job ? `Đã xong ${job.completed}/${job.quantity} câu` : "Chờ đến lượt")}
                            </span>
                          </span>
                          {job?.status === "READY" ? <CheckCircle2 className="size-4 text-emerald-600" aria-label="Hoàn tất" /> : failed ? <Button size="sm" variant="outline" disabled={busyIds.has(unit.key)} onClick={() => void retry(unit)}><RefreshCw className="size-4" /> Thử lại</Button> : job ? <LoaderCircle className="size-4 animate-spin text-brand-600" aria-label="Đang tạo" /> : null}
                        </li>
                      );
                    })}
                  </ul>
                </div>
              );
            })}
            {anyFailed ? <p className="flex items-center gap-2 text-sm text-amber-700"><TriangleAlert className="size-4" /> Một phần chưa tạo được. Bấm &ldquo;Thử lại&rdquo; ở phần đó, hoặc quay lại đổi tài liệu.</p> : null}
            <p className="text-xs text-slate-500">Bạn có thể rời trang và mở lại trong cùng tab để tiếp tục theo dõi bộ đề.</p>
            {anyFailed ? <Button variant="outline" onClick={() => setPhase("setup")}>Quay lại cấu hình</Button> : null}
          </section>
        ) : null}

        {phase === "review" ? (
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
              <div><p className="text-sm text-slate-700"><b>{reviewCount}</b> câu đã sẵn sàng · <b>{formatPoints(reviewPoints)}</b> điểm. Xem lại câu hỏi, rồi duyệt cả bộ vào ngân hàng.</p>{reviewCount < totalQuestions ? <p className="mt-1 text-xs text-amber-700">Bộ đề còn {reviewCount}/{totalQuestions} câu sau khi bỏ câu hỏi. Tổng điểm được cập nhật theo các câu còn lại.</p> : null}</div>
              <Button permission="ai_questions.approve" disabled={working || busyIds.size > 0 || !reviewCount} onClick={() => void approveAll()}>
                {working ? <LoaderCircle className="size-4 animate-spin" /> : <CheckCircle2 className="size-4" />} Duyệt cả bộ vào ngân hàng
              </Button>
            </div>
            {orderedKeys.map((key) => {
              const section = sectionOf(key);
              if (!section) return null;
              const list = sectionQuestions(key);
              return (
                <div key={key} className="space-y-3">
                  <h2 className="text-base font-extrabold text-slate-900">{section.title} <span className="text-sm font-semibold text-slate-500">· {list.length}/{section.count} câu · {formatPoints(section.pointsEach)} điểm/câu</span></h2>
                  {list.map((q) => <QuestionCard key={q.id} q={q} section={section} busy={busyIds.has(q.id) || working} onRemove={() => void removeQuestion(q)} onRegenerate={() => void regenerate(q)} />)}
                  {!list.length ? <p className="text-sm text-slate-500">Phần này không còn câu hỏi nào.</p> : null}
                </div>
              );
            })}
          </section>
        ) : null}

        {phase === "done" && done ? (
          <section className="space-y-4 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-5">
            <p className="flex items-center gap-2 text-lg font-extrabold text-emerald-800"><CheckCircle2 className="size-5" /> Đã lưu {done.draft.items.length} câu vào thư mục &ldquo;{done.folderName}&rdquo;</p>
            {done.figureFailures ? <p className="text-sm text-amber-800">{done.figureFailures} câu có hình chưa gắn được ảnh — mở câu đó trong ngân hàng để chèn ảnh.</p> : null}
            <div className="flex flex-wrap gap-3">
              <Button permission="exams.create" onClick={createExam}><ClipboardList className="size-4" /> Tạo bài kiểm tra cho học sinh làm online</Button>
              <Button variant="outline" onClick={printSet}><Printer className="size-4" /> In đề / xuất PDF</Button>
              <Link href="/teacher/question-bank"><Button variant="ghost"><FileText className="size-4" /> Xem trong ngân hàng câu hỏi</Button></Link>
            </div>
          </section>
        ) : null}
      </div>
    </AssessmentShell>
  );
}
