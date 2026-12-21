const sourceMimes = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);

export function isAiQuestionDocument(material: { mimeType: string; originalName: string }): boolean {
  return sourceMimes.has(material.mimeType);
}

export function aiDocumentFailureMessage(code: string | null | undefined): string | undefined {
  const messages: Record<string, string> = {
    DOCUMENT_UNSUPPORTED: "Hãy dùng tài liệu PDF, Word (.doc, .docx) hoặc PowerPoint (.ppt, .pptx).",
    DOCUMENT_UNREADABLE: "Không đọc được tài liệu. Hãy kiểm tra file và bỏ mật khẩu trước khi tải lên.",
    DOCUMENT_SIZE_LIMIT: "Tài liệu hoặc bản chuyển đổi vượt giới hạn 10 MiB. Hãy chia thành tài liệu nhỏ hơn.",
    DOCUMENT_NO_TEXT: "Tài liệu không có văn bản đọc được. Hãy dùng bản có thể chọn hoặc sao chép chữ.",
    DOCUMENT_PAGE_LIMIT: "Tài liệu vượt giới hạn 100 trang hoặc slide. Hãy chia thành tài liệu nhỏ hơn.",
    DOCUMENT_TEXT_LIMIT: "Tài liệu có quá nhiều nội dung. Hãy chia thành tài liệu nhỏ hơn.",
    DOCUMENT_CHUNK_LIMIT: "Tài liệu có quá nhiều nội dung. Hãy chia thành tài liệu nhỏ hơn.",
    DOCUMENT_LAYOUT_LIMIT: "Không đọc được bố cục tài liệu trong giới hạn cho phép. Hãy thử chia nhỏ tài liệu.",
    DOCUMENT_CONVERTER_UNAVAILABLE: "Máy chủ chưa sẵn sàng đọc Word và PowerPoint. Hãy liên hệ quản trị viên.",
  };
  return code ? messages[code] : undefined;
}
