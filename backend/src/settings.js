// Site settings: every text and tile on the home page comes from here,
// so the admin can change them without touching code.
const { db } = require('./db');
const cache = require('./cache');

const DEFAULT_SITE = {
  brandName: 'NURSE',
  brandHighlight: 'SATHI',
  headerTagline: 'NORCET • AIIMS • ESIC • RRB Target',
  showLiveBadge: true,
  announcement: '',
  announcementLink: '',

  heroEmoji: '👩‍⚕️',
  heroEmblemText: 'Target High',
  heroKicker: 'Nursing Officer in the Making',
  heroSubtitle: 'AIIMS TARGET HIGH',
  heroRibbon: "Being a Part of Nurses' Future",
  heroDescription: 'Your Trusted Platform for Nursing Exam Preparation',

  modulesTitle: 'Preparation Modules',
  modulesBadge: 'NORCET 2026 Ready',
  modules: [
    { label: 'Mock Tests', sub: 'Live Series', icon: 'FileCheck2', color: 'blue', link: '/tests' },
    { label: 'PYQs', sub: 'Memory Based', icon: 'Clock', color: 'rose', link: '/tests?kind=pyq' },
    { label: 'Study Notes', sub: 'Gold Standard', icon: 'BookOpen', color: 'emerald', link: '/notes' },
    { label: 'Performance', sub: 'Rank & Metrics', icon: 'TrendingUp', color: 'orange', link: '/performance' },
    { label: 'Video Classes', sub: 'Live & Recorded', icon: 'Video', color: 'pink', link: '/classes' },
    { label: 'Explanations', sub: 'Why Wrong?', icon: 'HelpCircle', color: 'sky', link: '/explanations' },
  ],

  featuredTitle: 'Featured Live Tests',
  showJobsOnHome: true,
  jobsTitle: 'Latest Job Alerts',

  mottoText: '🩺 "Har Kadam Pe Aapka Sathi — Nurse Sathi"',
  mottoSub: 'Detailed Solutions • Instant All-India Rank • Clinical Tips',

  // Test series exams. Tests whose exam is not in this list show under the last one ("Other Nursing").
  examCategories: ['NORCET', 'AIIMS', 'ESIC', 'RRB', 'Other Nursing'],
  cutoffLabel: 'NORCET 2026 Expected Cut-Off Benchmark',
  cutoffPercent: 50,
  contactEmail: '',

  // Premium plan (paid videos, tests and notes). The admin turns Premium on per student in Admin → Users.
  premiumTitle: 'Nurse Sathi Premium',
  premiumPrice: '',
  // Plans students can buy online (needs Razorpay keys). price is in rupees.
  premiumPlans: [
    { id: '3m', name: '3 Months', days: 90, price: 299 },
    { id: '6m', name: '6 Months', days: 180, price: 499 },
    { id: '1y', name: '1 Year', days: 365, price: 799 },
  ],
  premiumBenefits: ['All Premium video lectures', 'All Premium test series', 'Premium notes and class PDFs'],
  premiumHowTo: 'Want to pay another way? Call or WhatsApp the helpline. Your Premium is turned on within a few hours.',
  helpline: '8290712098',
};

const OLD_EXAM_CATEGORIES = ['AIIMS NORCET', 'PGI Chandigarh', 'ESIC / DSSSB'];

async function getSite() {
  return cache.wrap('settings:site', async () => {
    const row = await db('settings').where({ key: 'site' }).first();
    const saved = row ? db.fromJson(row.value, {}) : {};
    // Older sites saved the old exam list; move them to the new test series categories.
    if (JSON.stringify(saved.examCategories) === JSON.stringify(OLD_EXAM_CATEGORIES)) delete saved.examCategories;
    if (saved.headerTagline === 'AIIMS • NORCET • PGI • ESIC Target') delete saved.headerTagline;
    return { ...DEFAULT_SITE, ...saved };
  });
}

async function saveSite(patch) {
  const current = await getSite();
  const next = { ...current, ...patch };
  const exists = await db('settings').where({ key: 'site' }).first();
  if (exists) {
    await db('settings')
      .where({ key: 'site' })
      .update({ value: db.toJson(next), updated_at: db.fn.now() });
  } else {
    await db('settings').insert({ key: 'site', value: db.toJson(next) });
  }
  cache.clear('settings:');
  return next;
}

module.exports = { DEFAULT_SITE, getSite, saveSite };
