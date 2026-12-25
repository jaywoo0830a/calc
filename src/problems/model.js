export const results = {
  correct: ['✓', 'Correct'],
  wrong: ['✗', 'Wrong'],
  unsure: ['?', 'Unsure'],
  untried: ['○', 'Untried'],
};
export const reasons = ['Concept', 'Calculation', 'Misread', 'Strategy', 'Recall', 'Time', 'Other'];
export const stamp = (value) =>
  new Date(value).toLocaleString('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export const isDue = (p, now = Date.now()) => p.due && Date.parse(p.due) <= now;
export const wrongs = (p) => p.history.filter((a) => a.status === 'wrong').length;
export const source = (p) => [p.archiveName, p.doc_path, p.page ? 'p. ' + p.page : ''].filter(Boolean).join(' · ');
export const duration = (s) => Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
export const shortcuts = { 1: 'correct', 2: 'wrong', 3: 'unsure', b: 'save' };
export function stats(events) {
  const correct = events.filter((e) => e.status === 'correct').length;
  const wrong = events.filter((e) => e.status === 'wrong').length;
  return {
    correct,
    wrong,
    unsure: events.filter((e) => e.status === 'unsure').length,
    accuracy: correct + wrong ? Math.round((100 * correct) / (correct + wrong)) + '%' : '—',
  };
}
export function select(
  items,
  { query = '', filter = 'All', sort = 'Document', scope = 'All archives', archiveId, doc_path, page, now },
) {
  const list = items.filter((p) => {
    if (scope !== 'All archives' && p.archiveId !== archiveId) return false;
    if (['Document', 'Page'].includes(scope) && p.doc_path !== doc_path) return false;
    if (scope === 'Page' && page !== p.page) return false;
    if (
      (filter === 'Due' && !isDue(p, now)) ||
      (filter === 'Saved' && !p.saved) ||
      (filter === 'Repeated' && wrongs(p) < 2)
    )
      return false;
    if (['Correct', 'Wrong', 'Unsure', 'Untried'].includes(filter) && filter.toLowerCase() !== p.status)
      return false;
    return [p.text, source(p), ...p.history.map((a) => a.note + ' ' + a.reason)]
      .join(' ')
      .toLowerCase()
      .includes(query.trim().toLowerCase());
  });
  const score = (p) => parseFloat(stats(p.history).accuracy);
  const order = (a, b) =>
    a.archiveId.localeCompare(b.archiveId) ||
    a.doc_path.localeCompare(b.doc_path, undefined, { numeric: true }) ||
    a.page - b.page ||
    a.offset - b.offset;
  return list.sort((a, b) => {
    switch (sort) {
      case 'Most mistakes':
        return wrongs(b) - wrongs(a) || order(a, b);
      case 'Recent':
        return (b.history.at(-1)?.at || '').localeCompare(a.history.at(-1)?.at || '');
      case 'Due first':
        return (a.due || 'z').localeCompare(b.due || 'z');
      case 'Lowest accuracy':
        return (isNaN(score(a)) ? 101 : score(a)) - (isNaN(score(b)) ? 101 : score(b));
      default:
        return order(a, b);
    }
  });
}
export function shuffle(list) {
  const copy = list.slice();
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}
export function normalized(rect, box) {
  const clamp = (x) => Math.max(0, Math.min(1, x));
  const x = clamp((rect.left - box.left) / box.width),
    y = clamp((rect.top - box.top) / box.height);
  return {
    x,
    y,
    w: clamp((rect.right - box.left) / box.width) - x,
    h: clamp((rect.bottom - box.top) / box.height) - y,
  };
}

// Group by local calendar days so crossing a DST boundary never drops a day.
export function weeklyHistory(events, now = new Date()) {
  const first = new Date(now.getFullYear(), now.getMonth(), now.getDate() - ((now.getDay() + 6) % 7) - 49);
  const weeks = Array.from({ length: 8 }, (_, index) => {
    const start = new Date(first);
    start.setDate(start.getDate() + index * 7);
    return { start, answers: [] };
  });
  for (const event of events) {
    const day = Date.parse(event.at);
    const week = weeks.findLast((w) => day >= w.start.getTime());
    if (week) week.answers.push(event);
  }
  return weeks.map(({ start, answers }) => ({ start, total: answers.length, ...stats(answers) }));
}
