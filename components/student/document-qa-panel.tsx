"use client";

import { ArrowUp, FileText, LoaderCircle, MessageCircleQuestion, PanelRightClose, Quote, SearchX, X } from "lucide-react";
import { Fragment, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/form-control";
import { askWithQueueRetry, documentQaService, QA_HISTORY_PAGE_SIZE } from "@/lib/document-qa-api";
import { MAX_QUESTION_LENGTH, answerParts, checkQuestion, continuesConversation, conversationBreaks, conversationHint, limitSummary, newRequestId, qaErrorMessage } from "@/lib/document-qa-view";
import type { DocumentQaHistoryPagination, DocumentQaKind, DocumentQaLimits, DocumentQaMessage } from "@/types/document-qa";
import type { DocumentQaDraft } from "@/components/student/document-qa-workspace";

interface OutgoingQuestion {
  question: string;
  contextLabel: string;
  startNew: boolean;
}

export function DocumentQaPanel({ kind, documentId, documentName, docked = false, active = true, draft, onClose, sleep, initialQuestion = "" }: {
  kind: DocumentQaKind; documentId: string; documentName?: string; docked?: boolean; active?: boolean;
  draft?: DocumentQaDraft; onClose?: () => void; sleep?: (ms: number) => Promise<void>; initialQuestion?: string;
}) {
  const [messages, setMessages] = useState<DocumentQaMessage[]>([]);
  const [limits, setLimits] = useState<DocumentQaLimits | null>(null);
  const [question, setQuestion] = useState(() => [...initialQuestion].slice(0, MAX_QUESTION_LENGTH).join(""));
  const [contextLabel, setContextLabel] = useState("");
  const [loading, setLoading] = useState(true);
  const [historyError, setHistoryError] = useState("");
  const [loadVersion, setLoadVersion] = useState(0);
  const [pagination, setPagination] = useState<DocumentQaHistoryPagination | null>(null);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [olderError, setOlderError] = useState("");
  const [asking, setAsking] = useState(false);
  const [outgoing, setOutgoing] = useState<OutgoingQuestion | null>(null);
  const [error, setError] = useState("");
  const [queueNotice, setQueueNotice] = useState("");
  const [startNew, setStartNew] = useState(false);
  const pendingRequest = useRef<{ payload: string; id: string } | null>(null);
  const lock = useRef(false);
  const historyRef = useRef<HTMLOListElement>(null);
  const historyController = useRef<AbortController | null>(null);
  const olderLock = useRef(false);
  const prependAnchor = useRef<{ height: number; top: number } | null>(null);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const followLatest = useRef(true);
  const askController = useRef<AbortController | null>(null);
  const requestGeneration = useRef(0);
  const appliedDraft = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!active) return;
    let cancelled = false;
    const controller = new AbortController();
    historyController.current = controller;
    olderLock.current = false; prependAnchor.current = null;
    followLatest.current = true;
    setLoading(true); setHistoryError(""); setPagination(null); setOlderError(""); setLoadingOlder(false);
    void documentQaService.history(kind, documentId, { limit: QA_HISTORY_PAGE_SIZE, offset: 0 }, controller.signal).then((history) => {
      if (cancelled) return;
      setMessages(history.messages); setLimits(history.limits); setPagination(history.pagination ?? null);
    }).catch((cause) => {
      if (!cancelled) setHistoryError(qaErrorMessage(cause).message);
    }).finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; controller.abort(); };
  }, [kind, documentId, active, loadVersion]);

  // Closing or leaving the chat stops retries. Keep the request ID because a
  // lost response does not prove the server failed to save/charge the answer.
  useEffect(() => {
    const generation = requestGeneration;
    return () => {
      generation.current++;
      askController.current?.abort();
      lock.current = false;
    };
  }, [active, kind, documentId]);

  useEffect(() => {
    if (active) return;
    setAsking(false); setQueueNotice("");
    if (outgoing) {
      setQuestion(outgoing.question); setContextLabel(outgoing.contextLabel);
      setOutgoing(null);
    }
  }, [active, outgoing]);

  useEffect(() => {
    if (!draft || draft.version === appliedDraft.current || asking) return;
    appliedDraft.current = draft.version;
    setQuestion([...draft.text].slice(0, MAX_QUESTION_LENGTH).join(""));
    setContextLabel(draft.label);
    fieldRef.current?.focus({ preventScroll: true });
  }, [draft, asking]);

  useLayoutEffect(() => {
    const history = historyRef.current;
    if (!history) return;
    if (prependAnchor.current) {
      const anchor = prependAnchor.current;
      history.scrollTop = anchor.top + history.scrollHeight - anchor.height;
      prependAnchor.current = null;
    } else if (followLatest.current) history.scrollTop = history.scrollHeight;
  }, [messages, active, outgoing, queueNotice]);

  async function loadOlder() {
    const controller = historyController.current;
    if (!active || loading || olderLock.current || !pagination?.hasMore || pagination.nextOffset === null || !controller || controller.signal.aborted) return;
    olderLock.current = true;
    followLatest.current = false;
    setLoadingOlder(true); setOlderError("");
    try {
      const history = await documentQaService.history(kind, documentId, {
        limit: QA_HISTORY_PAGE_SIZE, offset: pagination.nextOffset, before: pagination.before,
      }, controller.signal);
      if (controller.signal.aborted) return;
      const list = historyRef.current;
      if (list && !followLatest.current) prependAnchor.current = { height: list.scrollHeight, top: list.scrollTop };
      setMessages((current) => {
        const ids = new Set(current.map((message) => message.id));
        return [...history.messages.filter((message) => !ids.has(message.id)), ...current];
      });
      setPagination(history.pagination ?? null);
    } catch {
      if (!controller.signal.aborted) setOlderError("Chưa tải được câu hỏi cũ. Bạn hãy thử lại.");
    } finally {
      if (!controller.signal.aborted) { olderLock.current = false; setLoadingOlder(false); }
    }
  }

  const exhausted = limits !== null && limits.remaining <= 0;
  const breaks = conversationBreaks(messages);
  const canStartNew = messages.length > 0 && continuesConversation(messages);

  async function submit() {
    if (!active || loading || historyError || lock.current || exhausted) return;
    const checked = checkQuestion(question);
    if (!checked.ok) { setError(checked.reason); return; }
    lock.current = true; followLatest.current = true;
    setAsking(true); setError(""); setQueueNotice("");
    setOutgoing({ question: checked.question, contextLabel, startNew });
    setQuestion(""); setContextLabel("");
    const generation = ++requestGeneration.current;
    const controller = new AbortController();
    askController.current = controller;
    const payload = JSON.stringify({ kind, documentId, question: checked.question, startNew });
    if (pendingRequest.current?.payload !== payload) pendingRequest.current = { payload, id: newRequestId() };
    const id = pendingRequest.current.id;
    try {
      const result = await askWithQueueRetry(() => documentQaService.ask(kind, documentId, checked.question, id, startNew, controller.signal), {
        onQueued: (notice) => { if (!controller.signal.aborted) setQueueNotice(notice.message); }, sleep, signal: controller.signal,
      });
      if (controller.signal.aborted || generation !== requestGeneration.current) return;
      setMessages((current) => [...current.filter((m) => m.id !== result.message.id), result.message]);
      setLimits(result.limits); setStartNew(false);
      pendingRequest.current = null;
    } catch (cause) {
      if (controller.signal.aborted || generation !== requestGeneration.current) return;
      const { message, limitReached } = qaErrorMessage(cause);
      setError(message);
      setQuestion(checked.question); setContextLabel(contextLabel);
      if (limitReached) void documentQaService.limits().then((next) => { if (!controller.signal.aborted) setLimits(next); }).catch(() => undefined);
    } finally {
      if (generation === requestGeneration.current) {
        lock.current = false; setAsking(false); setOutgoing(null); setQueueNotice("");
      }
    }
  }

  const length = [...question].length;
  const blocked = asking || exhausted || loading || !!historyError;
  return <section aria-label="Hỏi đáp về tài liệu" className={`document-qa select-text ${docked ? "flex min-h-0 flex-1 flex-col" : "rounded-2xl border border-slate-200 bg-white p-5 shadow-card sm:p-6"}`}>
    <header className={`flex shrink-0 items-start justify-between gap-2 ${docked ? "border-b border-slate-100 px-4 py-4" : ""}`}>
      <div className="flex items-center gap-2.5">
        {docked ? <span className="grid size-9 place-items-center rounded-xl bg-blue-50 text-brand-700"><MessageCircleQuestion className="size-5" /></span> : null}
        <div><h2 className={`font-black text-slate-950 ${docked ? "text-base" : "flex items-center gap-2 text-lg"}`}>{!docked ? <MessageCircleQuestion className="size-5 text-brand-600" /> : null}{docked ? "Hỏi AI" : "Hỏi đáp về tài liệu"}</h2>
          <p className="mt-0.5 text-xs text-slate-500">{docked ? "Giải thích theo tài liệu" : "Hỏi về tài liệu và xem nguồn trích để kiểm tra câu trả lời."}</p></div>
      </div>
      {onClose ? <Button variant="ghost" size="sm" className="!size-10 shrink-0 !p-0" aria-label="Đóng khung hỏi AI" onClick={onClose}><X className="size-5 lg:hidden" /><PanelRightClose className="hidden size-5 lg:block" /></Button> : null}
    </header>
    {docked ? <div className="flex shrink-0 items-center gap-2.5 border-b border-slate-100 bg-slate-50/70 px-4 py-3">
      <FileText className="size-4 shrink-0 text-brand-700" /><div className="min-w-0"><p className="text-[10px] font-semibold uppercase tracking-wide text-slate-500">Nguồn đang hỏi</p><p className="break-words text-xs font-bold text-slate-800">{documentName ?? "Tài liệu đang chọn"}</p></div>
    </div> : null}
    <div className={docked ? "flex min-h-0 flex-1 flex-col" : ""}>
      {loading ? <p role="status" className="shrink-0 px-4 pt-4 text-sm text-slate-500">Đang tải lịch sử hỏi đáp…</p> : null}
      {historyError ? <div role="alert" className="m-4 text-sm text-rose-700">{historyError}<Button variant="ghost" size="sm" onClick={() => setLoadVersion((v) => v + 1)}>Tải lại lịch sử</Button></div> : null}
      <ol ref={historyRef} aria-label="Lịch sử hỏi đáp" tabIndex={0} aria-live="polite"
        onScroll={(event) => {
          const history = event.currentTarget;
          followLatest.current = history.scrollHeight - history.scrollTop - history.clientHeight < 80;
          if (history.scrollTop < 80 && !followLatest.current && !olderError) void loadOlder();
        }}
        className={`space-y-4 overflow-y-auto overscroll-contain [scrollbar-gutter:stable] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-300 ${docked ? "min-h-0 flex-1 p-4" : "mt-4 max-h-[min(52dvh,480px)] rounded-lg pr-2"}`}>
        {pagination?.hasMore ? <li className="text-center">
          {olderError ? <p role="alert" className="mb-1 text-xs text-rose-700">{olderError}</p> : null}
          <Button variant="ghost" size="sm" disabled={loadingOlder || loading} onClick={() => void loadOlder()}>
            {loadingOlder ? <><LoaderCircle className="size-3 animate-spin" />Đang tải câu hỏi cũ…</> : olderError ? "Thử tải lại câu hỏi cũ" : "Xem câu hỏi cũ hơn"}
          </Button>
        </li> : null}
        {messages.map((message, index) => <li key={message.id} data-message-id={message.id} className="space-y-3">
          {breaks[index] ? <div role="separator" aria-label="Chủ đề mới" className="flex items-center gap-3 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-400"><span className="h-px flex-1 bg-slate-200" />Chủ đề mới<span className="h-px flex-1 bg-slate-200" /></div> : null}
          <p className="ml-auto w-fit max-w-[94%] whitespace-pre-wrap break-words rounded-2xl rounded-br-sm bg-brand-600 px-3 py-2.5 text-sm leading-6 text-white">{message.question}</p>
          {message.status === "NOT_FOUND"
            ? <div className="flex gap-2 rounded-2xl rounded-tl-sm border border-amber-200 bg-amber-50 p-3 text-sm leading-6 text-amber-900"><SearchX className="mt-1 size-4 shrink-0" /><p>{message.answer} Hãy thử hỏi theo cách khác hoặc hỏi giáo viên.</p></div>
            : <div className="rounded-2xl rounded-tl-sm border border-slate-200 bg-slate-50 p-3 text-sm leading-7 text-slate-800">
              <p className="whitespace-pre-wrap break-words">{answerParts(message.answer, message.citations.length).map((part, i) => <Fragment key={i}>{part.kind === "text" ? part.text : <a href={`#qa-${message.id}-${part.marker}`} onClick={(event) => {
                event.preventDefault();
                const citation = historyRef.current?.querySelector<HTMLElement>(`[id="qa-${message.id}-${part.marker}"]`);
                if (citation) { const details = citation.closest("details"); if (details) details.open = true; citation.scrollIntoView({ block: "nearest" }); }
              }} className="mx-0.5 inline-block rounded bg-blue-100 px-1.5 text-xs font-black text-brand-800 no-underline" aria-label={`Nguồn ${part.marker}`}>{part.marker}</a>}</Fragment>)}</p>
              <details className="mt-3 border-t border-slate-200 pt-2" open={!docked}>
                <summary className="cursor-pointer text-xs font-bold text-brand-700">Nguồn trích · {message.citations.length} đoạn</summary>
                <ul className="mt-2 space-y-3">{message.citations.map((c) => <li id={`qa-${message.id}-${c.marker}`} key={c.marker} className="flex gap-2 text-xs leading-5 text-slate-600">
                  <span className="mt-0.5 grid size-5 shrink-0 place-items-center rounded bg-blue-100 font-black text-brand-800">{c.marker}</span>
                  <span className="min-w-0 break-words"><span className="font-bold text-slate-700">{c.documentName} · trang {c.page}</span><span className="mt-1 flex gap-1 italic"><Quote className="mt-1 size-3 shrink-0" />{c.excerpt}</span></span>
                </li>)}</ul>
              </details>
            </div>}
        </li>)}
        {outgoing ? <li className="space-y-3" aria-label="Câu hỏi đang gửi">
          {outgoing.startNew && messages.length > 0 ? <div role="separator" aria-label="Chủ đề mới" className="flex items-center gap-3 py-1 text-[10px] font-bold uppercase tracking-wide text-slate-400"><span className="h-px flex-1 bg-slate-200" />Chủ đề mới<span className="h-px flex-1 bg-slate-200" /></div> : null}
          <p className="ml-auto w-fit max-w-[94%] whitespace-pre-wrap break-words rounded-2xl rounded-br-sm bg-brand-600 px-3 py-2.5 text-sm leading-6 text-white">{outgoing.question}</p>
          <div role="status" className="flex items-start gap-2 rounded-2xl rounded-tl-sm border border-slate-200 bg-slate-50 p-3 text-sm leading-6 text-slate-600">
            <LoaderCircle className="mt-1 size-4 shrink-0 animate-spin" />
            <p>{queueNotice || "Đang tìm câu trả lời trong tài liệu…"}{queueNotice ? <span className="mt-1 block text-xs">Bạn không cần gửi lại câu hỏi và không bị tính thêm lượt hỏi.</span> : null}</p>
          </div>
        </li> : null}
        {!loading && !historyError && !messages.length && !outgoing ? <li className="py-6 text-center text-sm leading-6 text-slate-500"><MessageCircleQuestion className="mx-auto mb-3 size-8 text-brand-500" />Chưa có câu hỏi nào. Bạn có thể hỏi về kiến thức hoặc ví dụ trong tài liệu.</li> : null}
      </ol>
    </div>
    <form className={`shrink-0 ${docked ? "border-t border-slate-100 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))]" : "mt-4"}`} onSubmit={(event) => { event.preventDefault(); void submit(); }}>
      {error ? <p role="alert" className="mb-2 rounded-lg bg-rose-50 p-2 text-xs font-semibold text-rose-700">{error}</p> : null}
      {contextLabel ? <div className="mb-2 flex items-center justify-between gap-2 rounded-lg bg-blue-50 px-2 py-1 text-xs text-brand-700"><span className="min-w-0 truncate">Đang hỏi: {contextLabel}</span><Button variant="plain" aria-label="Bỏ nội dung được chọn" className="grid size-8 shrink-0 place-items-center" onClick={() => setContextLabel("")}><X className="size-3" /></Button></div> : null}
      <div className={docked ? "flex items-end gap-2 rounded-xl border border-slate-200 bg-white p-2 focus-within:border-brand-400 focus-within:ring-2 focus-within:ring-blue-100" : ""}>
        <Textarea ref={fieldRef} aria-label="Câu hỏi về tài liệu" value={question} maxLength={MAX_QUESTION_LENGTH} rows={docked ? 2 : 3} disabled={blocked}
          className={docked ? "!min-h-16 !w-auto min-w-0 flex-1 !resize-none !border-0 !bg-transparent !p-1 !text-base !shadow-none !ring-0 lg:!text-sm" : undefined}
          onChange={(event) => setQuestion(event.target.value)}
          onKeyDown={(event) => { if ((event.ctrlKey || event.metaKey) && event.key === "Enter") { event.preventDefault(); void submit(); } }}
          placeholder={asking ? "Đang chờ AI trả lời…" : exhausted ? "Bạn đã dùng hết lượt hỏi hôm nay." : docked ? "Bạn muốn hiểu thêm điều gì?" : "Ví dụ: Định nghĩa đạo hàm trong tài liệu là gì?"} />
        {docked ? <Button type="submit" aria-label="Hỏi" className="!size-9 shrink-0 !p-0" disabled={blocked || length < 3}>{asking ? <LoaderCircle className="size-4 animate-spin" /> : <ArrowUp className="size-4" />}</Button> : null}
      </div>
      {conversationHint(messages, startNew) ? <p className="mt-2 text-[11px] leading-5 text-slate-500">{conversationHint(messages, startNew)}</p> : null}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
        <span role="status" className={`text-[11px] ${exhausted ? "text-amber-700" : "text-slate-500"}`}>{limits ? limitSummary(limits) : `${length}/${MAX_QUESTION_LENGTH} · Ctrl+Enter để gửi`}</span>
        <div className="flex items-center gap-2">
          {canStartNew ? <Button type="button" variant="plain" className="min-h-8 text-xs font-bold text-brand-700" aria-pressed={startNew} disabled={blocked} onClick={() => setStartNew((current) => !current)}>{startNew ? "Tiếp tục chủ đề cũ" : "Chủ đề mới"}</Button> : null}
          {!docked ? <Button type="submit" disabled={blocked || length < 3}>{asking ? <LoaderCircle className="size-4 animate-spin" /> : <MessageCircleQuestion className="size-4" />} Hỏi</Button> : null}
        </div>
      </div>
    </form>
  </section>;
}
