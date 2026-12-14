// Fills an empty database with the admin account and starter content
// (the same tests and questions as the original Nurse Sathi site).
const { db, ensureSchema } = require('../db');
const config = require('../config');
const S = require('../serialize');
const { hashPassword } = require('../middleware/auth');
const data = require('./seed-data.json');

async function ensureAdmin() {
  const existing = await db('users').where({ email: config.adminEmail.toLowerCase() }).first();
  if (existing) {
    if (existing.role !== 'admin') await db('users').where({ id: existing.id }).update({ role: 'admin' });
    return;
  }
  await db('users').insert({
    name: config.adminName,
    email: config.adminEmail.toLowerCase(),
    password_hash: await hashPassword(config.adminPassword),
    role: 'admin',
  });
  console.log(`[seed] admin created: ${config.adminEmail}`);
}

// Puts old exam names into the test series categories.
function examCategory(name) {
  const n = String(name || '').toUpperCase();
  if (n.includes('NORCET')) return 'NORCET';
  if (n.includes('ESIC')) return 'ESIC';
  if (n.includes('RRB')) return 'RRB';
  if (n.includes('AIIMS')) return 'AIIMS';
  return 'Other Nursing';
}

async function seedContent() {
  const hasTests = await db('tests').first('id');
  if (hasTests || process.env.SEED_SAMPLE_DATA === '0') return;

  await db.transaction(async (trx) => {
    let order = 0;
    for (const t of data.tests) {
      const kind = /memory/i.test(t.title) ? 'pyq' : 'mock';
      const [row] = await trx('tests')
        .insert({
          slug: t.id,
          title: t.title,
          exam_type: examCategory(t.examType),
          kind,
          duration_minutes: t.durationMinutes,
          negative_marking: t.negativeMarking,
          difficulty: t.difficulty,
          tags: db.toJson(t.tags),
          description: '',
          is_published: true,
          is_featured: true,
          sort_order: order++,
        })
        .returning('id');
      const testId = typeof row === 'object' ? row.id : row;
      for (const q of data.questions) {
        await trx('questions').insert(S.questionToRow(q, testId));
      }
    }

    // Notes built from the tips inside the sample questions.
    let n = 0;
    for (const q of data.questions) {
      await trx('notes').insert({
        title: q.topic,
        subject: q.subject,
        chapter: 'Priority Clinical Concepts',
        category: 'clinical',
        content: q.priorityNursingTip,
        key_points: db.toJson(q.highYieldKeyPoints.slice(0, 6)),
        is_published: true,
        sort_order: n++,
      });
      await trx('notes').insert({
        title: `${q.topic} — exam tip`,
        subject: q.subject,
        chapter: 'Quick Revision Notes',
        category: 'exam',
        content: q.examTip,
        key_points: db.toJson([]),
        is_published: true,
        sort_order: n++,
      });
    }

    const today = new Date();
    const plus = (days) => new Date(today.getTime() + days * 864e5).toISOString().slice(0, 10);
    const sampleJobs = [
      {
        title: 'Sample job: Nursing Officer Recruitment',
        organization: 'AIIMS (sample entry)',
        description:
          'This is a sample job alert added during setup so you can see how job alerts look.\nEdit or delete it from the Admin panel → Jobs.',
        location: 'All India',
        vacancies: '100',
        qualification: 'B.Sc Nursing / GNM with registration',
        salary: 'Level 7',
        start_date: plus(-2),
        last_date: plus(20),
        exam_date: plus(45),
        links: db.toJson([{ label: 'Official website', url: 'https://www.aiimsexams.ac.in/' }]),
        tags: db.toJson(['Sample', 'Nursing Officer']),
        is_important: true,
        is_published: true,
      },
      {
        title: 'Sample job: Staff Nurse Vacancy',
        organization: 'ESIC (sample entry)',
        description: 'Another sample job alert. Replace it with real notices from the Admin panel.',
        location: 'Delhi',
        vacancies: '40',
        qualification: 'GNM / B.Sc Nursing',
        salary: '',
        start_date: plus(-1),
        last_date: plus(10),
        exam_date: null,
        links: db.toJson([{ label: 'Official website', url: 'https://www.esic.gov.in/' }]),
        tags: db.toJson(['Sample']),
        is_important: false,
        is_published: true,
      },
    ];
    for (const j of sampleJobs) {
      const [row] = await trx('jobs').insert(j).returning('id');
      const id = typeof row === 'object' ? row.id : row;
      await trx('notifications').insert({
        type: 'job',
        title: `New job: ${j.title}`,
        message: `${j.organization} • Last date: ${j.last_date}`,
        link: `/jobs/${id}`,
        link_label: 'View details',
        job_id: id,
      });
    }
    await trx('notifications').insert({
      type: 'general',
      title: 'Welcome to Nurse Sathi',
      message: 'Take a mock test, check your rank and read detailed solutions.',
      link: '/tests',
      link_label: 'Start a test',
    });
  });
  console.log('[seed] starter content added');
}

async function seedClasses() {
  const hasClasses = await db('classes').first('id');
  if (hasClasses || process.env.SEED_SAMPLE_DATA === '0') return;
  await db('classes').insert([
    {
      title: 'Sample Class: NORCET Fluid & Electrolyte Balance',
      subject: 'Medical-Surgical Nursing',
      chapter: 'Fluid & Electrolytes',
      instructor: 'Nurse Sathi Faculty',
      type: 'recorded',
      status: 'recorded',
      video_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      description: 'Sample recorded video class. Replace or delete this from Admin → Video Classes.',
      scheduled_at: '',
      duration_minutes: 45,
      is_free: true,
      is_published: true,
      sort_order: 0,
    },
    {
      title: 'Sample Live Session: Pharmacology Antidotes Marathon',
      subject: 'Pharmacology',
      chapter: 'Emergency Drugs & Antidotes',
      instructor: 'Nurse Sathi Faculty',
      type: 'live',
      status: 'upcoming',
      video_url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
      description: 'Sample Premium live class. Paste your YouTube Live, Vimeo, or Zoom link from Admin → Video Classes.',
      scheduled_at: new Date(Date.now() + 864e5).toISOString().slice(0, 16),
      duration_minutes: 60,
      is_free: false,
      is_published: true,
      sort_order: 1,
    },
  ]);
}

async function seedIfEmpty() {
  await ensureAdmin();
  await seedContent();
  await seedClasses();
}

module.exports = { seedIfEmpty };

if (require.main === module) {
  ensureSchema()
    .then(seedIfEmpty)
    .then(() => db.destroy())
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
