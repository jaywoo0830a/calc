import { useCallback, useRef, useState, useEffect, useLayoutEffect } from 'react';
import {
  getAnnotations,
  saveAnnotation,
  annotationsMeta,
  getBookmarks,
  saveBookmark,
  deleteBookmark,
  bookmarksMeta,
  getConcepts,
  saveConcept,
  conceptsMeta,
} from '../../lib/storage.js';
import { planRecordSync } from '../../lib/pdfRecords.js';

const notes = { load: getAnnotations, save: saveAnnotation, meta: annotationsMeta };
const marks = { load: getBookmarks, save: saveBookmark, meta: bookmarksMeta, version: 'createdAt' };
const concepts = { load: getConcepts, save: saveConcept, meta: conceptsMeta };

export default function usePdfRecords(filePath, currentPage) {
  const [annotations, setAnnotations] = useCollection(filePath, notes);
  const [bookmarks, setBookmarks] = useCollection(filePath, marks);
  const [nodes, setConcepts] = useCollection(filePath, concepts);
  const bookmark = bookmarks.find((item) => item.pageNumber === currentPage);
  async function removeBookmark(id) {
    await deleteBookmark(id);
    setBookmarks((prev) => prev.filter((item) => item.id !== id));
  }
  async function toggleBookmark() {
    if (!filePath) return;
    if (bookmark) return removeBookmark(bookmark.id);
    const saved = await saveBookmark({ filePath, pageNumber: currentPage });
    setBookmarks((prev) => (prev.some((item) => item.id === saved.id) ? prev : [...prev, saved]));
  }
  return {
    annotations,
    setAnnotations,
    bookmarks,
    isBookmarked: !!bookmark,
    toggleBookmark,
    removeBookmark,
    concepts: nodes,
    setConcepts,
  };
}

function useCollection(filePath, store) {
  const [state, setState] = useState({ filePath, items: [] });
  // Reset during render so the new file never paints the previous file's records.
  if (state.filePath !== filePath) setState({ filePath, items: [] });
  const latest = useRef(state);
  useLayoutEffect(() => {
    latest.current = state;
  }, [state]);
  const update = useCallback(
    (change) => {
      setState((previous) => {
        if (previous.filePath !== filePath) return previous;
        const items = typeof change === 'function' ? change(previous.items) : change;
        return { filePath, items };
      });
    },
    [filePath],
  );
  useEffect(() => {
    if (!filePath) return;
    let stopped = false;
    let timer;
    async function sync(initial) {
      const snapshot = latest.current;
      const stale = () => stopped || latest.current !== snapshot;
      try {
        if (!initial) {
          if (document.hidden) return;
          const meta = await store.meta(filePath);
          if (stale() || !Array.isArray(meta?.items)) return;
          const { keep, upload, refresh } = planRecordSync(snapshot.items, meta, store.version);
          if (upload.length) await Promise.all(upload.map((item) => store.save(item)));
          if (stale()) return;
          if (!refresh) {
            if (keep.length !== snapshot.items.length) update(keep);
            return;
          }
        }
        const remote = await store.load(filePath);
        if (!stale() && Array.isArray(remote)) update(remote);
      } catch {
        // Keep the current document visible while offline.
      } finally {
        if (!stopped) timer = setTimeout(() => sync(false), 3000);
      }
    }
    sync(true);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [filePath, store, update]);
  return [state.items, update];
}
