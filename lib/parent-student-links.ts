import { authenticatedRequest } from "@/lib/auth-api";
import type { User } from "@/types/auth";
import type { ParentStudentLink, ParentStudentLinksPage } from "@/types/users";

export type ParentLinkStatuses = Record<string, ParentStudentLink["status"]>;

export function isExistingParentLink(status: ParentStudentLink["status"] | undefined) {
  return status === "ACTIVE" || status === "PENDING";
}

export async function loadParentLinkStatuses(parent: Pick<User, "id" | "accountName">): Promise<ParentLinkStatuses> {
  const statuses: ParentLinkStatuses = {};
  // Search narrows the existing paginated API; exact IDs below distinguish
  // parents with similar account names. Do not use the table's current filters.
  for (let page = 1; ; page++) {
    const params = new URLSearchParams({ search: parent.accountName, page: String(page), limit: "100" });
    const result = await authenticatedRequest<ParentStudentLinksPage>(`/users/parent-student-links?${params}`);
    for (const link of result.items) {
      if (link.parent.id === parent.id) statuses[link.student.id] = link.status;
    }
    if (page >= result.meta.totalPages) return statuses;
  }
}
