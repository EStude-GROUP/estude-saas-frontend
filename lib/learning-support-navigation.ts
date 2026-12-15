/** A course already identifies its class, subject, term and teaching group. */
export function learningSupportScopeHref(scope: {
  classId: string;
  subjectId: string;
  courseOfferingId?: string | null;
}): string {
  return scope.courseOfferingId
    ? `/teacher/learning-support/${encodeURIComponent(scope.courseOfferingId)}`
    : `/teacher/learning-support/${encodeURIComponent(scope.classId)}/${encodeURIComponent(scope.subjectId)}`;
}
