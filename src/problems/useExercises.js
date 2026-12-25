import { useEffect, useRef, useState, useCallback } from 'react';
import { api } from '../lib/api.js';
import { results } from './model.js';
import { useNavigate } from 'react-router-dom';
function nonce() {
  return Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
}
export function useExercises(requireClear) {
  const [items, setItems] = useState([]);
  const [knowledge, setKnowledge] = useState(null);
  const [loading, load] = useState(true);
  const [busy, wait] = useState(false);
  const [error, fail] = useState('');
  const [editId, setEditId] = useState('');
  const [detail, show] = useState('');
  const [message, notify] = useState(null);
  const latest = useRef(null);
  const [now, tick] = useState(Date.now);
  const retry = useRef(),
    seq = useRef(0),
    lock = useRef(false);
  const navigate = useNavigate();
  const readFailed = useRef(false);
  const refresh = useCallback(async () => {
    if (lock.current) return;
    const current = ++seq.current;
    fail('');
    readFailed.current = false;
    load(true);
    retry.current = null;
    notify(null);
    latest.current = null;
    try {
      const [list, k] = await Promise.all([api.listProblems(), api.knowledge()]);
      if (seq.current === current) {
        setItems(list);
        setKnowledge(k);
      }
    } catch (e) {
      if (seq.current === current) {
        readFailed.current = true;
        fail(e.message);
      }
    } finally {
      if (seq.current === current) load(false);
    }
  }, []);
  useEffect(() => {
    refresh();
    const reconnect = () => {
      if (readFailed.current && !retry.current) refresh();
    };
    window.addEventListener('online', reconnect);
    const t = setInterval(() => tick(Date.now()), 20000);
    return () => {
      seq.current++;
      window.removeEventListener('online', reconnect);
      clearInterval(t);
    };
  }, [refresh]);
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(() => notify(null), 9000);
    return () => clearTimeout(t);
  }, [message]);
  const write = useCallback(async function send(body, after) {
    if (lock.current) return;
    // A retry must reuse the original key even when the first response was lost.
    const payload = body.requestId ? body : { ...body, requestId: nonce() };
    readFailed.current = false;
    lock.current = true;
    wait(true);
    fail('');
    notify(null);
    seq.current++;
    try {
      const p = await api.writeProblem(payload);
      setItems((list) => [p, ...list.filter((old) => old.id !== p.id)]);
      retry.current = null;
      tick(Date.now());
      const recorded = !p.existing && (body.action === 'attempt' || (body.action === 'capture' && body.status));
      const label = p.existing
        ? 'Already registered'
        : recorded
          ? results[p.status][1] + ' · Attempt ' + p.history.length
          : body.action === 'undo'
            ? 'Last attempt removed'
            : body.action === 'edit'
              ? 'Attempt updated'
              : p.saved
                ? 'Bookmarked'
                : 'Bookmark removed';
      latest.current = recorded ? p : null;
      notify({ label, p, recorded });
      if (p.existing) show(p.id);
      else after?.(p);
      return p;
    } catch (e) {
      fail(e.message === 'Failed to fetch' ? 'Could not confirm the save. Retry to check it safely.' : e.message);
      retry.current = () => send(payload, after);
    } finally {
      wait(false);
      lock.current = false;
      load(false);
    }
  }, []);
  const undo = useCallback(
    (p) => write({ action: 'undo', id: p.id, revision: p.revision, attemptId: p.history.at(-1).id }),
    [write],
  );
  useEffect(() => {
    const key = (e) => {
      if (
        !latest.current ||
        lock.current ||
        document.querySelector('.ex-review,.clear-gate') ||
        e.defaultPrevented ||
        e.shiftKey ||
        !(e.ctrlKey || e.metaKey) ||
        e.key.toLowerCase() !== 'z' ||
        e.target.closest?.('input,textarea,[contenteditable]')
      )
        return;
      e.preventDefault();
      undo(latest.current);
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [undo]);
  function remove(p) {
    if (lock.current) return;
    if (!confirm('Delete this problem and all its attempts?')) return;
    requireClear('Delete problem', async () => {
      if (lock.current) return;
      readFailed.current = false;
      lock.current = true;
      wait(true);
      try {
        await api.deleteProblem(p.id);
        latest.current = null;
        retry.current = null;
        fail('');
        show('');
        notify(null);
        setItems((old) => old.filter((n) => n.id !== p.id));
      } catch (e) {
        retry.current = null;
        fail(e.message);
      } finally {
        lock.current = false;
        wait(false);
      }
    });
  }
  function link(p) {
    navigate('/concepts', { state: { problem: p.id } });
  }
  const active = items.find((p) => p.id === detail);
  return {
    editId,
    setEditId,
    items,
    knowledge,
    busy,
    loading,
    error,
    readFailed: readFailed.current,
    refresh,
    repeat: retry.current,
    active,
    show,
    message,
    notify,
    now,
    write,
    remove,
    undo,
    link,
  };
}
