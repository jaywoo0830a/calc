export const clean = (s) =>
  String(s ?? '')
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ');
export const normalize = (s) => clean(s).toLowerCase();
export const modes = ['Meaning', 'Word', 'Cloze', 'Context'];
export const ratings = ['Again', 'Hard', 'Good', 'Easy'];
export function mask(text, word) {
  if (!word) return text;
  const literal = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return text.replace(new RegExp('(^|[^\\p{L}\\p{N}])' + literal + '(?![\\p{L}\\p{N}])', 'giu'), '$1_____');
}
export function question(card, mode) {
  const examples = [card.context?.sentence, card.example].filter(Boolean);
  const example = (mode === 'Cloze' ? examples.find((s) => mask(s, card.word) !== s) : examples[0]) || '';
  const hidden = mask(example, card.word);
  const typed = mode === 'Word' || mode === 'Cloze';
  if ((mode === 'Cloze' && hidden === example) || (mode === 'Context' && !example)) return null;
  const prompt = { Meaning: card.word, Word: mask(card.meaning, card.word), Cloze: hidden, Context: example }[
    mode
  ];
  return { prompt, typed, answer: typed ? card.word : card.meaning };
}
export function indexLibrary(data, now, pending = []) {
  const queued = new Set(pending.map((r) => r.id));
  const words = new Map(data.words.map((w) => [w.word, { ...w, cards: [], sources: [] }]));
  const sources = new Map(data.sources.map((s) => [s.id, s]));
  for (const s of data.sources) words.get(s.word)?.sources.push(s);
  const cards = data.senses.map((s) => {
    const waiting = queued.has(s.id);
    const card = {
      ...s,
      waiting,
      context: sources.get(s.source),
      fresh: !s.reps && !waiting,
      dueNow: s.reps > 0 && s.due <= now && !waiting,
      difficult: s.rating === 'Again' || s.rating === 'Hard' || (s.misses >= 2 && s.misses * 3 >= s.reps),
    };
    words.get(s.word)?.cards.push(card);
    return card;
  });
  const due = cards.filter((c) => c.dueNow).sort((a, b) => a.due - b.due);
  const fresh = cards.filter((c) => c.fresh);
  const difficult = cards.filter((c) => c.difficult);
  const inbox = [...words.values()].filter((w) => !w.cards.length);
  return { words, cards, due, fresh, difficult, inbox };
}
export function matches(w, q) {
  return (
    !q ||
    [
      w.word,
      ...w.cards.flatMap((c) => [c.meaning, c.topic, c.example, c.related]),
      ...w.sources.flatMap((s) => [s.filePath, s.sentence]),
    ].some((v) => normalize(v).includes(normalize(q)))
  );
}
export function when(ms, now = Date.now()) {
  if (!ms) return 'New';
  if (ms <= now) return 'Due now';
  const minutes = Math.ceil((ms - now) / 60000);
  if (minutes < 60) return 'In ' + minutes + ' min';
  if (minutes < 1440) return 'In ' + Math.ceil(minutes / 60) + ' hr';
  return new Date(ms).toLocaleDateString('en', { month: 'short', day: 'numeric' });
}
export function days(reviews, now) {
  const counts = new Map();
  for (const r of reviews) {
    const key = new Date(r.reviewed).toDateString();
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  return Array.from({ length: 84 }, (_, i) => {
    const date = new Date(now);
    date.setDate(date.getDate() + i - 83);
    return { date: date.toDateString(), count: counts.get(date.toDateString()) || 0 };
  });
}
