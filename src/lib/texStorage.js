import { libraryItems } from './texTools.js';

export const key = 'calc.tex.v1';
export const backupKey = key + '.recovery';

export function remember(history, tex, macros) {
  if (!tex.trim() || tex.length > 20000) return history;
  return [{ tex, macros }, ...history.filter((v) => v.tex !== tex || v.macros !== macros)].slice(0, 25);
}

// Be strict about JSON imports, but recover individual records from local storage.
export function readSnapshot(raw) {
  const state = { draft: '', stars: [], recent: [], library: [], history: [], macroText: '' };
  let damaged = false;
  if (raw === null) return { state, damaged };
  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    return { state, damaged: true };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data) || !Array.isArray(data.library))
    damaged = true;
  for (const name of ['draft', 'macroText']) {
    if (typeof data?.[name] === 'string') state[name] = data[name];
    else if (data?.[name] !== undefined) damaged = true;
  }
  for (const name of ['stars', 'recent', 'history', 'library']) {
    const list = data?.[name];
    if (!Array.isArray(list)) {
      if (list !== undefined) damaged = true;
      continue;
    }
    for (const item of list) {
      if (name === 'library') {
        try {
          state.library.push(libraryItems([item])[0]);
        } catch {
          damaged = true;
        }
      } else if (name === 'history') {
        if (typeof item?.tex === 'string' && (item.macros === undefined || typeof item.macros === 'string'))
          state.history.push({ tex: item.tex, macros: item.macros || '' });
        else damaged = true;
      } else if (typeof item === 'string') state[name].push(item);
      else damaged = true;
    }
  }
  return { state, damaged };
}

export function openSession(getStorage = () => window.localStorage) {
  let raw;
  try {
    raw = getStorage().getItem(key);
  } catch {
    /* Keep the editor usable without storage. */
  }
  const { state, damaged } = readSnapshot(raw ?? null);
  let needsBackup = damaged;
  let pristine = !damaged;
  const unavailable = 'Changes are only in this tab. Copy the source and export your library before leaving.';
  return {
    state,
    damaged,
    save(next, draft = next.draft) {
      if (raw === undefined) return unavailable;
      try {
        const storage = getStorage();
        if (storage.getItem(key) !== raw) return 'Another tab changed your data. ' + unavailable;
        // Preserve the original bytes while just reading, including older formats.
        if (pristine && next === state && draft === state.draft) return '';
        pristine = false;
        if (needsBackup) {
          const previous = storage.getItem(backupKey);
          if (previous !== null && previous !== raw)
            return 'An earlier recovery copy already exists. ' + unavailable;
          if (previous === null) storage.setItem(backupKey, raw);
          needsBackup = false;
        }
        const text = JSON.stringify({ ...next, draft });
        if (text !== raw) storage.setItem(key, text);
        raw = text;
        return '';
      } catch {
        return unavailable;
      }
    },
  };
}
