export const relations = [
  'depends on',
  'explains',
  'causes',
  'is an example of',
  'generalizes',
  'analogous to',
  'contrasts with',
  'equivalent to',
  'related to',
];
export const sourceOf = (n) => n.filePath || '';
export const other = (e, id) => (e.source === id ? e.target : e.source);
export const when = (date) =>
  new Date(date).toLocaleString('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
export function buildIndex(data, now = Date.now()) {
  const { nodes, edges, attachments, problems } = data;
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const adj = new Map(nodes.map((n) => [n.id, []]));
  const items = new Map(nodes.map((n) => ['n:' + n.id, n]));
  for (const e of edges) {
    adj.get(e.source).push(e);
    adj.get(e.target).push(e);
    items.set('e:' + e.id, {
      ...e,
      label: [byId.get(e.source).label, e.relation, byId.get(e.target).label].join(' '),
    });
  }
  const cards = new Map(data.cards.map((c) => [c.subject, c]));
  const attached = new Map([...items.keys()].map((k) => [k, []]));
  const problemMap = new Map(problems.map((p) => [p.id, p]));
  for (const { subject, problem } of attachments)
    if (problemMap.has(problem)) attached.get(subject)?.push(problemMap.get(problem));
  const keys = [...items.keys()];
  const wrong = keys.filter((k) => attached.get(k).some((p) => p.status === 'wrong'));
  const weak = keys.filter((k) => ['Again', 'Hard'].includes(cards.get(k)?.rating));
  const due = keys
    .filter((k) => Date.parse(cards.get(k)?.due) <= now)
    .sort((a, b) => cards.get(a).due.localeCompare(cards.get(b).due));
  const fresh = keys.filter((k) => !cards.has(k));
  const priority = new Set(wrong);
  const order = (list) => list.sort((a, b) => Number(priority.has(b)) - Number(priority.has(a)));
  const newNodes = fresh.filter((k) => k.startsWith('n:'));
  const newEdges = fresh.filter((k) => k.startsWith('e:'));
  const mixed = [];
  for (let i = 0; i < Math.max(newNodes.length, newEdges.length); i++) {
    if (newNodes[i]) mixed.push(newNodes[i]);
    if (newEdges[i]) mixed.push(newEdges[i]);
  }
  const queue = [...order(due), ...order(mixed)];
  const isolated = nodes.filter((n) => !adj.get(n.id).length);
  const linked = nodes.filter((n) => adj.get(n.id).length);
  return { ...data, byId, items, adj, cards, attached, wrong, weak, due, fresh, queue, isolated, linked };
}
export function matches(n, query) {
  return [
    n.label,
    n.summary,
    n.quote,
    n.formula,
    n.boundary,
    n.example,
    n.intuition,
    n.reason,
    sourceOf(n),
    ...(n.tags || []),
  ]
    .join(' ')
    .toLowerCase()
    .includes(query.trim().toLowerCase());
}
export function suggestPair({ nodes, adj, isolated }, start) {
  const a = start || isolated[0] || nodes[0];
  const neighbors = new Set(adj.get(a.id).map((e) => other(e, a.id)));
  const options = nodes.filter((b) => b.id !== a.id && !neighbors.has(b.id));
  return [
    a,
    options.find((b) => a.tags?.length && b.tags?.length && !b.tags.some((t) => a.tags.includes(t))) ||
      options[0] ||
      nodes.find((b) => b.id !== a.id),
  ];
}
export function compareLinks(saved, guesses) {
  const same = (a, b) => a.source === b.source && a.target === b.target && a.relation === b.relation;
  return {
    matched: saved.filter((e) => guesses.some((g) => same(e, g))),
    missed: saved.filter((e) => !guesses.some((g) => same(e, g))),
    extra: guesses.filter((g) => !saved.some((e) => same(e, g))),
  };
}
