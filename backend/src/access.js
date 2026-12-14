// Who can open what.
//   Free item    -> any logged-in student (free notes are open to everyone).
//   Premium item -> students with an active Premium plan, and admins.
const bool = (v) => v === true || v === 1 || v === '1';

const EXAM_CATEGORIES = ['NORCET', 'AIIMS', 'ESIC', 'RRB', 'Other Nursing'];

function hasPremium(user) {
  if (!user) return false;
  if (user.role === 'admin') return true;
  return Number(user.premiumUntil || 0) > Date.now();
}

// item must have an is_free column. publicIfFree: free items need no login.
function accessFor(item, user, { publicIfFree = false } = {}) {
  const isFree = item.is_free === undefined || item.is_free === null ? true : bool(item.is_free);
  if (isFree && (publicIfFree || user)) return { isFree, canAccess: true, lockReason: null };
  if (!user) return { isFree, canAccess: false, lockReason: 'login' };
  if (isFree || hasPremium(user)) return { isFree, canAccess: true, lockReason: null };
  return { isFree, canAccess: false, lockReason: 'premium' };
}

module.exports = { hasPremium, accessFor, EXAM_CATEGORIES };
