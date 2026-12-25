import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../lib/api.js';
import { loadZip, saveZip } from '../lib/storage.js';
import { getZipEntry, setZipEntry, zipEntries, releaseImages } from '../lib/zipCache.js';
import { parseArchive, resolvePath } from './archive.js';
import { readDocument } from './content.js';
import useProblemJump from '../hooks/useProblemJump.js';
import useReadingSession, { positionKey } from './useReadingSession.js';
import useViewerLinks from './useViewerLinks.js';

const emptyView = {
  zipId: '',
  fileName: '',
  selectedPath: '',
  zipTree: null,
  pdfUrl: '',
  rendered: '',
  toc: [],
};

async function findArchive(path, activeId) {
  const contains = (entry) => entry?.zip.files[path] && !entry.zip.files[path].dir;
  if (contains(getZipEntry(activeId))) return activeId;
  for (const [id, entry] of zipEntries()) if (contains(entry)) return id;
  const matches = await api.findArchivesByFile(path);
  return matches?.[0]?.id;
}

// Fetch and parse only on cache misses. The caller owns the new image URLs
// until it either adds the entry to the cache or discards the stale request.
async function loadEntry({ id, file, fallbackName }, current, setProgress) {
  if (file && file.size > 1024 ** 3) throw new Error('ZIP too large — max 1 GB');
  const stored = file
    ? { blob: file, name: file.name }
    : await loadZip(id, (loaded, total) => {
        if (current()) setProgress({ loaded, total });
      });
  if (!current()) return null;
  if (!stored) throw new Error("Couldn't load the ZIP from the server");
  setProgress(null);
  return parseArchive(stored.blob, stored.name || fallbackName || '', current);
}

async function saveUpload(file, current, refreshStored, notify) {
  try {
    const id = await saveZip(file.name, file);
    if (current()) {
      if (id.startsWith('local_')) notify('Offline — saved on this device');
      refreshStored();
    }
    return id;
  } catch (error) {
    if (current()) notify('Upload failed — ' + error.message);
    return 'mem-' + Date.now();
  }
}

export default function useViewerNavigation(previewRef, setMdToast) {
  const [view, setView] = useState(emptyView);
  const [loading, setLoading] = useState(false);
  const [dlProgress, setProgress] = useState(null);
  const activeId = useRef('');
  const navSeq = useRef(0);
  const urls = useRef(new Set());
  const { saved, pdfState, readability, setReadability } = useReadingSession(view, previewRef);
  const { queueJump } = useProblemJump({
    previewRef,
    navSeqRef: navSeq,
    rendered: view.rendered,
    selectedPath: view.selectedPath,
    onToast: setMdToast,
  });

  // Track even URLs that were replaced before React committed a render.
  useEffect(() => {
    for (const url of urls.current)
      if (url !== view.pdfUrl) {
        URL.revokeObjectURL(url);
        urls.current.delete(url);
      }
  }, [view]);
  useEffect(
    () => () => {
      navSeq.current++;
      for (const url of urls.current) URL.revokeObjectURL(url);
      urls.current.clear();
    },
    [],
  );

  // Resolve the archive, read the document, then publish one complete view.
  // Stale requests may finish I/O but cannot replace the document or its progress.
  const open = useCallback(
    async ({
      id = activeId.current,
      path = '',
      file,
      refreshStored,
      lookup,
      archiveId,
      jump,
      page,
      hash,
      fallbackName,
    }) => {
      const seq = ++navSeq.current;
      const current = () => seq === navSeq.current;
      setLoading(Boolean(file || lookup || id !== activeId.current));
      setProgress(null);
      let pending;
      try {
        if (lookup) {
          id = archiveId || (await findArchive(path, activeId.current));
          if (!current()) return;
          if (!id) throw new Error("Couldn't find the document for this " + lookup);
        }
        let entry = file ? null : getZipEntry(id);
        if (!entry) {
          pending = await loadEntry({ id, file, fallbackName }, current, setProgress);
          if (!pending || !current()) return;
          entry = pending;
          if (file) id = await saveUpload(file, current, refreshStored, setMdToast);
          if (!current()) return;
        }
        const doc = path ? await readDocument(entry, path) : {};
        if (!current()) return;
        if (pending) {
          setZipEntry(id, entry, activeId.current);
          pending = null;
        }
        const position = pdfState.current[positionKey(id, path)];
        const target = Number(page || jump?.ref);
        const pdfUrl = doc.pdf ? URL.createObjectURL(doc.pdf) : '';
        if (pdfUrl) urls.current.add(pdfUrl);
        activeId.current = id;
        setView({
          zipId: id,
          fileName: entry.fileName,
          zipTree: entry.tree,
          selectedPath: path,
          rendered: doc.html || '',
          toc: doc.toc || [],
          pdfUrl,
          hash,
          jump,
          pdfInitialPage: target || position?.page || null,
          initialScrollTop: target ? undefined : position?.scrollTop,
        });
        if (jump && doc.html) queueJump(jump, seq);
        return true;
      } catch (error) {
        if (current()) setMdToast(error.message || 'Failed to open the document');
      } finally {
        if (pending) releaseImages(pending.blobs);
        if (current()) {
          setLoading(false);
          setProgress(null);
        }
      }
    },
    [pdfState, queueJump, setMdToast],
  );

  useEffect(() => {
    if (saved.zipId) open({ id: saved.zipId, path: saved.selectedPath, fallbackName: saved.fileName });
  }, [saved, open]);
  const openProblem = useCallback(
    (jump) => open({ lookup: 'problem', archiveId: jump.archiveId, path: jump.doc_path, jump }),
    [open],
  );
  useViewerLinks(view, open, openProblem, navSeq);

  async function uploadFiles(files, refreshStored) {
    const zips = files.filter((f) => /\.zip$/i.test(f.name));
    let count = 0;
    for (const file of zips) {
      const expected = navSeq.current + 1;
      if (await open({ file, refreshStored })) count++;
      if (navSeq.current !== expected) return;
    }
    if (count > 1 && count === zips.length) setMdToast('⇪ ' + count + ' ZIPs uploaded — the last one is open');
  }
  const navigateTo = useCallback(
    (href) => {
      const [path, hash] = href.split('#');
      const dir = view.selectedPath.slice(0, view.selectedPath.lastIndexOf('/') + 1);
      open({ path: resolvePath(dir, path), hash });
    },
    [view.selectedPath, open],
  );
  const openFile = useCallback((node) => open({ path: node.path }), [open]);
  return {
    ...view,
    loading,
    dlProgress,
    readability,
    setReadability,
    activeId,
    uploadFiles,
    openProblem,
    openFile,
    openArchive: (id) => open({ id }),
    navigateTo,
  };
}
