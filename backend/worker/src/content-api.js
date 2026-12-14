import { verifyToken } from "./auth.js";
import { signedR2Url } from "./file-api.js";

const headers = { "content-type": "application/json; charset=utf-8" };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers });
const bool = (v) => v === true || v === 1 || v === "1";
const parsed = (v, fallback) => {
  if (v === undefined || v === null || v === "") return fallback;
  if (typeof v !== "string") return v;
  try { return JSON.parse(v); } catch { return fallback; }
};
const idOf = (doc) => doc?._id ?? doc?.id;
const hasPremium = (u) => u?.role === "admin" || Number(u?.premiumUntil ?? u?.premium_until ?? 0) > Date.now();

async function optionalUser(request, db, secret) {
  const h = request.headers.get("Authorization") || "";
  const token = h.startsWith("Bearer ") ? h.slice(7) : "";
  const claims = await verifyToken(token, secret);
  if (!claims) return null;
  const raw = String(claims.sub);
  const n = /^\d+$/.test(raw) ? Number(raw) : null;
  const user = await db.collection("users").findOne(n === null
    ? { _id: raw }
    : { $or: [{ _id: n }, { _id: raw }, { id: n }] });
  if (!user || bool(user.is_blocked ?? user.isBlocked)) return null;
  return { ...user, id: idOf(user), premiumUntil: user.premiumUntil ?? user.premium_until ?? 0 };
}

