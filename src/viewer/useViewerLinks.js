import { useEffect, useRef } from 'react';
import { pushRecent, clearRecent, registerRecentNavigate } from '../lib/recentHistory.js';
import { takePendingProblem } from '../lib/problemJump.js';
import { takePendingConcept } from '../lib/conceptJump.js';

export default function useViewerLinks(view, open, openProblem, navSeq) {
  const { zipId, fileName, selectedPath } = view;
  useEffect(() => {
    if (selectedPath) pushRecent({ zipId, zipName: fileName, path: selectedPath });
  }, [zipId, fileName, selectedPath]);
  useEffect(() => {
    registerRecentNavigate((item) => open({ id: item.zipId, path: item.path }));
    return () => {
      registerRecentNavigate(null);
      clearRecent();
    };
  }, [open]);

  // Consume a handoff once, including when StrictMode replays the mount effect.
  const pending = useRef(null);
  useEffect(() => {
    pending.current ??= {
      problem: takePendingProblem(),
      concept: takePendingConcept(),
    };
    const { problem, concept } = pending.current;
    if (!problem && !concept) return;
    const seq = navSeq.current;
    const timer = setTimeout(async () => {
      pending.current = null;
      if (navSeq.current !== seq) return;
      if (problem) return openProblem(problem);
      if (!concept.filePath) return;
      await open({
        lookup: 'concept',
        path: concept.filePath,
        archiveId: concept.archiveId,
        jump: concept.ref ? { doc_path: concept.filePath, ref: concept.ref, text: concept.quote } : undefined,
        page: Number(concept.pageNumber) || 1,
      });
    }, 400);
    return () => clearTimeout(timer);
  }, [open, openProblem, navSeq]);
}
