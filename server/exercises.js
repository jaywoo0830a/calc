import { randomUUID } from 'node:crypto';
import { createEmptyCard, fsrs, Rating } from 'ts-fsrs';

const scheduler = fsrs({ enable_fuzz: false });
function requireValue(ok, message = 'Invalid problem data.', status = 400) {
  if (!ok) throw Object.assign(new Error(message), { status });
}
function string(value, max) {
  requireValue(typeof value === 'string' && value.length <= max);
  return value;
}
function origin(input) {
  const { archiveId, doc_path, kind, page, rects, ref } = input;
  requireValue(string(archiveId, 300) && string(doc_path, 2048) && ['markdown', 'pdf', 'area'].includes(kind));
  const base = { archiveId, archiveName: string(input.archiveName || '', 500), doc_path, kind };
  if (kind === 'markdown') {
    let anchor;
    try {
      anchor = JSON.parse(string(ref, 4096));
    } catch {}
    requireValue(
      anchor &&
        Number.isSafeInteger(anchor.start) &&
        Number.isSafeInteger(anchor.end) &&
        anchor.start >= 0 &&
        anchor.end > anchor.start,
      'Select a passage in the document.',
    );
    return { ...base, ref, page: 0, offset: anchor.start, location: [anchor.start, anchor.end] };
  }
  requireValue(
    Number.isSafeInteger(page) && page > 0 && Array.isArray(rects) && rects.length && rects.length <= 512,
    'Select a smaller region on a single page.',
  );
  const boxes = rects.map(({ x, y, w, h }) => {
    requireValue(
      [x, y, w, h].every(Number.isFinite) &&
        x >= 0 &&
        y >= 0 &&
        w > 0 &&
        h > 0 &&
        x + w <= 1.0001 &&
        y + h <= 1.0001,
    );
    return { x, y, w, h };
  });
  const first = boxes[0],
    last = boxes.at(-1);
  return {
    ...base,
    ref: String(page),
    page,
    rects: boxes,
    offset: first.y,
    location: [page, ...[first.x, first.y, last.x + last.w, last.y + last.h].map((n) => Math.round(n * 1000))],
  };
}
function attempt(input, at, id = randomUUID()) {
  const { status } = input;
  requireValue(['correct', 'wrong', 'unsure'].includes(status), 'Choose an outcome.');
  const rating = status === 'wrong' ? 'Again' : status === 'unsure' ? 'Hard' : input.rating || 'Good';
  requireValue(status !== 'correct' || ['Hard', 'Good', 'Easy'].includes(rating));
  const reason = status === 'wrong' ? input.reason || '' : '';
  requireValue(['', 'Concept', 'Calculation', 'Misread', 'Strategy', 'Recall', 'Time', 'Other'].includes(reason));
  const seconds = input.seconds ?? null;
  requireValue(seconds === null || (Number.isSafeInteger(seconds) && seconds >= 0 && seconds <= 86400));
  return { id, at, status, rating, reason, note: string(input.note || '', 2000).trim(), seconds };
}
function schedule(previous, event) {
  const now = new Date(event.at);
  return scheduler.next(previous || createEmptyCard(now), now, Rating[event.rating]).card;
}
export function createExercises(db) {
  // Only constant SQL is passed here. Reuse prepared statements across requests.
  const queries = new Map();
  function statement(sql) {
    if (!queries.has(sql)) queries.set(sql, db.prepare(sql));
    return queries.get(sql);
  }
  db.pragma('foreign_keys = ON');
  db.exec(`
 CREATE TABLE IF NOT EXISTS exercises (
 id TEXT PRIMARY KEY, anchor TEXT UNIQUE NOT NULL, source TEXT NOT NULL, text TEXT NOT NULL,
 saved INTEGER NOT NULL, revision INTEGER NOT NULL, updated TEXT NOT NULL, card TEXT);
 CREATE TABLE IF NOT EXISTS exercise_attempts(
 id TEXT PRIMARY KEY,exercise TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE,
 entry TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS exercise_history ON exercise_attempts(exercise);
 CREATE TABLE IF NOT EXISTS exercise_requests(id TEXT PRIMARY KEY,exercise TEXT NOT NULL REFERENCES exercises(id) ON DELETE CASCADE);
 `);
  const history = (id) =>
    statement('SELECT entry FROM exercise_attempts WHERE exercise=? ORDER BY rowid')
      .all(id)
      .map((r) => JSON.parse(r.entry));
  function present(row, events) {
    const { source, card, anchor, saved, ...data } = row;
    return {
      ...data,
      ...JSON.parse(source),
      saved: !!saved,
      history: events,
      status: events.at(-1)?.status || 'untried',
      due: card ? JSON.parse(card).due : null,
    };
  }
  const get = (id) => statement('SELECT * FROM exercises WHERE id=?').get(id);
  const list = db.transaction(() => {
    const groups = new Map();
    for (const r of statement('SELECT exercise,entry FROM exercise_attempts ORDER BY rowid').all()) {
      if (!groups.has(r.exercise)) groups.set(r.exercise, []);
      groups.get(r.exercise).push(JSON.parse(r.entry));
    }
    return statement('SELECT * FROM exercises ORDER BY updated DESC')
      .all()
      .map((row) => present(row, groups.get(row.id) || []));
  });
  const write = db.transaction((input, now = new Date()) => {
    const { action, requestId } = input;
    requireValue(string(requestId, 100));
    const replay = statement('SELECT exercise FROM exercise_requests WHERE id=?').get(requestId);
    if (replay) return present(get(replay.exercise), history(replay.exercise));
    const at = now.toISOString();
    let id = input.id;
    if (action === 'capture') {
      const { location, ...source } = origin(input);
      const anchor = JSON.stringify([source.archiveId, source.doc_path, source.kind, location]);
      const existing = statement('SELECT id FROM exercises WHERE anchor=?').get(anchor);
      if (existing) return { ...present(get(existing.id), history(existing.id)), existing: true };
      const text = string(input.text, 30000).trim();
      requireValue(text, 'Give this problem a name.');
      if (input.preview) {
        requireValue(
          source.kind === 'area' && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(string(input.preview, 90000)),
        );
        source.preview = input.preview;
      }
      id = randomUUID();
      statement('INSERT INTO exercises VALUES(?,?,?,?,?,0,?,NULL)').run(
        id,
        anchor,
        JSON.stringify(source),
        text,
        +!!input.saved,
        at,
      );
    }
    const row = get(id);
    requireValue(row, 'Problem not found.', 404);
    requireValue(
      action === 'capture' || row.revision === input.revision,
      'This problem changed. Refresh and try again.',
      409,
    );
    let saved = row.saved,
      card = JSON.parse(row.card);
    if (action === 'save') saved = +!!input.saved;
    else if (action === 'attempt' || action === 'capture') {
      if (action === 'attempt' || input.status) {
        const event = attempt(input, at);
        card = schedule(card, event);
        statement('INSERT INTO exercise_attempts VALUES(?,?,?)').run(event.id, id, JSON.stringify(event));
      } else requireValue(saved);
    } else if (action === 'edit' || action === 'undo') {
      const events = history(id);
      const old = events.find((e) => e.id === input.attemptId);
      requireValue(old, 'Attempt not found.', 404);
      if (action === 'undo') {
        requireValue(old === events.at(-1), 'Only the latest attempt can be undone.', 409);
        statement('DELETE FROM exercise_attempts WHERE id=?').run(old.id);
      } else {
        const entry = attempt(input, old.at, old.id);
        statement('UPDATE exercise_attempts SET entry=? WHERE id=?').run(JSON.stringify(entry), old.id);
      }
      card = history(id).reduce(schedule, null);
    } else requireValue(false);
    statement('UPDATE exercises SET saved=?,revision=revision+1,updated=?,card=? WHERE id=?').run(
      saved,
      at,
      card ? JSON.stringify(card) : null,
      id,
    );
    statement('INSERT INTO exercise_requests VALUES(?,?)').run(requestId, id);
    return present(get(id), history(id));
  });
  return { list, write, remove: (id) => statement('DELETE FROM exercises WHERE id=?').run(id) };
}
export function registerExercises(app, store, gate) {
  app.get('/problems', (_, res) => res.json(store.list()));
  app.post('/problems', (req, res) => {
    try {
      res.json(store.write(req.body || {}));
    } catch (e) {
      res.status(e.status || 500).json({ error: e.status ? e.message : 'Could not save this problem.' });
    }
  });
  app.delete('/problems/:id', gate, (req, res) => {
    store.remove(req.params.id);
    res.json({ ok: true });
  });
}
