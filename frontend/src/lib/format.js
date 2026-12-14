// Date and time helpers. Database times are UTC.
function parse(d) {
  if (!d) return null;
  if (d instanceof Date) return d;
  const s = String(d);
  // "2026-12-10 16:12:27" from SQLite is UTC
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(s)) return new Date(s.replace(' ', 'T') + 'Z');
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return new Date(s + 'T00:00:00');
  return new Date(s);
}

export function formatDate(d) {
  const x = parse(d);
  if (!x || isNaN(x)) return '';
  return x.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

export function timeAgo(d) {
  const x = parse(d);
  if (!x || isNaN(x)) return '';
  const s = Math.floor((Date.now() - x.getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hr ago`;
  if (s < 86400 * 7) return `${Math.floor(s / 86400)} days ago`;
  return formatDate(x);
}

export function daysLeft(dateStr) {
  if (!dateStr) return null;
  const end = parse(dateStr);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((end - today) / 86400000);
}

export function mmss(secs) {
  const m = Math.floor(secs / 60);
  const r = secs % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function minsSecs(secs) {
  return `${Math.floor(secs / 60)}m ${secs % 60}s`;
}
