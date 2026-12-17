"use client";

import {
  BrainCircuit,
  LoaderCircle,
  Save,
  SlidersHorizontal,
} from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/form-control";
import { useActionNotification } from "@/components/ui/action-notification";
import { aiQuestionSettingsService } from "@/lib/assessment-api";
import type { Difficulty, DifficultyLevelDefinition } from "@/types/assessment";



const builtInLevels: DifficultyLevelDefinition[] = [
  {
    code: "EASY",
    label: "Dễ",
    description:
      "Kiểm tra khả năng ghi nhớ, nhận biết và hiểu trực tiếp kiến thức trong tài liệu.",
  },
  {
    code: "MEDIUM",
    label: "Trung bình",
    description:
      "Yêu cầu áp dụng kiến thức hoặc liên kết hai ý có liên quan trong tài liệu.",
  },
  {
    code: "HARD",
    label: "Khó",
    description:
      "Yêu cầu phân tích, so sánh hoặc suy luận từ nhiều thông tin trong tài liệu.",
  },
  {
    code: "VERY_HARD",
    label: "Rất khó",
    description:
      "Yêu cầu tổng hợp nhiều phần, đánh giá tình huống và tránh các phương án nhiễu tinh vi.",
  },
];

export function AiDifficultySettingsPanel() {
  const { notify } = useActionNotification();
  const [levels, setLevels] = useState<DifficultyLevelDefinition[]>(
    builtInLevels.slice(0, 3),
  );
  const [fourthLevel, setFourthLevel] = useState(builtInLevels[3]);
  const [maxQuestionsPerGeneration, setMaxQuestionsPerGeneration] =
    useState(200);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    aiQuestionSettingsService
      .getSystem()
      .then((result) => {
        setLevels(result.levels);
        setFourthLevel(result.levels.find((level) => level.code === "VERY_HARD") ?? builtInLevels[3]);
        setMaxQuestionsPerGeneration(result.maxQuestionsPerGeneration);
      })
      .catch((cause) =>
        setError(
          cause instanceof Error
            ? cause.message
            : "Không thể tải cấu hình độ khó",
        ),
      )
      .finally(() => setLoading(false));
  }, []);

  function changeLevelCount(count: 3 | 4) {
    setLevels((current) =>
      count === 3
        ? current.filter((item) => item.code !== "VERY_HARD")
        : builtInLevels.map(
            (fallback) =>
              current.find((item) => item.code === fallback.code) ?? (fallback.code === "VERY_HARD" ? fourthLevel : fallback),
          ),
    );
  }

  function updateLevel(
    code: Difficulty,
    patch: Partial<DifficultyLevelDefinition>,
  ) {
    if (code === "VERY_HARD") setFourthLevel((current) => ({ ...current, ...patch }));
    setLevels((current) =>
      current.map((item) =>
        item.code === code ? { ...item, ...patch } : item,
      ),
    );
  }

  async function save() {
    setSaving(true);
    setError("");
    try {
      const result = await aiQuestionSettingsService.updateSystem(
        levels,
        maxQuestionsPerGeneration,
      );
      setLevels(result.levels);
      setMaxQuestionsPerGeneration(result.maxQuestionsPerGeneration);
      notify("Đã lưu bộ độ khó mặc định cho câu hỏi AI", {
        key: "ai-difficulty-system-saved",
      });
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Không thể lưu cấu hình độ khó",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <form
      className="mx-auto w-full max-w-6xl space-y-4 pb-6"
      onSubmit={(event) => {
        event.preventDefault();
        if (!loading && !saving) void save();
      }}
    >
      <section className="overflow-hidden rounded-lg border border-slate-200 bg-white shadow-card">
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 p-4 sm:px-5">
          <div className="flex min-w-0 items-center gap-3">
            <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-brand-50 text-brand-600">
              <BrainCircuit className="size-5" />
            </span>
            <div>
              <h2 className="text-sm font-bold text-slate-900">Bộ phân loại mặc định</h2>
              <p className="mt-1 text-[13px] leading-5 text-slate-500">
                Thiết lập tên và tiêu chí để AI tạo câu hỏi theo từng mức độ.
              </p>
            </div>
          </div>
          <Button
            type="submit"
            permission="ai_settings.update"
            disabled={saving || loading}
            className="w-full shrink-0 sm:w-auto"
          >
            {saving ? <LoaderCircle className="size-4 animate-spin" /> : <Save className="size-4" />}
            {saving ? "Đang lưu..." : "Lưu cấu hình"}
          </Button>
        </header>
        <fieldset disabled={loading || saving} className="grid min-w-0 gap-5 p-4 sm:px-5 md:grid-cols-[minmax(0,1fr)_280px] md:items-start">
          <div>
            <p className="flex items-center gap-2 text-sm font-bold text-slate-700">
              <SlidersHorizontal className="size-4 text-brand-600" /> Số mức độ
            </p>
            <div role="group" aria-label="Số mức độ khó" className="mt-2 inline-flex gap-1 rounded-lg bg-slate-100 p-1">
              {([3, 4] as const).map((count) => (
                <Button
                  variant="plain"
                  key={count}
                  type="button"
                  aria-pressed={levels.length === count}
                  onClick={() => changeLevelCount(count)}
                  className={`inline-flex h-9 items-center justify-center rounded-md px-5 text-[13px] font-bold transition ${levels.length === count ? "bg-brand-600 text-white shadow-sm" : "text-slate-500 hover:bg-white hover:text-slate-800"}`}
                >
                  {count} mức
                </Button>
              ))}
            </div>
          </div>
          <Input
            label="Số câu tối đa mỗi lần tạo"
            type="number"
            min="1"
            max="200"
            required
            hint="Từ 1 đến 200 câu cho mỗi yêu cầu."
            value={maxQuestionsPerGeneration}
            onChange={(event) => setMaxQuestionsPerGeneration(Number(event.target.value))}
          />
        </fieldset>
      </section>

      {error ? (
        <p role="alert" className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">{error}</p>
      ) : null}

      {loading ? (
        <div role="status" className="flex min-h-48 items-center justify-center gap-2 rounded-lg border border-slate-200 bg-white text-sm text-slate-500">
          <LoaderCircle className="size-5 animate-spin text-brand-600" /> Đang tải cấu hình...
        </div>
      ) : (
        <fieldset disabled={saving} aria-label="Tiêu chí các mức độ khó" className="grid min-w-0 gap-4 xl:grid-cols-2">
          {levels.map((level, index) => (
            <section key={level.code} aria-labelledby={`difficulty-${level.code}`} className="min-w-0 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-card">
              <header className="border-b border-slate-100 bg-slate-50/60 px-4 py-3">
                <h3 id={`difficulty-${level.code}`} className="flex items-center gap-2 text-[13px] font-bold text-slate-700">
                  <span className="grid size-6 place-items-center rounded-md bg-brand-50 text-xs tabular-nums text-brand-700">{index + 1}</span>
                  Mức độ {index + 1}
                </h3>
              </header>
              <div className="space-y-4 p-4">
                <Input
                  label="Tên mức độ"
                  value={level.label}
                  onChange={(event) => updateLevel(level.code, { label: event.target.value })}
                  maxLength={60}
                />
                <div>
                  <Textarea
                    label="Tiêu chí phân loại"
                    value={level.description}
                    onChange={(event) => updateLevel(level.code, { description: event.target.value })}
                    maxLength={600}
                    rows={5}
                    className="min-h-36 leading-6"
                  />
                  <p className="mt-1.5 text-right text-xs tabular-nums text-slate-400">{level.description.length}/600 ký tự</p>
                </div>
              </div>
            </section>
          ))}
        </fieldset>
      )}
    </form>
  );
}
