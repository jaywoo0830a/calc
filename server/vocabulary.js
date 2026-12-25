import { randomUUID } from 'node:crypto';
import { fsrs, Rating, createEmptyCard } from 'ts-fsrs';

const scheduler = fsrs({ enable_fuzz: false });
const check = (ok, message, status = 400) => {
  if (!ok) throw Object.assign(new Error(message), { status });
};
function text(value, limit, required = false) {
  const clean = String(value ?? '')
    .normalize('NFC')
    .trim()
    .replace(/\s+/g, ' ');
  check(clean.length <= limit && (!required || clean), 'Check required fields and text length.');
  return clean;
}
function term(value) {
  const word = text(value, 100, true).toLowerCase();
  check(/[\p{L}\p{N}]/u.test(word), 'Enter a word or phrase.');
  return word;
}
export function createVocabulary(db) {
  db.pragma('foreign_keys = ON');
  db.exec(`
    CREATE TABLE IF NOT EXISTS lex_words (
      word TEXT PRIMARY KEY, created INTEGER NOT NULL, last INTEGER NOT NULL, hits INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS lex_sources (
      id TEXT PRIMARY KEY, word TEXT NOT NULL REFERENCES lex_words ON DELETE CASCADE,
      archiveId TEXT NOT NULL, filePath TEXT NOT NULL, pageNumber INTEGER NOT NULL, ref TEXT NOT NULL,
      quote TEXT NOT NULL, sentence TEXT NOT NULL, seen INTEGER NOT NULL,
      UNIQUE(word,archiveId,filePath,pageNumber,ref,sentence)
    );
    CREATE TABLE IF NOT EXISTS lex_senses (
      id TEXT PRIMARY KEY, word TEXT NOT NULL REFERENCES lex_words ON DELETE CASCADE,
      meaning TEXT NOT NULL COLLATE NOCASE, topic TEXT NOT NULL, example TEXT NOT NULL, related TEXT NOT NULL,
      concept TEXT REFERENCES knowledge_nodes(id) ON DELETE SET NULL,
      source TEXT REFERENCES lex_sources(id) ON DELETE SET NULL,
      position INTEGER NOT NULL, version INTEGER NOT NULL DEFAULT 0,
      state TEXT, due INTEGER, reps INTEGER NOT NULL DEFAULT 0, rating TEXT, misses INTEGER NOT NULL DEFAULT 0,
      UNIQUE(word,meaning,topic)
    );
    CREATE TABLE IF NOT EXISTS lex_reviews (
      id TEXT PRIMARY KEY, sense TEXT NOT NULL REFERENCES lex_senses ON DELETE CASCADE,
      reviewed INTEGER NOT NULL, rating TEXT NOT NULL, mode TEXT NOT NULL, correct INTEGER, due INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS lex_history ON lex_reviews(sense,reviewed);
    CREATE INDEX IF NOT EXISTS lex_source_id ON lex_senses(source);
    CREATE INDEX IF NOT EXISTS lex_concept_id ON lex_senses(concept);
  `);
  const sql = (q) => db.prepare(q);
  const fields = 'id,word,meaning,topic,example,related,concept,source,position,version,due,reps,rating,misses';
  function snapshot() {
    return {
      words: sql('SELECT * FROM lex_words ORDER BY last DESC, word').all(),
      senses: sql('SELECT ' + fields + ' FROM lex_senses ORDER BY position,rowid').all(),
      sources: sql('SELECT * FROM lex_sources ORDER BY seen DESC').all(),
      concepts: sql('SELECT id,label FROM knowledge_nodes ORDER BY label COLLATE NOCASE').all(),
      reviews: sql('SELECT id,sense,reviewed,rating,mode,correct FROM lex_reviews ORDER BY reviewed DESC').all(),
    };
  }
  function ensure(word, now) {
    sql('INSERT INTO lex_words(word,created,last) VALUES(?,?,?) ON CONFLICT(word) DO NOTHING').run(word, now, now);
  }
  function find(id) {
    const row = sql('SELECT * FROM lex_senses WHERE id=?').get(id);
    check(row, 'Meaning removed. Refresh your library.', 404);
    return row;
  }
  function current(b) {
    const row = find(text(b.id, 64, true));
    check(b.version === row.version, 'This meaning changed elsewhere. Refresh before continuing.', 409);
    return row;
  }
  const lookup = db.transaction(({ word: input, source }) => {
    const word = term(input),
      now = Date.now();
    ensure(word, now);
    sql('UPDATE lex_words SET hits=hits+1,last=? WHERE word=?').run(now, word);
    if (source?.filePath) {
      const ref = String(source.ref || '');
      check(ref.length <= 2048 && (!ref || ref.startsWith('{')), 'Invalid document position.');
      const page = Number(source.pageNumber || 0);
      check(Number.isSafeInteger(page) && page >= 0, 'Invalid page number.');
      sql(`INSERT INTO lex_sources VALUES (?,?,?,?,?,?,?,?,?)
        ON CONFLICT(word,archiveId,filePath,pageNumber,ref,sentence) DO UPDATE SET seen=excluded.seen`).run(
        randomUUID(),
        word,
        text(source.archiveId, 200),
        String(source.filePath).slice(0, 2048),
        page,
        ref,
        text(source.quote, 100),
        text(source.sentence, 800, true),
        now,
      );
    }
    return sql('SELECT meaning,example,topic FROM lex_senses WHERE word=? ORDER BY position').all(word);
  });
  function save(b, importing = false) {
    const word = term(b.word),
      meaning = text(b.meaning, 1000, true),
      topic = text(b.topic, 80);
    const old = b.id ? current(b) : null;
    check(!old || old.word === word, 'Cannot move a meaning to a different word.');
    const duplicate = sql('SELECT id FROM lex_senses WHERE word=? AND meaning=? AND topic=?').get(
      word,
      meaning,
      topic,
    );
    if (importing && duplicate) return false;
    check(!duplicate || duplicate.id === old?.id, 'This meaning already exists in that topic.', 409);
    const source = text(b.source, 64) || null,
      concept = text(b.concept, 64) || null;
    check(
      !source || sql('SELECT 1 FROM lex_sources WHERE id=? AND word=?').get(source, word),
      'Select a source for this word.',
    );
    check(
      !concept || sql('SELECT 1 FROM knowledge_nodes WHERE id=?').get(concept),
      'Concept no longer available.',
    );
    ensure(word, Date.now());
    const args = [meaning, topic, text(b.example, 1000), text(b.related, 500), concept, source];
    if (old)
      sql(
        'UPDATE lex_senses SET meaning=?,topic=?,example=?,related=?,concept=?,source=?,version=version+1 WHERE id=?',
      ).run(...args, old.id);
    else
      sql(
        'INSERT INTO lex_senses (id,word,meaning,topic,example,related,concept,source,position) VALUES (?,?,?,?,?,?,?,?,(SELECT COALESCE(MAX(position),0)+1 FROM lex_senses WHERE word=?))',
      ).run(randomUUID(), word, ...args, word);
    return true;
  }
  function review(b) {
    const key = text(b.requestId, 100, true);
    const previous = sql('SELECT * FROM lex_reviews WHERE id=?').get(key);
    if (previous) {
      check(previous.sense === b.id && previous.rating === b.rating, 'Conflicting review request.', 409);
      return;
    }
    const row = current(b);
    check(['Again', 'Hard', 'Good', 'Easy'].includes(b.rating), 'Choose a rating.');
    check(['Meaning', 'Word', 'Cloze', 'Context'].includes(b.mode), 'Invalid review mode.');
    const now = Date.now();
    const reviewed = Math.min(now, b.reviewed ?? now);
    check(Number.isSafeInteger(reviewed) && reviewed >= 0, 'Invalid review time.');
    const last = sql('SELECT MAX(reviewed) AS t FROM lex_reviews WHERE sense=?').get(row.id).t;
    const date = new Date(Math.max(reviewed, last || 0));
    const state = row.state ? JSON.parse(row.state) : createEmptyCard(date);
    const { card } = scheduler.next(state, date, Rating[b.rating]);
    const due = card.due.getTime();
    const correct = typeof b.correct === 'boolean' ? Number(b.correct) : null;
    sql('INSERT INTO lex_reviews VALUES (?,?,?,?,?,?,?)').run(key, row.id, +date, b.rating, b.mode, correct, due);
    sql(
      'UPDATE lex_senses SET state=?,due=?,rating=?,reps=reps+1,version=version+1,misses=misses+? WHERE id=?',
    ).run(JSON.stringify(card), due, b.rating, Number(b.rating === 'Again' || correct === 0), row.id);
  }
  const write = db.transaction((b) => {
    let imported;
    if (b.action === 'save') save(b);
    else if (b.action === 'review') {
      review(b);
      return {
        card: sql('SELECT ' + fields + ' FROM lex_senses WHERE id=?').get(b.id),
        event: sql('SELECT id,sense,reviewed,rating,mode,correct FROM lex_reviews WHERE id=?').get(b.requestId),
      };
    } else if (b.action === 'move') {
      const row = current(b);
      check(['up', 'down'].includes(b.direction), 'Invalid move.');
      const up = b.direction === 'up';
      const other = sql(
        'SELECT * FROM lex_senses WHERE word=? AND position ' +
          (up ? '< ? ORDER BY position DESC' : '> ? ORDER BY position') +
          ' LIMIT 1',
      ).get(row.word, row.position);
      check(other, 'Order changed. Refresh the library.', 409);
      const change = sql('UPDATE lex_senses SET position=?,version=version+1 WHERE id=?');
      change.run(row.position, other.id);
      change.run(other.position, row.id);
    } else if (b.action === 'import') {
      check(Array.isArray(b.rows) && b.rows.length > 0 && b.rows.length <= 5000, 'Import 1–5000 rows at a time.');
      imported = 0;
      for (const r of b.rows) {
        check(r && typeof r.word === 'string', 'Invalid import row.');
        if (!r.meaning) {
          ensure(term(r.word), Date.now());
          continue;
        }
        if (save({ ...r, id: null, source: null, concept: null }, true)) imported++;
      }
    } else check(false, 'Unknown vocabulary action.');
    return { ...snapshot(), imported };
  });
  const remove = db.transaction((b) => {
    if (b.type === 'all') sql('DELETE FROM lex_words').run();
    else if (b.type === 'word') sql('DELETE FROM lex_words WHERE word=?').run(term(b.word));
    else if (b.type === 'sense') sql('DELETE FROM lex_senses WHERE id=?').run(current(b).id);
    else if (b.type === 'source') sql('DELETE FROM lex_sources WHERE id=?').run(text(b.id, 64, true));
    else check(false, 'Unknown deletion.');
    return snapshot();
  });
  return { snapshot: db.transaction(snapshot), write, lookup, remove };
}
export function registerVocabulary(app, store, gate) {
  const handle = (fn) => (req, res) => {
    try {
      res.set('Cache-Control', 'no-store').json(fn(req.body ?? {}));
    } catch (e) {
      res.status(e.status || 500).json({ error: e.status ? e.message : 'Vocabulary operation failed.' });
    }
  };
  app.get(
    '/vocabulary',
    handle(() => store.snapshot()),
  );
  app.post('/vocabulary/lookup', handle(store.lookup));
  app.post('/vocabulary', handle(store.write));
  app.delete('/vocabulary', gate, handle(store.remove));
}
