import {
  ArrowUpRight,
  Award,
  BookOpenCheck,
  Mail,
  MessageCircle,
  Phone,
  Send,
  Stethoscope,
} from 'lucide-react';

const faculty = [
  {
    name: 'Ram Sir',
    role: 'Nursing Officer',
    institution: 'AIIMS New Delhi',
    subjects: 'Community Health Nursing (CHN) · Medical-Surgical Nursing (MSN)',
    image: '/ram-sir.webp',
    imageAlt: 'Ram Sir, NurseSathi faculty',
    initials: 'RS',
  },
  {
    name: 'Ratan Sir',
    role: 'Nursing Officer',
    institution: 'ESIC Bhopal',
    subjects: 'Medical-Surgical Nursing (MSN) · Fundamentals of Nursing (FON)',
    image: '/ratan-sir.webp',
    imageAlt: 'Ratan Sir, NurseSathi faculty',
    initials: 'RT',
  },
];

const contacts = [
  {
    label: 'Telegram Channel',
    detail: 'Join our latest updates',
    href: 'https://t.me/nurseSathi',
    icon: Send,
    style: 'bg-sky-50 text-sky-700 border-sky-100 hover:bg-sky-100',
  },
  {
    label: 'WhatsApp Channel',
    detail: 'Get updates on WhatsApp',
    href: 'https://whatsapp.com/channel/0029VbE9QD8CxoAx3jq0I929',
    icon: MessageCircle,
    style: 'bg-emerald-50 text-emerald-700 border-emerald-100 hover:bg-emerald-100',
  },
  {
    label: 'Call us',
    detail: '+91 95289 34865',
    href: 'tel:+919528934865',
    icon: Phone,
    style: 'bg-amber-50 text-amber-800 border-amber-100 hover:bg-amber-100',
  },
  {
    label: 'Email us',
    detail: 'nursesathi98@gmail.com',
    href: 'mailto:nursesathi98@gmail.com',
    icon: Mail,
    style: 'bg-violet-50 text-violet-700 border-violet-100 hover:bg-violet-100',
  },
];

export default function AboutContact() {
  return (
    <section className="space-y-5 md:space-y-7" aria-label="About NurseSathi and contact">
      <div className="relative isolate overflow-hidden rounded-3xl bg-gradient-to-br from-nurse-950 via-nurse-900 to-slate-900 px-5 py-7 text-white shadow-xl sm:px-8 md:py-10">
        <div className="pointer-events-none absolute -right-16 -top-20 h-64 w-64 rounded-full bg-amber-400/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-16 h-56 w-56 rounded-full bg-cyan-400/10 blur-3xl" />
        <div className="relative mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-2 rounded-full border border-amber-300/30 bg-white/10 px-3 py-1 text-[10px] font-extrabold uppercase tracking-[0.2em] text-amber-200">
            <Stethoscope className="h-3.5 w-3.5" /> Together for a Better Future
          </span>
          <h2 className="mt-4 text-2xl font-black tracking-tight sm:text-3xl md:text-4xl">
            Your nursing career deserves <span className="text-amber-300">the right guidance.</span>
          </h2>
          <p className="mx-auto mt-3 max-w-2xl text-sm leading-6 text-slate-200 sm:text-base">
            NurseSathi brings focused preparation for NORCET and nursing exams together with expert faculty,
            mock tests, video solutions and performance analytics — helping you prepare with clarity and confidence.
          </p>
          <div className="mt-5 flex flex-wrap justify-center gap-2">
            <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold">Expert Faculty</span>
            <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold">Mock Tests</span>
            <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold">Video Solutions</span>
            <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-xs font-semibold">Performance Analytics</span>
          </div>
        </div>
      </div>

      <div className="space-y-3">
        <div className="text-center">
          <span className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-nurse-600">Learn from experience</span>
          <h2 className="mt-1 text-xl font-black text-slate-900 sm:text-2xl">Meet Our Expert Faculty</h2>
          <p className="mt-1 text-sm text-slate-500">Guidance from experienced nursing professionals.</p>
        </div>

        <div className="grid gap-4 md:grid-cols-2">
          {faculty.map((person) => (
            <article
              key={person.name}
              className="group relative overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-xl"
            >
              <div className="h-2 bg-gradient-to-r from-nurse-800 via-nurse-600 to-amber-400" />
              <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
                <div className="relative mx-auto h-44 w-full shrink-0 overflow-hidden rounded-2xl bg-slate-100 sm:mx-0 sm:h-48 sm:w-36">
                  <img
                    src={person.image}
                    alt={person.imageAlt}
                    className="h-full w-full object-cover object-[center_28%] transition duration-500 group-hover:scale-105"
                    loading="lazy"
                    decoding="async"
                    onError={(event) => {
                      event.currentTarget.style.display = 'none';
                    }}
                  />
                  <div className="pointer-events-none absolute inset-0 -z-0 flex items-center justify-center text-3xl font-black text-nurse-800">
                    {person.initials}
                  </div>
                </div>
                <div className="min-w-0 flex-1 text-center sm:text-left">
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider text-amber-800">
                    <Award className="h-3 w-3" /> Expert Faculty
                  </span>
                  <h3 className="mt-2 text-xl font-black text-slate-900">{person.name}</h3>
                  <p className="mt-1 text-xs font-bold text-nurse-700">{person.role}</p>
                  <p className="mt-0.5 text-sm font-semibold text-slate-700">{person.institution}</p>
                  <div className="my-3 h-px bg-slate-100" />
                  <div className="flex items-start justify-center gap-2 text-left text-xs leading-5 text-slate-600 sm:justify-start">
                    <BookOpenCheck className="mt-0.5 h-4 w-4 shrink-0 text-nurse-600" />
                    <span>{person.subjects}</span>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>

      <div id="contact" className="scroll-mt-24 rounded-3xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="mx-auto max-w-2xl text-center">
          <span className="text-[10px] font-extrabold uppercase tracking-[0.22em] text-nurse-600">We are here to help</span>
          <h2 className="mt-1 text-2xl font-black text-slate-900">Connect with NurseSathi</h2>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            Have a question about classes, test series or your preparation? Reach out to us through any of these channels.
          </p>
        </div>
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {contacts.map((contact) => {
            const Icon = contact.icon;
            return (
              <a
                key={contact.label}
                href={contact.href}
                target={contact.href.startsWith('http') ? '_blank' : undefined}
                rel={contact.href.startsWith('http') ? 'noopener noreferrer' : undefined}
                className={`group flex min-h-[76px] items-center gap-3 rounded-2xl border p-3.5 transition duration-200 hover:-translate-y-0.5 hover:shadow-md sm:p-4 ${contact.style}`}
              >
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-white/80 shadow-sm">
                  <Icon className="h-5 w-5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-sm font-extrabold">{contact.label}</span>
                  <span className="mt-0.5 block break-all text-xs opacity-80">{contact.detail}</span>
                </span>
                <ArrowUpRight className="h-4 w-4 shrink-0 opacity-60 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </a>
            );
          })}
        </div>
        <p className="mt-5 text-center text-[11px] text-slate-400">NurseSathi · Together for a Better Future</p>
      </div>
    </section>
  );
}