async function noteDto(n, user, env) {
  const free = n.is_free === undefined || n.is_free === null ? true : bool(n.is_free);
  const canAccess = free || hasPremium(user);
  return {
    id: idOf(n), title: n.title, subject: n.subject || "", chapter: n.chapter || "",
    category: n.category, content: canAccess ? n.content || "" : "",
    keyPoints: canAccess ? parsed(n.key_points, []) : [],
    // Private managed files are deliberately not exposed until the Worker R2 signer is configured.
    pdfUrl: canAccess ? (String(n.pdf_url||"").startsWith("r2://") ? await signedR2Url(String(n.pdf_url).slice(5), env, user?.id ?? "public") : (/^https:\\/\\//i.test(String(n.pdf_url||"")) ? n.pdf_url : "")) : "", hasPdf: Boolean(n.pdf_url), pdfName: n.pdf_name || "",
    pdfSize: Number(n.pdf_size || 0), isFree: free, locked: !canAccess,
    lockReason: canAccess ? null : (user ? "premium" : "login"),
    isPublished: bool(n.is_published), sortOrder: Number(n.sort_order || 0), createdAt: n.created_at,
  };
}

function youtubeThumb(value) {
  try {
    const u = new URL(value);
    const host = u.hostname.replace(/^www\.|^m\./, "");
    let id = "";
    if (host === "youtu.be") id = u.pathname.slice(1).split("/")[0];
    else if (host === "youtube.com") {
      const p = u.pathname.split("/").filter(Boolean);
      id = ["embed", "live", "shorts"].includes(p[0]) ? p[1] : u.searchParams.get("v");
    }
    return /^[\w-]{6,20}$/.test(id || "") ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : "";
  } catch { return ""; }
}

async function classDto(c, user, env) {
  const free = c.is_free === undefined || c.is_free === null ? true : bool(c.is_free);
  const canAccess = free ? Boolean(user) : hasPremium(user);
  return {
    id: idOf(c), title: c.title, subject: c.subject || "", chapter: c.chapter || "",
    instructor: c.instructor || "", type: c.type || "recorded", status: c.status || "recorded",
    videoUrl: canAccess ? c.video_url || "" : "", pdfUrl: canAccess ? (String(c.pdf_url||"").startsWith("r2://") ? await signedR2Url(String(c.pdf_url).slice(5), env, user?.id ?? "public") : (/^https:\\/\\//i.test(String(c.pdf_url||"")) ? c.pdf_url : "")) : "",
    pdfName: c.pdf_name || "", hasPdf: Boolean(c.pdf_url),
    thumbnailUrl: c.thumbnail_url || (free ? youtubeThumb(c.video_url || "") : ""),
    customThumbnail: c.thumbnail_url || "", locked: !canAccess,
    lockReason: canAccess ? null : (user ? "premium" : "login"),
    description: c.description || "", scheduledAt: c.scheduled_at || "",
    durationMinutes: Number(c.duration_minutes || 0), isFree: free,
    isPublished: bool(c.is_published), sortOrder: Number(c.sort_order || 0), createdAt: c.created_at,
  };
}

function dateOnly(v) {
  if (!v) return null;
  if (typeof v === "string") return v.slice(0, 10);
  try { return new Date(v).toISOString().slice(0, 10); } catch { return null; }
}
function jobDto(j) {
  const last = dateOnly(j.last_date), today = new Date().toISOString().slice(0, 10);
  return {
    id: idOf(j), title: j.title, organization: j.organization, description: j.description || "",
    location: j.location || "", vacancies: j.vacancies || "", qualification: j.qualification || "",
    salary: j.salary || "", startDate: dateOnly(j.start_date), lastDate: last,
    examDate: dateOnly(j.exam_date), links: parsed(j.links, []), tags: parsed(j.tags, []),
    isImportant: bool(j.is_important), isPublished: bool(j.is_published),
    isOpen: !last || last >= today, createdAt: j.created_at,
  };
}
function notificationDto(n) {
  return { id: idOf(n), type: n.type, title: n.title, message: n.message || "",
    link: n.link || "", linkLabel: n.link_label || "", jobId: n.job_id, createdAt: n.created_at };
}

export const DEFAULT_SITE = {
  brandName: "NURSE", brandHighlight: "SATHI",
  headerTagline: "NORCET • AIIMS • ESIC • RRB Target", showLiveBadge: true,
  announcement: "", announcementLink: "", heroEmoji: "👩‍⚕️",
  heroEmblemText: "Target High", heroKicker: "Nursing Officer in the Making",
  heroSubtitle: "AIIMS TARGET HIGH", heroRibbon: "Being a Part of Nurses' Future",
  heroDescription: "Your Trusted Platform for Nursing Exam Preparation",
  modulesTitle: "Preparation Modules", modulesBadge: "NORCET 2026 Ready",
  modules: [
    { label: "Mock Tests", sub: "Live Series", icon: "FileCheck2", color: "blue", link: "/tests" },
    { label: "PYQs", sub: "Memory Based", icon: "Clock", color: "rose", link: "/tests?kind=pyq" },
    { label: "Study Notes", sub: "Gold Standard", icon: "BookOpen", color: "emerald", link: "/notes" },
    { label: "Performance", sub: "Rank & Metrics", icon: "TrendingUp", color: "orange", link: "/performance" },
    { label: "Video Classes", sub: "Live & Recorded", icon: "Video", color: "pink", link: "/classes" },
    { label: "Explanations", sub: "Why Wrong?", icon: "HelpCircle", color: "sky", link: "/explanations" },
  ],
  featuredTitle: "Featured Live Tests", showJobsOnHome: true, jobsTitle: "Latest Job Alerts",
  mottoText: "🩺 \"Har Kadam Pe Aapka Sathi — Nurse Sathi\"",
  mottoSub: "Detailed Solutions • Instant All-India Rank • Clinical Tips",
  examCategories: ["NORCET", "AIIMS", "ESIC", "RRB", "Other Nursing"],
  cutoffLabel: "NORCET 2026 Expected Cut-Off Benchmark", cutoffPercent: 50, contactEmail: "",
  premiumTitle: "Nurse Sathi Premium", premiumPrice: "",
  premiumPlans: [
    { id: "3m", name: "3 Months", days: 90, price: 299 },
    { id: "6m", name: "6 Months", days: 180, price: 499 },
    { id: "1y", name: "1 Year", days: 365, price: 799 },
  ],
  premiumBenefits: ["All Premium video lectures", "All Premium test series", "Premium notes and class PDFs"],
  premiumHowTo: "Want to pay another way? Call or WhatsApp the helpline. Your Premium is turned on within a few hours.",
  helpline: "8290712098",
};

export async function handleContentApi(request, db, env) {
  const url = new URL(request.url), path = url.pathname, method = request.method;
  if (!["/api/settings", "/api/notes", "/api/classes", "/api/jobs", "/api/notifications", "/api/notifications/seen"].includes(path)
      && !/^\/api\/jobs\/\d+$/.test(path)) return null;

  if (path === "/api/settings" && method === "GET") {
    const row = await db.collection("settings").findOne({ key: "site" });
    return json({ site: { ...DEFAULT_SITE, ...(row ? parsed(row.value, {}) : {}) } });
  }

  if (path === "/api/notes" && method === "GET") {
    const user = await optionalUser(request, db, env.JWT_SECRET);
    const rows = await db.collection("notes").find({ is_published: { $in: [true, 1, "1"] } })
      .sort({ sort_order: 1, _id: -1 }).toArray();
    const { category, subject, chapter, q } = Object.fromEntries(url.searchParams);
    let list = await Promise.all(rows.map(async (n) => ({ dto: await noteDto(n, user, env), search: [n.title, n.subject, n.chapter, n.content, parsed(n.key_points, []).join(" ")].join(" ").toLowerCase() })));
    if (category && category !== "all") list = list.filter((x) => x.dto.category === category);
    if (subject && subject !== "All") list = list.filter((x) => x.dto.subject.toLowerCase() === subject.toLowerCase());
    if (chapter && chapter !== "All") list = list.filter((x) => x.dto.chapter.toLowerCase() === chapter.toLowerCase());
    if (q) list = list.filter((x) => x.search.includes(q.toLowerCase()));
    return json({ notes: list.map((x) => x.dto) });
  }

  if (path === "/api/classes" && method === "GET") {
    const user = await optionalUser(request, db, env.JWT_SECRET);
    const rows = await db.collection("classes").find({ is_published: { $in: [true, 1, "1"] } })
      .sort({ sort_order: 1, _id: -1 }).toArray();
    let list = rows;
    const { type, status, subject, q, access, view } = Object.fromEntries(url.searchParams);
    const free = (r) => r.is_free === undefined || r.is_free === null || bool(r.is_free);
    if (access === "free") list = list.filter(free);
    if (access === "premium") list = list.filter((r) => !free(r));
    if (view === "live") list = list.filter((r) => ["live", "upcoming"].includes(r.status) || r.type === "live");
    if (view === "recorded") list = list.filter((r) => r.status === "recorded");
    if (type && type !== "all") list = list.filter((r) => r.type === type);
    if (status && status !== "all") list = list.filter((r) => r.status === status);
    if (subject && subject !== "All") list = list.filter((r) => (r.subject || "").toLowerCase() === subject.toLowerCase());
    if (q) list = list.filter((r) => [r.title, r.subject, r.chapter, r.instructor, r.description].join(" ").toLowerCase().includes(q.toLowerCase()));
    const total = list.length;
    let page = 1, limit = total;
    if (url.searchParams.has("limit")) {
      limit = Math.min(60, Math.max(1, Number(url.searchParams.get("limit")) || 24));
      page = Math.max(1, Number(url.searchParams.get("page")) || 1);
      list = list.slice((page - 1) * limit, page * limit);
    }
    return json({ classes: await Promise.all(list.map((r) => classDto(r, user, env))), total, page, limit,
      hasMore: page * limit < total, subjects: [...new Set(rows.map((r) => r.subject).filter(Boolean))],
      hasPremium: rows.some((r) => !free(r)) });
  }

  if (path === "/api/jobs" && method === "GET") {
    const limit = Math.min(50, Math.max(1, Number(url.searchParams.get("limit")) || 20));
    const page = Math.max(1, Number(url.searchParams.get("page")) || 1);
    const status = url.searchParams.get("status") || "all", q = (url.searchParams.get("q") || "").trim().toLowerCase();
    const today = new Date().toISOString().slice(0, 10);
    const filter = { is_published: { $in: [true, 1, "1"] } };
    if (status === "open") filter.$or = [{ last_date: null }, { last_date: { $exists: false } }, { last_date: { $gte: today } }];
    if (status === "closed") filter.last_date = { $lt: today };
    let rows = await db.collection("jobs").find(filter).sort({ is_important: -1, created_at: -1, _id: -1 }).toArray();
    if (q) rows = rows.filter((r) => [r.title, r.organization, r.location].join(" ").toLowerCase().includes(q));
    const total = rows.length;
    return json({ jobs: rows.slice((page - 1) * limit, page * limit).map(jobDto), total, page, limit });
  }

  const jobMatch = path.match(/^\/api\/jobs\/(\d+)$/);
  if (jobMatch && method === "GET") {
    const id = Number(jobMatch[1]);
    const job = await db.collection("jobs").findOne({ $and: [{ is_published: { $in: [true, 1, "1"] } }, { $or: [{ _id: id }, { id }] }] });
    return job ? json({ job: jobDto(job) }) : json({ error: "Job not found." }, 404);
  }

  if (path === "/api/notifications" && method === "GET") {
    const user = await optionalUser(request, db, env.JWT_SECRET);
    const rows = await db.collection("notifications").find({})
      .sort({ created_at: -1, _id: -1 }).limit(30).toArray();
    let unread = 0;
    if (user) {
      const u = await db.collection("users").findOne({ _id: user._id }, { projection: { notif_seen_at: 1 } });
      const seen = u?.notif_seen_at;
      unread = await db.collection("notifications").countDocuments(seen ? { created_at: { $gt: seen } } : {});
    }
    return json({ notifications: rows.map(notificationDto), unread });
  }

  if (path === "/api/notifications/seen" && method === "POST") {
    const user = await optionalUser(request, db, env.JWT_SECRET);
    if (!user) return json({ error: "Please log in to continue." }, 401);
    await db.collection("users").updateOne({ _id: user._id }, { $set: { notif_seen_at: new Date() } });
    return json({ ok: true });
  }
  return null;
}
