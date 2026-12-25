import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';

const copyKey = 'calc.vocabulary.offline';
const prefix = 'calc.vocabulary.review.';
function readCopy() {
  try {
    const data = JSON.parse(localStorage.getItem(copyKey));
    return ['words', 'senses', 'sources', 'concepts', 'reviews'].every((k) => Array.isArray(data?.[k]))
      ? data
      : null;
  } catch {
    return null;
  }
}
export function offlineMeanings(word) {
  return readCopy()?.senses.filter((s) => s.word === word) || [];
}
function queue() {
  try {
    return Object.keys(localStorage)
      .filter((k) => k.startsWith(prefix))
      .map((k) => {
        try {
          return JSON.parse(localStorage.getItem(k));
        } catch {
          return null;
        }
      })
      .filter((r) => r?.action === 'review' && r.requestId && r.id)
      .sort((a, b) => a.reviewed - b.reviewed);
  } catch {
    return [];
  }
}
export default function useLibrary() {
  const [data, setData] = useState(readCopy);
  const [offline, setOffline] = useState(() => !navigator.onLine);
  const [pinned, setPinned] = useState(() => !!readCopy());
  const [pending, setPending] = useState(queue);
  const [error, fail] = useState('');
  const [notice, notify] = useState('');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const again = useRef(false);
  const run = useCallback(async (fn) => {
    if (lock.current) return false;
    lock.current = true;
    setBusy(true);
    fail('');
    notify('');
    try {
      await fn();
      return true;
    } catch (e) {
      fail(e.message || 'Unable to save. Please retry.');
      return false;
    } finally {
      lock.current = false;
      setBusy(false);
      if (again.current) {
        again.current = false;
        window.dispatchEvent(new Event('vocabulary:changed'));
      }
    }
  }, []);
  const accept = useCallback((next) => {
    setData(next);
    setOffline(false);
    if (!readCopy()) {
      setPinned(false);
      return;
    }
    try {
      localStorage.setItem(copyKey, JSON.stringify(next));
      setPinned(true);
    } catch {
      localStorage.removeItem(copyKey);
      setPinned(false);
      fail('Server changes saved. Offline copy removed because device storage is full.');
    }
  }, []);
  const refresh = useCallback(() => {
    if (lock.current) {
      again.current = true;
      return;
    }
    return run(async () => {
      if (!navigator.onLine) {
        setOffline(true);
        return;
      }
      let conflicts = 0;
      try {
        for (const item of queue()) {
          try {
            await api.updateVocabulary(item);
          } catch (e) {
            if (![404, 409].includes(e.status)) throw e;
            conflicts++;
          }
          localStorage.removeItem(prefix + item.requestId);
        }
        accept(await api.vocabulary());
      } catch (e) {
        setOffline(true);
        throw e;
      } finally {
        setPending(queue());
        if (conflicts)
          notify(conflicts + ' offline rating(s) skipped because those meanings changed or were removed.');
      }
    });
  }, [run, accept]);
  useEffect(() => {
    const off = () => setOffline(true);
    const storage = (e) => {
      if (e.key?.startsWith(prefix)) setPending(queue());
      if (e.key === copyKey) setPinned(!!readCopy());
    };
    refresh();
    window.addEventListener('storage', storage);
    window.addEventListener('online', refresh);
    window.addEventListener('offline', off);
    window.addEventListener('vocabulary:changed', refresh);
    return () => {
      window.removeEventListener('storage', storage);
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', off);
      window.removeEventListener('vocabulary:changed', refresh);
    };
  }, [refresh]);
  function pin() {
    try {
      if (pinned) {
        if (queue().length) throw Error('Reconnect and sync your ratings before removing this copy.');
        localStorage.removeItem(copyKey);
      } else localStorage.setItem(copyKey, JSON.stringify(data));
      setPinned(!pinned);
    } catch (e) {
      fail('Could not change offline storage. ' + e.message);
    }
  }
  function save(body, remove = false) {
    return run(async () => {
      const rating = body.action === 'review';
      const enqueue = () => {
        if (!readCopy()) throw Error('Rating not saved. Reconnect and try again.');
        localStorage.setItem(prefix + body.requestId, JSON.stringify(body));
        setPending(queue());
        setOffline(true);
      };
      if (rating && (offline || !navigator.onLine)) return enqueue();
      if (offline || !navigator.onLine) throw Error('Reconnect to change the library.');
      let result;
      try {
        result = await (remove ? api.deleteVocabulary(body) : api.updateVocabulary(body));
      } catch (e) {
        if (rating && !e.status && readCopy()) return enqueue();
        throw e;
      }
      if (rating) {
        accept({
          ...data,
          senses: data.senses.map((c) => (c.id === body.id ? result.card : c)),
          reviews: [result.event, ...data.reviews.filter((e) => e.id !== result.event.id)],
        });
      } else accept(result);
      if (body.action === 'import') notify('Added ' + result.imported + ' meanings. Existing meanings were kept.');
    });
  }
  return { data, save, refresh, offline, pinned, pin, pending, error, fail, notice, notify, busy };
}
