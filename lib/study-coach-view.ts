import { ApiError } from "@/lib/auth-api";
import type {
  ConceptMasteryState,
  InsightActionType,
  KnowledgeConceptRelationType,
  StudyCoachMaterialLifecycle,
} from "@/types/study-coach";

export const materialLifecycleLabels: Record<StudyCoachMaterialLifecycle, string> = {
  UPLOAD_PENDING: "Đang chờ tải lên",
  READY_TO_PROCESS: "Đã tải lên · Chờ chuẩn bị nội dung",
  PROCESSING: "Đang chuẩn bị nội dung học tập…",
  CANCELLED: "Đã hủy xử lý",
  READY: "Sẵn sàng học",
  FAILED: "Chưa chuẩn bị được nội dung học tập",
  UNAVAILABLE: "Tài liệu tạm thời không khả dụng",
};

export const materialLifecycleTones: Record<StudyCoachMaterialLifecycle, string> = {
  UPLOAD_PENDING: "border-slate-200 bg-slate-50 text-slate-700",
  READY_TO_PROCESS: "border-blue-200 bg-blue-50 text-brand-700",
  PROCESSING: "border-amber-200 bg-amber-50 text-amber-800",
  CANCELLED: "border-slate-300 bg-slate-100 text-slate-700",
  READY: "border-emerald-200 bg-emerald-50 text-emerald-700",
  FAILED: "border-rose-200 bg-rose-50 text-rose-700",
  UNAVAILABLE: "border-slate-200 bg-slate-100 text-slate-600",
};

export const relationLabels: Record<KnowledgeConceptRelationType, string> = {
  PREREQUISITE: "là kiến thức nền cho",
  PART_OF: "là một phần của",
  RELATED_TO: "liên quan đến",
  CAUSES: "dẫn đến",
  CONTRASTS: "đối chiếu với",
};

export const conceptImportanceLabels = {
  CORE: "Kiến thức trọng tâm",
  SUPPORTING: "Kiến thức bổ trợ",
} as const;

const publicFailureLabels: Record<string, string> = {
  AI_QUOTA_EXCEEDED: "Hạn mức AI của trường chưa đủ để tạo thêm nội dung. Vui lòng liên hệ nhà trường; bộ hiện có vẫn học được.",
  STUDY_NO_NEW_CONTENT: "Chưa tìm được nội dung mới đủ khác biệt từ tài liệu. Bạn có thể tiếp tục ôn bộ hiện có.",
  EMPTY_DOCUMENT: "Chưa tìm thấy chữ trong tài liệu. Bạn hãy chọn PDF có thể đọc được nội dung.",
  DOCUMENT_TOO_LARGE: "Nội dung tài liệu vượt giới hạn xử lý hiện tại.",
  INVALID_PDF: "Tệp PDF không hợp lệ hoặc không thể đọc.",
  INVALID_DOCUMENT: "Tệp PDF không hợp lệ, bị thiếu hoặc không thể đọc.",
  UNSUPPORTED_FILE_TYPE: "Định dạng tài liệu này chưa được hỗ trợ.",
  MISSING_SUBJECT: "Môn học của tài liệu không còn khả dụng.",
  AI_TIMEOUT: "Study Coach trả lời chậm hơn thường lệ. Bạn hãy thử lại sau.",
  AI_UNAVAILABLE: "Study Coach đang gặp sự cố. Bạn hãy thử lại sau.",
  AI_RATE_LIMIT: "Study Coach đang bận. Nội dung sẽ được thử chuẩn bị lại.",
  AI_CONFIGURATION_ERROR: "Tính năng AI chưa sẵn sàng. Bạn hãy nhờ thầy cô hỗ trợ.",
  AI_REQUEST_INVALID: "Study Coach chưa đọc được tài liệu này. Bạn hãy thử lại sau.",
  TEMPORARY_PROVIDER_ERROR: "Study Coach đang gặp sự cố. Bạn hãy thử lại sau.",
  TRANSIENT_STORAGE_ERROR: "Chưa thể đọc tài liệu từ kho lưu trữ.",
  STORAGE_CONFIGURATION_ERROR: "Chưa mở được tài liệu. Bạn hãy nhờ thầy cô hỗ trợ.",
  INVALID_AI_OUTPUT: "Chưa chuẩn bị được nội dung học tập. Bạn có thể thử lại.",
  SOURCE_REFERENCE_INVALID: "Chưa đối chiếu được nội dung với tài liệu gốc. Bạn có thể thử chuẩn bị lại.",
  PERSISTENCE_ERROR: "Chưa thể lưu trọn vẹn nội dung học tập.",
  RETRY_LIMIT_EXCEEDED: "Study Coach đã thử lại nhưng chưa hoàn tất. Bạn có thể bấm thử lại.",
  USER_CANCELLED: "Bạn đã hủy lần xử lý này. Có thể bắt đầu xử lý lại khi cần.",
};

