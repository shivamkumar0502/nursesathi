import { Award, BookOpen, GraduationCap, Users, Send, MessageCircle, Phone, ArrowUpRight } from 'lucide-react';
import { useTitle } from '../../lib/hooks';

const FACULTY = [
  { name: 'Ram Sir', role: 'Nursing Officer', institution: 'AIIMS New Delhi', subjects: ['Community Health Nursing (CHN)', 'Medical-Surgical Nursing (MSN)'], image: '/images/ram-sir.webp', initials: 'RS' },
  { name: 'Ratan Sir', role: 'Nursing Officer', institution: 'ESIC Bhopal', subjects: ['Medical-Surgical Nursing (MSN)', 'Fundamentals of Nursing (FON)'], image: '/images/ratan-sir.webp', initials: 'RT' },
  { name: 'D.R Choudhary Sir', role: 'Nursing Officer', institution: 'Dept. of Atomic Energy', subjects: ['Pediatric Nursing', 'Medical-Surgical Nursing (MSN)'], initials: 'DC' },
  { name: 'D.R Sir', role: 'Nursing Officer', institution: 'Central Institute of Psychiatry (CIP), Ranchi', subjects: ['Psychiatric / Mental Health Nursing'], initials: 'DR' },
  { name: "Jigyasa Ma'am", role: 'Nursing Officer', institution: 'AIIMS Bhopal', subjects: ['Obstetrics & Gynecology (OBG)'], initials: 'JM' },
  { name: 'Mohan Lal', role: 'Community Health Officer (CHO)', institution: '', subjects: ['Nutrition', 'Nursing Research', 'Nursing Management'], initials: 'ML' },
];

const CONTACTS = [
  { label: 'Telegram Channel', detail: 'Join for updates and announcements', href: 'https://t.me/nurseSathi', icon: Send, action: 'Join Telegram', tone: 'bg-sky-50 text-sky-700 ring-sky-100' },
  { label: 'WhatsApp Channel', detail: 'Follow NurseSathi updates', href: 'https://whatsapp.com/channel/0029VbE9QD8CxoAx3jq0I929', icon: MessageCircle, action: 'Follow Channel', tone: 'bg-emerald-50 text-emerald-700 ring-emerald-100' },
  { label: 'Call / WhatsApp', detail: '9528934865', href: 'https://wa.me/919528934865', icon: Phone, action: 'Contact Us', tone: 'bg-amber-50 text-amber-700 ring-amber-100' },
];

