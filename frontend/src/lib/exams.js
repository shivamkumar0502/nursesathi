// Test series exam categories. Matching is exact; any test whose exam is not
// one of the other categories is shown under the last one ("Other Nursing").
export const DEFAULT_EXAM_CATEGORIES = ['NORCET', 'AIIMS', 'ESIC', 'RRB', 'Other Nursing'];

export function examCategories(site) {
  const list = site?.examCategories;
  return Array.isArray(list) && list.length ? list : DEFAULT_EXAM_CATEGORIES;
}

export function testInCategory(test, category, categories) {
  if (!category || category === 'All') return true;
  const exam = String(test.examType || '')
    .trim()
    .toLowerCase();
  const cat = category.toLowerCase();
  if (exam === cat) return true;
  const isCatchAll = /other/i.test(category) && category === categories[categories.length - 1];
  return isCatchAll && !categories.some((c) => c.toLowerCase() === exam);
}