export function publicFailureMessage(code: string | null): string | null {
  if (!code) return null;
  const aliases: Record<string, string> = {
    AI_HTTP_400: "AI_REQUEST_INVALID", AI_HTTP_401: "AI_CONFIGURATION_ERROR", AI_HTTP_403: "AI_CONFIGURATION_ERROR", AI_HTTP_404: "AI_CONFIGURATION_ERROR",
    AI_HTTP_429: "AI_RATE_LIMIT", AI_NETWORK_ERROR: "TEMPORARY_PROVIDER_ERROR", AI_NOT_CONFIGURED: "AI_CONFIGURATION_ERROR", AI_MODEL_CHANGED: "AI_CONFIGURATION_ERROR",
    AI_INVALID_OUTPUT: "INVALID_AI_OUTPUT", PDF_INVALID: "INVALID_DOCUMENT", PDF_UNREADABLE: "INVALID_DOCUMENT", PDF_NO_TEXT: "EMPTY_DOCUMENT",
    PDF_PAGE_LIMIT: "DOCUMENT_TOO_LARGE", PDF_TEXT_LIMIT: "DOCUMENT_TOO_LARGE", PDF_CHUNK_LIMIT: "DOCUMENT_TOO_LARGE",
    STUDY_LEASE_EXPIRED: "RETRY_LIMIT_EXCEEDED",
  };
  return publicFailureLabels[aliases[code] ?? code] ?? (code.startsWith("AI_HTTP_5") ? publicFailureLabels.TEMPORARY_PROVIDER_ERROR : "Chưa chuẩn bị xong nội dung học tập. Bạn có thể thử lại.");
}

export function formatFileSize(size: number): string {
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(1)} MB`;
}

export const masteryLabels: Record<ConceptMasteryState, string> = {
  STRONG: "Nắm rất vững",
  PROFICIENT: "Nắm vững",
  DEVELOPING: "Đang củng cố",
  NEEDS_SUPPORT: "Cần ôn lại",
  NEW: "Chưa đủ thông tin đánh giá",
};

export const masteryTones: Record<ConceptMasteryState, string> = {
  STRONG: "border-emerald-200 bg-emerald-50 text-emerald-700",
  PROFICIENT: "border-blue-200 bg-blue-50 text-brand-700",
  DEVELOPING: "border-amber-200 bg-amber-50 text-amber-700",
  NEEDS_SUPPORT: "border-rose-200 bg-rose-50 text-rose-700",
  NEW: "border-slate-200 bg-slate-50 text-slate-600",
};

export const difficultyLabels = {
  EASY: "Dễ",
  MEDIUM: "Trung bình",
  HARD: "Thử thách",
} as const;

export const actionLabels: Record<InsightActionType, string> = {
  LEARN: "Xem lại kiến thức",
  PRACTICE: "Làm bài luyện",
  REVIEW: "Ôn thẻ ghi nhớ",
  CHALLENGE: "Làm bài nâng cao",
};

export function actionHref(action: InsightActionType, documentId?: string): string {
  if (documentId) {
    const materialPath = `/student/study-coach/materials/${encodeURIComponent(documentId)}`;
    if (action === "LEARN") return `${materialPath}/knowledge-map`;
    if (action === "REVIEW") return `${materialPath}/flashcards`;
    return `${materialPath}/quiz`;
  }
  const path = action === "REVIEW"
    ? "/student/review/flashcards"
    : action === "LEARN"
      ? "/student/study-coach/mastery"
      : "/student/review/quiz";
  return path;
}

export function studentError(cause: unknown, fallback: string): string {
  if (!(cause instanceof ApiError)) return fallback;
  if (cause.status === 401) return "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.";
  if (cause.status === 0) return "Chưa kết nối được mạng. Bạn hãy kiểm tra mạng rồi thử lại.";
  if (cause.status === 403) return "Bạn chưa được phép xem nội dung này. Hãy nhờ thầy cô hỗ trợ.";
  if (cause.status === 404) return "Chưa mở được nội dung này. Bạn hãy quay lại danh sách hoặc nhờ thầy cô hỗ trợ.";
  if (cause.status === 409) return "Nội dung vừa được cập nhật. Bạn hãy tải lại trang.";
  if (cause.status === 413) return "Có quá nhiều nội dung trong lần này. Bạn hãy chọn ít nội dung hơn.";
  if (cause.status === 429) return "Bạn thao tác quá nhanh. Vui lòng thử lại sau.";
  if (cause.status >= 500) return "Study Coach tạm thời chưa phản hồi. Vui lòng thử lại sau.";
  return cause.code && (publicFailureLabels[cause.code] || cause.code.startsWith("AI_")) ? publicFailureMessage(cause.code) ?? fallback : fallback;
}

export function materialError(cause: unknown, fallback: string): string {
  if (cause instanceof ApiError) {
    if (cause.status === 403 && /hết hạn/i.test(cause.message)) return "Lượt tải tệp đã hết hạn. Bạn hãy tải lại tài liệu.";
    if (cause.status === 404) return "Không tìm thấy tài liệu.";
    if (cause.status === 409) return "Nội dung học tập đang được chuẩn bị. Bạn hãy quay lại sau.";
    if (cause.status === 413) return "PDF được tải lên tối đa 10 MB. Bạn hãy chọn tệp nhỏ hơn.";
  }
  return studentError(cause, fallback);
}

export function knowledgeMapError(cause: unknown): string {
  if (cause instanceof ApiError) {
    if (cause.status === 404) return "Không tìm thấy tài liệu.";
    if (cause.status === 409) return "Bản đồ kiến thức đang được chuẩn bị.";
    if (cause.status === 503) return "Không thể tải bản đồ kiến thức lúc này. Vui lòng thử lại sau.";
  }
  return studentError(cause, "Không thể tải bản đồ kiến thức lúc này.");
}

export function isInsightDisabled(cause: unknown): boolean {
  return cause instanceof ApiError && cause.status === 503 && /not enabled|chưa.*bật/i.test(cause.message);
}
