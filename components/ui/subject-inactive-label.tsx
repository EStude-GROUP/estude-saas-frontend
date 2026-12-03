export function SubjectInactiveLabel({ subject }: { subject?: { isActive?: boolean } | null }) {
  if (subject?.isActive !== false) return null;
  return <span className="inline-flex rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-500">Không hoạt động</span>;
}
