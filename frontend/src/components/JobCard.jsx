import { Link } from 'react-router-dom';
import { Calendar, MapPin, Users, ChevronRight, Star } from 'lucide-react';
import { formatDate, daysLeft } from '../lib/format';

export function DeadlineBadge({ lastDate }) {
  if (!lastDate) return <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">No last date</span>;
  const d = daysLeft(lastDate);
  if (d < 0) return <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[10px] font-bold text-slate-600">Closed</span>;
  if (d === 0) return <span className="rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">Last day today</span>;
  if (d <= 7) return <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">{d} days left</span>;
  return <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700">Open • {d} days left</span>;
}

export default function JobCard({ job, compact = false }) {
  return (
    <Link
      to={`/jobs/${job.id}`}
      className={`block h-full rounded-2xl border bg-white p-4 shadow-sm transition hover:shadow-md active:scale-[0.99] ${job.isImportant ? 'border-amber-300' : 'border-slate-200'}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="mb-1 flex flex-wrap items-center gap-1.5">
            <DeadlineBadge lastDate={job.lastDate} />
            {job.isImportant && (
              <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-400 px-2 py-0.5 text-[10px] font-black text-nurse-950">
                <Star className="h-3 w-3 fill-current" /> Important
              </span>
            )}
          </div>
          <h4 className="text-sm font-bold leading-snug text-slate-900">{job.title}</h4>
          <div className="mt-0.5 text-xs font-semibold text-nurse-700">{job.organization}</div>
        </div>
        <ChevronRight className="mt-1 h-4 w-4 shrink-0 text-slate-400" />
      </div>
      {!compact && (
        <div className="mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 border-t border-slate-100 pt-3 text-[11px] text-slate-600">
          {job.lastDate && (
            <span className="flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-rose-500" /> Last date: <b className="text-slate-800">{formatDate(job.lastDate)}</b>
            </span>
          )}
          {job.examDate && (
            <span className="flex items-center gap-1">
              <Calendar className="h-3.5 w-3.5 text-nurse-600" /> Exam: <b className="text-slate-800">{formatDate(job.examDate)}</b>
            </span>
          )}
          {job.vacancies && (
            <span className="flex items-center gap-1">
              <Users className="h-3.5 w-3.5 text-emerald-600" /> {job.vacancies} posts
            </span>
          )}
          {job.location && (
            <span className="flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-slate-400" /> {job.location}
            </span>
          )}
        </div>
      )}
    </Link>
  );
}
