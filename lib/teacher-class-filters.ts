import type { CourseOffering, CourseStatus } from "@/lib/course-offering-api";
import type { TeacherAssignedClass } from "@/types/assessment";
import { getVietnameseSubjectName } from "@/lib/subject-localization";
import { matchesSearchKeyword, normalizeSearchKeyword } from "@/lib/search-keyword";

export const teacherCourseStatusLabels: Record<CourseStatus, string> = {
  DRAFT: "Bản nháp", OPEN: "Đang giảng dạy", CLOSED: "Đã kết thúc", ARCHIVED: "Đã lưu trữ",
};
export const teacherCourseStatusClasses: Record<CourseStatus, string> = {
  DRAFT: "bg-slate-100 text-slate-600", OPEN: "bg-emerald-50 text-emerald-700",
  CLOSED: "bg-amber-50 text-amber-700", ARCHIVED: "bg-slate-100 text-slate-500",
};

export function filterTeacherClasses(classes: TeacherAssignedClass[], courses: CourseOffering[], filters: {
  yearId: string; termId: string; status: string; search: string;
}) {
  return classes.flatMap((schoolClass) => {
    if (filters.yearId && schoolClass.academicYearId !== filters.yearId) return [];
    const assigned = courses.filter((course) => course.primaryClassId === schoolClass.id);
    // All filters must match the same course. A draft in term 2 must not make
    // this class match a search for a draft in term 1.
    const matching = assigned.filter((course) => (!filters.termId || course.termId === filters.termId)
      && (!filters.status || course.status === filters.status));
    const legacySubjects = schoolClass.subjects.filter((subject) => !assigned.some((course) => course.subjectId === subject.id));
    if ((filters.termId || filters.status) && !matching.length) return [];
    const keyword = normalizeSearchKeyword(schoolClass.code, schoolClass.name,
      matching.flatMap((course) => [course.subject?.code, course.subject ? getVietnameseSubjectName(course.subject) : course.displayName,
        course.term?.name, course.academicYear?.name]),
      ...(!filters.termId && !filters.status ? legacySubjects.map((subject) => `${subject.code} ${getVietnameseSubjectName(subject)}`) : []));
    if (!matchesSearchKeyword(keyword, filters.search)) return [];
    return [{ schoolClass, courses: matching, legacySubjects: filters.termId || filters.status ? [] : legacySubjects }];
  });
}
