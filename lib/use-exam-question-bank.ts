"use client";

import { useEffect, useState } from "react";
import { questionBankService } from "@/lib/assessment-api";
import type { Question, QuestionFolder } from "@/types/assessment";

export function useExamQuestionBank(enabled: boolean, revision: number) {
  const [questions, setQuestions] = useState<Question[]>([]);
  const [folders, setFolders] = useState<QuestionFolder[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    setLoading(true);
    setError("");
    // Load the same teacher-owned bank as the bank page. Subject eligibility
    // belongs to the picker; changing subjects must not race separate requests.
    void Promise.all([questionBankService.getQuestions(), questionBankService.getFolders()])
      .then(([loadedQuestions, loadedFolders]) => {
        if (!active) return;
        setQuestions(loadedQuestions);
        setFolders(loadedFolders);
      })
      .catch((cause: unknown) => {
        if (!active) return;
        setQuestions([]);
        setFolders([]);
        setError(cause instanceof Error ? cause.message : "Không thể tải ngân hàng câu hỏi");
      })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [enabled, revision]);

  return { questions, folders, loading, error };
}
