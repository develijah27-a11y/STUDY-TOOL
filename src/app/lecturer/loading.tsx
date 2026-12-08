export default function LecturerLoading() {
  return (
    <div className="p-4 sm:p-6 lg:p-8 max-w-6xl mx-auto space-y-5 animate-pulse">
      <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
        <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
        <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
        <div className="h-24 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
      </div>
      <div className="h-72 rounded-2xl bg-slate-200/70 dark:bg-slate-800/60" />
    </div>
  );
}