export default function About() {
  useTitle('About NurseSathi');
  return (
    <div className="page space-y-8">
      <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-nurse-950 via-nurse-900 to-[#0b4965] px-5 py-9 text-center text-white shadow-xl sm:px-8 sm:py-12">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.18em] text-amber-300"><Award className="h-3.5 w-3.5" /> About us</span>
        <h1 className="mt-4 text-3xl font-black tracking-tight sm:text-4xl">Together for a <span className="text-amber-400">Better Future</span></h1>
        <p className="mx-auto mt-4 max-w-3xl text-sm leading-7 text-nurse-100/85 sm:text-base">NurseSathi is a focused learning platform for nursing aspirants preparing for NORCET, AIIMS, ESIC, RRB and other nursing officer examinations. Learn, practise and track your progress with mock tests, previous-year questions, study notes and performance insights.</p>
      </section>
      <section className="space-y-4">
        <div className="mx-auto max-w-3xl text-center"><p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-nurse-600">What we offer</p><h2 className="mt-1 text-2xl font-black text-slate-900 sm:text-3xl">A focused preparation journey</h2></div>
        <div className="grid gap-3 sm:grid-cols-3">
          {[
            { icon: BookOpen, title: 'Focused Preparation', text: 'Exam-oriented mock tests, PYQs and revision resources.' },
            { icon: GraduationCap, title: 'Expert Guidance', text: 'Learn core nursing subjects with our faculty panel.' },
            { icon: Users, title: 'Aspirant Community', text: 'Stay connected with updates and a shared learning journey.' },
          ].map(({ icon: FeatureIcon, title, text }) => <article key={title} className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"><div className="mb-3 flex h-11 w-11 items-center justify-center rounded-xl bg-nurse-50 text-nurse-700"><FeatureIcon className="h-5 w-5" /></div><h3 className="text-sm font-extrabold text-slate-900">{title}</h3><p className="mt-1.5 text-xs leading-5 text-slate-500">{text}</p></article>)}
        </div>
      </section>
      <section className="space-y-4">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-[10px] font-extrabold uppercase tracking-[0.18em] text-nurse-600">NORCET & nursing examinations</p><h2 className="mt-1 text-2xl font-black text-slate-900 sm:text-3xl">Our Expert Faculty</h2></div><p className="text-xs text-slate-500">Meet all six members of our faculty panel</p></div>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {FACULTY.map((faculty) => <article key={faculty.name} className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition hover:-translate-y-0.5 hover:shadow-lg">
            <div className="flex min-h-36 items-center gap-4 bg-gradient-to-br from-nurse-50 via-slate-50 to-amber-50 p-4">
              {faculty.image ? <img src={faculty.image} alt={faculty.name} loading="lazy" decoding="async" className="h-28 w-24 shrink-0 rounded-xl object-cover object-center shadow-sm" /> : <div aria-hidden="true" className="flex h-24 w-24 shrink-0 items-center justify-center rounded-2xl border border-nurse-100 bg-white text-2xl font-black tracking-wide text-nurse-700 shadow-sm">{faculty.initials}</div>}
              <div className="min-w-0"><h3 className="text-base font-black text-slate-900">{faculty.name}</h3><p className="mt-1 text-xs font-semibold text-nurse-700">{faculty.role}</p>{faculty.institution && <p className="mt-0.5 text-xs leading-5 text-slate-500">{faculty.institution}</p>}</div>
            </div>
            <div className="p-4"><p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">Subjects</p><div className="mt-2 flex flex-wrap gap-2">{faculty.subjects.map((subject) => <span key={subject} className="rounded-lg bg-slate-100 px-2.5 py-1.5 text-[10px] font-semibold leading-4 text-slate-600">{subject}</span>)}</div></div>
          </article>)}
        </div>
      </section>
      <section id="contact" className="scroll-mt-24 overflow-hidden rounded-3xl bg-gradient-to-br from-nurse-950 via-nurse-900 to-[#0b4965] p-5 text-white shadow-xl sm:p-7 md:p-8">
        <div className="grid gap-6 md:grid-cols-[1fr_1.2fr] md:items-center">
          <div><span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.18em] text-amber-300"><MessageCircle className="h-3.5 w-3.5" /> Get in touch</span><h2 className="mt-3 text-2xl font-black tracking-tight sm:text-3xl">We’re here to help.</h2><p className="mt-2 max-w-md text-sm leading-6 text-nurse-100/80">Have a question about preparation, classes or the platform? Connect with the NurseSathi team.</p></div>
          <div className="grid gap-3 sm:grid-cols-3">
            {CONTACTS.map(({ label, detail, href, icon: ContactIcon, tone, action }) => <a key={label} href={href} target="_blank" rel="noopener noreferrer" className="group rounded-2xl border border-white/10 bg-white/[0.07] p-4 transition hover:border-amber-300/50 hover:bg-white/[0.12] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-300"><span className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 ${tone}`}><ContactIcon className="h-5 w-5" /></span><span className="mt-3 block text-sm font-extrabold text-white">{label}</span><span className="mt-1 block min-h-8 text-[11px] leading-4 text-nurse-100/70">{detail}</span><span className="mt-3 inline-flex items-center gap-1 text-xs font-bold text-amber-300">{action} <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" /></span></a>)}
          </div>
        </div>
      </section>
    </div>
  );
}
