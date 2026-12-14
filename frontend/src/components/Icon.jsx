import {
  FileCheck2,
  Clock,
  BookOpen,
  TrendingUp,
  Flame,
  HelpCircle,
  Briefcase,
  Bell,
  Trophy,
  Award,
  Stethoscope,
  GraduationCap,
  Calendar,
  Star,
  Sparkles,
  Target,
  ClipboardList,
  Megaphone,
  Video,
  PlayCircle,
  Radio,
  FileText,
} from 'lucide-react';

// Icons the admin can pick for home-page tiles.
export const ICONS = {
  FileCheck2,
  Clock,
  BookOpen,
  TrendingUp,
  Flame,
  HelpCircle,
  Briefcase,
  Bell,
  Trophy,
  Award,
  Stethoscope,
  GraduationCap,
  Calendar,
  Star,
  Sparkles,
  Target,
  ClipboardList,
  Megaphone,
  Video,
  PlayCircle,
  Radio,
  FileText,
};

export const COLORS = {
  blue: { bg: 'bg-blue-500 shadow-blue-500/20', text: 'text-blue-600' },
  rose: { bg: 'bg-rose-500 shadow-rose-500/20', text: 'text-rose-600' },
  emerald: { bg: 'bg-emerald-500 shadow-emerald-500/20', text: 'text-emerald-600' },
  orange: { bg: 'bg-orange-500 shadow-orange-500/20', text: 'text-orange-600' },
  pink: { bg: 'bg-pink-500 shadow-pink-500/20', text: 'text-pink-600' },
  sky: { bg: 'bg-sky-500 shadow-sky-500/20', text: 'text-sky-600' },
  violet: { bg: 'bg-violet-500 shadow-violet-500/20', text: 'text-violet-600' },
  amber: { bg: 'bg-amber-500 shadow-amber-500/20', text: 'text-amber-600' },
  teal: { bg: 'bg-teal-500 shadow-teal-500/20', text: 'text-teal-600' },
  slate: { bg: 'bg-slate-600 shadow-slate-600/20', text: 'text-slate-600' },
};

export default function Icon({ name, className }) {
  const C = ICONS[name] || Sparkles;
  return <C className={className} />;
}
