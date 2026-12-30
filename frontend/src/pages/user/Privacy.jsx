import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { Mail, MessageCircle, Phone, ShieldCheck } from 'lucide-react';
import { useTitle } from '../../lib/hooks';
import { useSite } from '../../lib/site';

const UPDATED = '30 December 2026';

const digits = (v) => String(v || '').replace(/\D/g, '');
const withCountry = (v) => (digits(v).length === 10 ? `91${digits(v)}` : digits(v));

function Section({ id, title, children }) {
  return (
    <section id={id} className="scroll-mt-24">
      <h2 className="font-display text-xl font-extrabold text-slate-900 sm:text-2xl">{title}</h2>
      <div className="mt-3 space-y-3 text-[15px] leading-7 text-slate-700">{children}</div>
    </section>
  );
}

function List({ items }) {
  return (
    <ul className="list-disc space-y-1.5 pl-5 marker:text-nurse-500">
      {items.map((item, i) => (
        <li key={i}>{item}</li>
      ))}
    </ul>
  );
}

export default function Privacy() {
  const { site } = useSite();
  const { pathname } = useLocation();
  const deleting = pathname === '/delete-account';
  useTitle(deleting ? 'Delete your account' : 'Privacy policy');

  const helpline = site?.helpline || '9528934865';
  const whatsapp = withCountry(site?.premiumWhatsapp || helpline);
  const email = site?.contactEmail;

  useEffect(() => {
    if (!deleting) return;
    const t = setTimeout(() => document.getElementById('delete-account')?.scrollIntoView({ behavior: 'smooth' }), 150);
    return () => clearTimeout(t);
  }, [deleting]);

  const contact = (
    <div className="flex flex-wrap gap-2.5">
      <a
        href={`https://wa.me/${whatsapp}`}
        target="_blank"
        rel="noreferrer"
        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-emerald-500 px-4 text-sm font-bold text-white shadow-[0_4px_0_#047857]"
      >
        <MessageCircle className="h-4 w-4" /> WhatsApp {helpline}
      </a>
      <a
        href={`tel:${digits(helpline)}`}
        className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 shadow-[0_4px_0_#cbd5e1]"
      >
        <Phone className="h-4 w-4" /> Call {helpline}
      </a>
      {email && (
        <a
          href={`mailto:${email}`}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-slate-300 bg-white px-4 text-sm font-bold text-slate-800 shadow-[0_4px_0_#cbd5e1]"
        >
          <Mail className="h-4 w-4" /> {email}
        </a>
      )}
    </div>
  );

  return (
    <div className="page">
      <article className="mx-auto max-w-3xl space-y-9">
        <header className="hero-3d rounded-3xl px-5 py-8 text-white sm:px-8 sm:py-10">
          <ShieldCheck className="h-8 w-8 text-amber-400" aria-hidden="true" />
          <h1 className="mt-3 font-display text-3xl font-extrabold tracking-tight sm:text-4xl">Privacy policy</h1>
          <p className="mt-2 text-sm text-nurse-200">Last updated: {UPDATED}</p>
          <p className="mt-4 max-w-2xl text-[15px] leading-7 text-nurse-100">
            This policy explains what information Nurse Sathi collects when you use the website nursesathi.in and the
            Nurse Sathi Android app, why we collect it, who we share it with, and how you can see, change or delete it.
          </p>
        </header>

        <Section id="who-we-are" title="Who we are">
          <p>
            Nurse Sathi (&quot;we&quot;, &quot;us&quot;) is an online exam-preparation platform for nursing officer and staff nurse
            exams. The website <strong>nursesathi.in</strong> and the Android app <strong>Nurse Sathi</strong> (package
            com.nursesathi.app) are the same service: the app opens the website inside it, so this policy covers both.
          </p>
        </Section>

        <Section id="what-we-collect" title="Information we collect">
          <p className="font-semibold text-slate-900">Information you give us when you create an account</p>
          <List
            items={[
              'Name',
              'Email address',
              'Mobile number, if you choose to add it',
              'State',
              'Password — stored only in a scrambled (hashed) form; we cannot see your password',
            ]}
          />
          <p className="font-semibold text-slate-900">Information created when you use Nurse Sathi</p>
          <List
            items={[
              'Tests you attempt, your answers, score, accuracy, time taken and all-India rank',
              'Your Premium plan and its expiry date',
              'If you turn on phone notifications: the notification address your browser gives us. It is not linked to your name or account, and is deleted when you turn notifications off',
              'The type of browser or device you last logged in from, so that only one login is active at a time',
            ]}
          />
          <p className="font-semibold text-slate-900">Payments</p>
          <p>
            When you buy Premium, payment is handled by <strong>Razorpay</strong>. Your card, UPI or bank details are entered
            on Razorpay and are never sent to or stored by Nurse Sathi. We keep a record of the plan, amount, date, status
            and the Razorpay order and payment IDs.
          </p>
          <p className="font-semibold text-slate-900">Technical information</p>
          <p>
            Our servers see your IP address when you visit. We use it for a short time to block repeated failed login
            attempts and do not save it in our database. We do not use advertising, analytics or tracking tools.
          </p>
        </Section>

        <Section id="how-we-use" title="How we use your information">
          <List
            items={[
              'To create and run your account and keep you logged in',
              'To show your results, rank, solutions and test history',
              'To turn on Premium after payment and to answer payment questions',
              'To show notifications about new classes, tests and job alerts inside the app',
              'To reply when you contact us for help',
              'To keep the service secure and prevent misuse',
            ]}
          />
          <p>We do not sell your personal information and we do not use it for advertising.</p>
        </Section>

        <Section id="sharing" title="Who we share it with">
          <p>We share information only with the companies that run parts of the service for us, and only what they need:</p>
          <List
            items={[
              <>
                <strong>Cloudflare</strong> — runs our servers and stores class PDFs and notes
              </>,
              <>
                <strong>MongoDB Atlas</strong> — stores the account, test and payment records described above
              </>,
              <>
                <strong>Hostinger</strong> — hosts the website files
              </>,
              <>
                <strong>Razorpay</strong> — processes Premium payments
              </>,
              <>
                <strong>YouTube (Google)</strong> — plays video classes; YouTube may collect data under Google&apos;s privacy
                policy when you play a video
              </>,
              <>
                <strong>Your browser&apos;s notification service</strong> (Google, Apple, Mozilla or Microsoft) — delivers phone
                notifications, only if you turn them on
              </>,
              <>
                <strong>Google Fonts</strong> — delivers the fonts used on the pages
              </>,
            ]}
          />
          <p>
            Your name, state and score appear on test rank lists that other students can see. We may also share information
            if Indian law, a court or a government authority requires it.
          </p>
        </Section>

        <Section id="device-storage" title="Information stored on your device">
          <p>
            Nurse Sathi saves your login token and the answers of a test you are taking in your browser&apos;s local storage,
            so you stay logged in and do not lose answers if the page reloads. Logging out removes the login token. We do
            not use advertising or tracking cookies.
          </p>
        </Section>

        <Section id="security" title="How we protect it">
          <p>
            All traffic uses HTTPS encryption, passwords are hashed, and only the Nurse Sathi admin team can access account
            records. No system is perfectly secure, but we work to protect your information and will tell you if a breach
            affects you as required by law.
          </p>
        </Section>

        <Section id="retention" title="How long we keep it">
          <p>
            We keep your account information while your account is active. When you delete your account, we delete your
            personal information within 30 days. Payment records are kept for as long as Indian tax and accounting law
            requires, and then deleted.
          </p>
        </Section>

        <Section id="your-rights" title="Your choices and rights">
          <List
            items={[
              'See and change your name, mobile number and state on your Profile page',
              'Ask us for a copy of the information we hold about you',
              'Ask us to correct wrong information',
              'Delete your account and personal information (see below)',
            ]}
          />
          <p>
            These rights are given to you under India&apos;s Digital Personal Data Protection Act, 2023. To use any of them,
            contact us using the details at the end of this page.
          </p>
        </Section>

        <Section id="delete-account" title="Delete your account">
          <div className="rounded-2xl border-2 border-rose-200 bg-rose-50/60 p-4 sm:p-5">
            <p className="font-semibold text-slate-900">To delete your Nurse Sathi account and its data:</p>
            <ol className="mt-3 list-decimal space-y-1.5 pl-5 marker:font-bold marker:text-rose-600">
              <li>
                Send a WhatsApp message{email ? ', email' : ''} or call us from the mobile number or email address you used
                on Nurse Sathi.
              </li>
              <li>Write &quot;Delete my Nurse Sathi account&quot; and your registered email address.</li>
              <li>We confirm the request with you and delete the account within 30 days.</li>
            </ol>
            <p className="mt-3">
              <strong>What is deleted:</strong> your name, email, mobile number, state, password, test attempts, scores,
              ranks and Premium status.
              <br />
              <strong>What is kept:</strong> payment records, only for as long as Indian tax law requires.
            </p>
            <p className="mt-3">Deleting your account cannot be undone, and any remaining Premium time is lost.</p>
            <div className="mt-4">{contact}</div>
          </div>
        </Section>

        <Section id="children" title="Children">
          <p>
            Nurse Sathi is meant for nursing students and graduates aged 18 and over. We do not knowingly collect
            information from anyone under 18. If you believe a child has created an account, contact us and we will delete
            it.
          </p>
        </Section>

        <Section id="changes" title="Changes to this policy">
          <p>
            If we change this policy, we will update the date at the top of this page. For important changes we will also
            show a notice on the website and app.
          </p>
        </Section>

        <Section id="contact" title="Contact us">
          <p>For privacy questions, data requests or complaints, contact Nurse Sathi:</p>
          {contact}
        </Section>
      </article>
    </div>
  );
}
