import { randomUUID } from 'node:crypto';
import { fsrs, createEmptyCard, Rating } from 'ts-fsrs';

const scheduler = fsrs({ enable_fuzz: false });
const ratings = new Map(['Again', 'Hard', 'Good', 'Easy'].map((name) => [name, Rating[name]]));

function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}

function text(value, max, required = false) {
  const str = String(value ?? '').trim();
  check(!required || str, 'A required field is empty.');
  check(str.length <= max, 'Maximum length is ' + max + ' characters.');
  return str;
}

export function createKnowledge(db) {
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS knowledge_nodes (
      id TEXT PRIMARY KEY, label TEXT NOT NULL, summary TEXT NOT NULL, details TEXT NOT NULL,
      filePath TEXT NOT NULL, pageNumber INTEGER NOT NULL, createdAt TEXT NOT NULL, updatedAt TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS concept_links (
      id TEXT PRIMARY KEY,
      source TEXT NOT NULL REFERENCES knowledge_nodes(id) ON DELETE CASCADE,
      target TEXT NOT NULL REFERENCES knowledge_nodes(id) ON DELETE CASCADE,
      relation TEXT NOT NULL COLLATE NOCASE, reason TEXT NOT NULL,
      updatedAt TEXT NOT NULL, CHECK(source <> target), UNIQUE(source,target,relation)
    );
    CREATE INDEX IF NOT EXISTS concept_link_target ON concept_links(target);
    CREATE TABLE IF NOT EXISTS concept_cards (
      subject TEXT PRIMARY KEY,
      node TEXT UNIQUE REFERENCES knowledge_nodes(id) ON DELETE CASCADE,
      link TEXT UNIQUE REFERENCES concept_links(id) ON DELETE CASCADE,
      state TEXT, due TEXT, rating TEXT, reps INTEGER NOT NULL DEFAULT 0,
      CHECK ((node IS NULL) <> (link IS NULL))
    );
    CREATE TABLE IF NOT EXISTS concept_reviews (
      id INTEGER PRIMARY KEY, subject TEXT NOT NULL REFERENCES concept_cards(subject) ON DELETE CASCADE,
      rating TEXT NOT NULL, confidence TEXT NOT NULL, reviewedAt TEXT NOT NULL, due TEXT NOT NULL
    );
    CREATE INDEX IF NOT EXISTS concept_review_history ON concept_reviews(subject,reviewedAt DESC);
    CREATE TABLE IF NOT EXISTS concept_problems (
      subject TEXT NOT NULL REFERENCES concept_cards(subject) ON DELETE CASCADE,
      problem TEXT NOT NULL REFERENCES problems(id) ON DELETE CASCADE,
      PRIMARY KEY (subject,problem)
    );
    CREATE INDEX IF NOT EXISTS concept_problem_id ON concept_problems(problem);
  `);
  function ensureCard(subject) {
    check(typeof subject === 'string', 'Invalid review subject.');
    const id = subject.slice(2);
    const node = subject.startsWith('n:');
    check(node || subject.startsWith('e:'), 'Unknown review subject.');
    check(
      db
        .prepare(node ? 'SELECT id FROM knowledge_nodes WHERE id=?' : 'SELECT id FROM concept_links WHERE id=?')
        .get(id),
      'This item no longer exists.',
      404,
    );
    db.prepare('INSERT OR IGNORE INTO concept_cards(subject,node,link) VALUES(?,?,?)').run(
      subject,
      node ? id : null,
      node ? null : id,
    );
    return db.prepare('SELECT * FROM concept_cards WHERE subject=?').get(subject);
  }
  const snapshot = db.transaction(() => {
    return {
      nodes: db
        .prepare('SELECT * FROM knowledge_nodes ORDER BY updatedAt DESC')
        .all()
        .map(({ details, ...n }) => ({ ...n, ...JSON.parse(details) })),
      edges: db.prepare('SELECT * FROM concept_links ORDER BY updatedAt DESC').all(),
      cards: db.prepare('SELECT subject,due,rating,reps FROM concept_cards WHERE reps>0').all(),
      history: db.prepare('SELECT * FROM concept_reviews ORDER BY id DESC LIMIT 100').all(),
      attachments: db.prepare('SELECT * FROM concept_problems').all(),
    };
  });

  function node(input) {
    const id = input.id || randomUUID();
    const old = db.prepare('SELECT * FROM knowledge_nodes WHERE id=?').get(id);
    if (input.id)
      check(old && old.updatedAt === input.updatedAt, 'This concept changed. Refresh before editing.', 409);
    const tags = [
      ...new Set((Array.isArray(input.tags) ? input.tags : []).map((t) => text(t, 64)).filter(Boolean)),
    ];
    check(tags.length <= 20, 'Use up to 20 collections per concept.');
    const details = {
      archiveId: text(input.archiveId, 255),
      tags,
      example: text(input.example, 2000),
      boundary: text(input.boundary, 2000),
      formula: text(input.formula, 1000),
      intuition: text(input.intuition, 2000),
      quote: text(input.quote, 5000),
      ref: text(input.ref, 2000),
    };
    const filePath = old?.filePath || text(input.filePath, 2048);
    const pageNumber = Number(input.pageNumber ?? old?.pageNumber ?? 1);
    check(Number.isSafeInteger(pageNumber) && pageNumber > 0, 'Use a positive page number.');
    const stamp = new Date(Math.max(Date.now(), old ? Date.parse(old.updatedAt) + 1 : 0)).toISOString();
    db.prepare(
      `INSERT INTO knowledge_nodes (id,label,summary,details,filePath,pageNumber,createdAt,updatedAt)
       VALUES (?,?,?,?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET label=excluded.label, summary=excluded.summary,
       details=excluded.details,updatedAt=excluded.updatedAt`,
    ).run(
      id,
      text(input.label, 200, true),
      text(input.summary, 2000),
      JSON.stringify(details),
      filePath,
      pageNumber,
      stamp,
      stamp,
    );
    return id;
  }
  function link(input) {
    const id = input.id || randomUUID();
    const source = text(input.source, 120, true),
      target = text(input.target, 120, true);
    const relation = text(input.relation, 64, true).replace(/\s+/g, ' ');
    const reason = text(input.reason, 2000);
    check(source !== target, 'Choose two different concepts.');
    check(
      db.prepare('SELECT count(*) AS n FROM knowledge_nodes WHERE id IN (?,?)').get(source, target).n === 2,
      'Concept not found.',
      404,
    );
    const symmetrical = ['contrasts with', 'related to', 'analogous to', 'equivalent to'].includes(
      relation.toLowerCase(),
    );
    const duplicate = db
      .prepare(
        `SELECT 1 FROM concept_links WHERE id<>? AND relation=?
      AND ((source=? AND target=?) OR (? AND source=? AND target=?))`,
      )
      .get(id, relation, source, target, +symmetrical, target, source);
    check(!duplicate, 'This connection already exists.', 409);
    const stamp = new Date(Math.max(Date.now(), (Date.parse(input.updatedAt) || 0) + 1)).toISOString();
    if (input.id) {
      const changed = db
        .prepare(
          'UPDATE concept_links SET reason=?,updatedAt=? WHERE id=? AND source=? AND target=? AND relation=? AND updatedAt=?',
        )
        .run(reason, stamp, id, source, target, relation, input.updatedAt ?? '');
      check(changed.changes, 'Connection changed. Refresh before editing.', 409);
    } else
      db.prepare('INSERT INTO concept_links VALUES(?,?,?,?,?,?)').run(id, source, target, relation, reason, stamp);
    return id;
  }

  function review({ subject, rating, confidence = '', reps }, now = new Date()) {
    check(ratings.has(rating), 'Invalid rating.');
    check(['', 'Unsure', 'Likely', 'Certain'].includes(confidence), 'Invalid confidence.');
    const row = ensureCard(subject);
    check(row.reps === reps, 'This item was already reviewed. Refresh to continue.', 409);
    const previous = row.state ? JSON.parse(row.state) : createEmptyCard(now);
    const { card } = scheduler.next(previous, now, ratings.get(rating));
    const due = card.due.toISOString();
    db.prepare('UPDATE concept_cards SET state=?,due=?,rating=?,reps=reps+1 WHERE subject=?').run(
      JSON.stringify(card),
      due,
      rating,
      subject,
    );
    db.prepare('INSERT INTO concept_reviews(subject,rating,confidence,reviewedAt,due) VALUES(?,?,?,?,?)').run(
      subject,
      rating,
      confidence,
      now.toISOString(),
      due,
    );
    return subject;
  }

  function attach({ problem, subject }) {
    ensureCard(subject);
    check(db.prepare('SELECT 1 FROM problems WHERE id=?').get(problem), 'Problem not found.', 404);
    db.prepare('INSERT OR IGNORE INTO concept_problems VALUES(?,?)').run(subject, problem);
  }
  const write = db.transaction((operation, input, now) => {
    let id;
    switch (operation) {
      case 'concept':
        id = node(input);
        if (input.problem) attach({ subject: 'n:' + id, problem: input.problem });
        if (input.connectFrom)
          link({ source: input.connectFrom, target: id, relation: input.relation, reason: input.reason });
        break;
      case 'capture':
        return {
          id: node({
            label: input.label,
            filePath: input.filePath,
            pageNumber: input.pageNumber,
            archiveId: input.archiveId,
          }),
        };
      case 'link':
        id = link(input);
        break;
      case 'review':
        id = review(input, now);
        break;
      case 'attach':
        attach(input);
        break;
      case 'detach':
        db.prepare('DELETE FROM concept_problems WHERE subject=? AND problem=?').run(input.subject, input.problem);
        break;
      case 'remove-link':
        db.prepare('DELETE FROM concept_links WHERE id=?').run(input.id);
        break;
      case 'remove-concept':
        db.prepare('DELETE FROM knowledge_nodes WHERE id=?').run(input.id);
        break;
      default:
        check(false, 'Unknown action.', 404);
    }
    return { id, ...snapshot() };
  });
  return { snapshot, write };
}

export function registerKnowledge(app, store, requireClearToken) {
  app.get('/knowledge', (_, res) => res.json(store.snapshot()));
  const action = (req, res) => {
    try {
      res.json(store.write(req.params.action, req.body ?? {}));
    } catch (e) {
      res.status(e.status || 500).json({ error: e.status ? e.message : 'Save failed. Please retry.' });
    }
  };
  app.post('/knowledge/:action', (req, res) => {
    if (!['concept', 'capture', 'link', 'review', 'attach', 'detach'].includes(req.params.action))
      return res.sendStatus(404);
    action(req, res);
  });
  app.delete('/knowledge/:action', requireClearToken, (req, res) => {
    if (!['remove-link', 'remove-concept'].includes(req.params.action)) return res.sendStatus(404);
    action(req, res);
  });
}
