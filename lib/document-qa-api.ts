import { ApiError, authenticatedRequest } from "@/lib/auth-api";
import type { DocumentQaHistory, DocumentQaKind, DocumentQaLimits, DocumentQaResult } from "@/types/document-qa";
import { QA_QUEUE_CODE } from "@/lib/document-qa-view";

export const QA_HISTORY_PAGE_SIZE = 20;

export const documentQaService = {
  limits: () => authenticatedRequest<DocumentQaLimits>("/study-qa/limits", { cache: "no-store" }),
  history: (kind: DocumentQaKind, id: string, page: { limit?: number; offset?: number; before?: string } = {}, signal?: AbortSignal) => {
    const query = new URLSearchParams({ limit: String(page.limit ?? QA_HISTORY_PAGE_SIZE), offset: String(page.offset ?? 0) });
    if (page.before) query.set("before", page.before);
    return authenticatedRequest<DocumentQaHistory>(`/study-qa/documents/${kind}/${encodeURIComponent(id)}/messages?${query}`, { cache: "no-store", signal });
  },
  ask: (kind: DocumentQaKind, id: string, question: string, clientRequestId: string, newConversation = false, signal?: AbortSignal) =>
    authenticatedRequest<DocumentQaResult>(`/study-qa/documents/${kind}/${encodeURIComponent(id)}/ask`, {
      method: "POST",
      body: JSON.stringify({ question, clientRequestId, newConversation }),
      signal,
    }),
};

export interface AskRetryOptions {
  maxQueueRetries?: number;
  sleep?: (ms: number) => Promise<void>;
  onQueued?: (notice: { message: string; waitSeconds: number; attempt: number }) => void;
  signal?: AbortSignal;
}

/**
 * Asks, and when the school's AI line is full waits and asks again with the
 * SAME request id. The server stores the answer by that id and gives a failed
 * attempt back, so a retry can never spend a second question.
 */
export async function askWithQueueRetry(
  ask: () => Promise<DocumentQaResult>,
  options: AskRetryOptions = {},
): Promise<DocumentQaResult> {
  const max = options.maxQueueRetries ?? 6;
  for (let attempt = 0; ; attempt++) {
    options.signal?.throwIfAborted();
    try {
      return await ask();
    } catch (cause) {
      options.signal?.throwIfAborted();
      const queued = cause instanceof ApiError && cause.status === 429 && cause.code === QA_QUEUE_CODE;
      if (!queued || attempt >= max) throw cause;
      const waitSeconds = Math.min(60, Math.max(3, cause.retryAfterSeconds ?? 10));
      options.onQueued?.({ message: "Study Coach đang bận. Bạn hãy chờ một chút nhé.", waitSeconds, attempt: attempt + 1 });
      await waitForQueue(waitSeconds * 1000, options.sleep, options.signal);
    }
  }
}

function waitForQueue(ms: number, sleep?: (ms: number) => Promise<void>, signal?: AbortSignal): Promise<void> {
  signal?.throwIfAborted();
  return new Promise((resolve, reject) => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const cleanup = () => { clearTimeout(timer); signal?.removeEventListener("abort", aborted); };
    const aborted = () => { cleanup(); reject(signal?.reason); };
    const done = () => { cleanup(); resolve(); };
    signal?.addEventListener("abort", aborted, { once: true });
    if (sleep) sleep(ms).then(done, (error) => { cleanup(); reject(error); });
    else timer = setTimeout(done, ms);
  });
}
