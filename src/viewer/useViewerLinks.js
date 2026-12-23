import { useEffect, useRef } from 'react';
import { pushRecent, clearRecent, registerRecentNavigate } from '../lib/recentHistory.js';
import { takePendingProblem } from '../lib/problemJump.js';
import { takePendingConcept } from '../lib/conceptJump.js';
import { takePendingSummary } from '../lib/summaryJump.js';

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
      summary: takePendingSummary(),
    };
    const { problem, concept, summary } = pending.current;
    if (!problem && !concept && !summary) return;
    const seq = navSeq.current;
    const timer = setTimeout(async () => {
      pending.current = null;
      if (navSeq.current !== seq) return;
      if (problem) return openProblem(problem);
      const target = concept || summary;
      if (!target.filePath) return;
      const opened = await open({
        lookup: concept ? 'concept' : 'summary',
        path: target.filePath,
        page: Number(target.pageNumber) || 1,
      });
      if (opened && concept?.fullscreen)
        requestAnimationFrame(() => {
          if (navSeq.current === seq + 1)
            window.dispatchEvent(new CustomEvent('viewer:enter-pdf-fullscreen'));
        });
    }, 400);
    return () => clearTimeout(timer);
  }, [open, openProblem, navSeq]);
}
