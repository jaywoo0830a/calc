import { commentProgress } from '../../lib/pdfRecords.js';
import { useState, useEffect, useCallback } from 'react';
import { saveAnnotation, deleteAnnotation } from '../../lib/storage.js';

export default function useAnnotationActions({ reader, panels, annotations, setAnnotations, setToast, setDraft }) {
  const { goToPage } = reader;
  const { setAnnotationsOpen } = panels;
  const [pageRenderTick, setPageRenderTick] = useState(0); // bumps on each Page render → forces annotation recalculation
  // 안정적인 onRenderSuccess 콜백 — PdfPageMemo가 매 렌더 재마운트되지 않게
  const handleRenderSuccess = useCallback(() => setPageRenderTick((t) => t + 1), []);
  const [openCommentId, setOpenCommentId] = useState(null); // READ 모드에서 내용을 연 코멘트 마커
  const [annotationFocus, setAnnotationFocus] = useState(null); // 점프한 주석 { id, pageNumber } — 렌더 후 플래시
  // 이미지 이동/크기 변경 저장
  const updateImageRect = useCallback(
    (id, patch) => {
      const original = annotations.find((a) => a.id === id);
      if (!original) return;
      saveAnnotation({ ...original, ...patch }).then((saved) => {
        setAnnotations((prev) => prev.map((a) => (a.id === saved.id ? saved : a)));
      });
    },
    [annotations, setAnnotations],
  );
  // ── 기존 코멘트 수정 — 마커/툴팁을 다시 터치하면 그 위치에 입력창 ──
  const startEditingComment = useCallback(
    (annotation, e) => {
      const r = e.currentTarget.getBoundingClientRect();
      setOpenCommentId(null);

      setDraft({
        ...annotation,
        px: Math.min(Math.max(r.left, 8), window.innerWidth - 240),
        py: Math.min(Math.max(r.bottom + 8, 8), window.innerHeight - 220),
      });
    },
    [setDraft],
  );
  const updateCommentStatus = useCallback(
    async (note, status) => {
      const progress = commentProgress(note, status);
      const saved = await saveAnnotation({ ...note, ...progress });
      setAnnotations((prev) => prev.map((a) => (a.id === saved.id ? saved : a)));
      const n = saved.attempts ?? progress.attempts;
      setToast(status === 'solved' ? `✓ Solved — attempt ${n}` : `✗ Wrong — attempt ${n}`);
    },
    [setAnnotations, setToast],
  );
  // ── Delete annotation ────────────────────────────────────
  const removeAnnotation = useCallback(
    (id) => {
      deleteAnnotation(id).then(() => {
        setAnnotations((prev) => prev.filter((a) => a.id !== id));
      });
    },
    [setAnnotations],
  );

  // 주석 모아보기에서 클릭 → 해당 페이지로 이동 후 주석 플래시
  const jumpToAnnotation = useCallback(
    (a) => {
      setAnnotationsOpen(false);
      goToPage(a.pageNumber);
      setAnnotationFocus({ id: a.id, pageNumber: a.pageNumber });
    },
    [goToPage, setAnnotationsOpen],
  );
  // 점프한 주석이 페이지 렌더 후 DOM에 나타나면 스크롤 + 플래시
  useEffect(() => {
    if (!annotationFocus) return;
    const el = document.querySelector(`[data-annotation-id="${CSS.escape(annotationFocus.id)}"]`);
    if (!el) return; // 아직 렌더 안 됨 — pageRenderTick 변경 시 재시도
    el.scrollIntoView({ block: 'center', behavior: 'smooth' });
    el.classList.add('pdf-annotator__focus-flash');
    const t = setTimeout(() => {
      el.classList.remove('pdf-annotator__focus-flash');
      setAnnotationFocus(null);
    }, 2600);
    return () => clearTimeout(t);
  }, [annotationFocus, pageRenderTick]);

  return {
    openCommentId,
    setOpenCommentId,
    handleRenderSuccess,
    updateImageRect,
    removeAnnotation,
    startEditingComment,
    updateCommentStatus,
    jumpToAnnotation,
  };
}
