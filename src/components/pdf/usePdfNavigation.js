import { useState, useEffect, useCallback, useRef } from 'react';
import { reportPdfPosition, getPdfPosition } from '../../lib/storage.js';
import { resolveOutlineItems } from '../../lib/pdfAnnotator.js';
import { usePdfPageKeys } from '../../hooks/usePdfPageKeys.js';
import { useSwipePageTurn } from '../../hooks/useSwipePageTurn.js';

export default function usePdfNavigation({ url, filePath, initialPage, initialScrollTop, tool }) {
  const [loadedUrl, setLoadedUrl] = useState(null);
  const [pageCount, setNumPages] = useState(0);
  const numPages = loadedUrl === url ? pageCount : 0;
  const [flashPage, setFlashPage] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [zoomLevel, setZoomLevel] = useState(1); // 0.5–2.0 (50%–200%)
  const [chromeVisible, setChromeVisible] = useState(true);
  const [toc, setToc] = useState(null); // PDF outline (resolved flat list)
  const [tocOpen, setTocOpen] = useState(false);
  const pdfDocRef = useRef(null); // PDFDocumentProxy for dest resolution
  const initialPageRef = useRef(1); // 외부에서 점프한 시작 페이지
  const containerRef = useRef(null);
  const documentRef = useRef(null);
  const pageRefs = useRef({});
  const zoomRef = useRef(zoomLevel); // always-current for event handlers
  zoomRef.current = zoomLevel;

  // ── 터치 스와이프 / 키보드 페이지 넘김 — hooks/useSwipePageTurn·usePdfPageKeys ──
  const goToPage = useCallback((page) => setCurrentPage(page), []);
  const { onTouchStart, onTouchEnd } = useSwipePageTurn({ goToPage, numPages, currentPage, tool, zoomRef });
  usePdfPageKeys({ goToPage, numPages, currentPage, zoomRef });
  // ── 읽기 위치 복원/보고 ──
  // 열 때 외부에서 전달된 시작 스크롤 (일회성) — url(문서)이 바뀔 때만 갱신
  const initialScrollTopRef = useRef(initialScrollTop && initialScrollTop > 0 ? initialScrollTop : null);
  const lastUrlRef = useRef(url);
  if (lastUrlRef.current !== url) {
    lastUrlRef.current = url;
    initialScrollTopRef.current = initialScrollTop && initialScrollTop > 0 ? initialScrollTop : null;
  }

  // Wait for the PDF canvas to have its final height before restoring a saved offset.
  const restoreScroll = useCallback(() => {
    if (initialScrollTopRef.current == null || !documentRef.current) return;
    documentRef.current.scrollTo({ top: initialScrollTopRef.current, behavior: 'instant' });
    initialScrollTopRef.current = null;
  }, []);
  useEffect(() => {
    if (numPages && initialScrollTopRef.current == null) {
      documentRef.current?.scrollTo({ top: 0, behavior: 'instant' });
    }
  }, [currentPage, numPages]);

  // 페이지/스크롤 변경 → Viewer에 보고 (경로별 읽기 위치 보존용)
  useEffect(() => {
    if (!numPages) return;
    const el = documentRef.current;
    const report = () => {
      window.dispatchEvent(
        new CustomEvent('viewer:pdf-page', {
          detail: {
            path: filePath,
            page: currentPage,
            scrollTop: initialScrollTopRef.current ?? el?.scrollTop ?? 0,
          },
        }),
      );
    };
    report();
    const onScroll = () => report();
    if (el) el.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      if (el) el.removeEventListener('scroll', onScroll);
    };
  }, [filePath, currentPage, numPages]);

  // ── Fullscreen (native API + CSS fallback for iOS/Safari) ──
  const enterFullscreen = useCallback(() => {
    const el = containerRef.current;
    if (!el || fullscreen) return;
    if (el.requestFullscreen) {
      el.requestFullscreen()
        .then(() => setFullscreen(true))
        .catch(() => setFullscreen(true));
    } else {
      setFullscreen(true); // iOS/Safari CSS 폴백
    }
  }, [fullscreen]);

  // 🧭 Concepts 트리 전체화면에서 넘어온 경우 — PDF 로드 후 자동 전체화면
  const pendingFsRef = useRef(false);
  useEffect(() => {
    const onEnter = () => {
      pendingFsRef.current = true;
    };
    window.addEventListener('viewer:enter-pdf-fullscreen', onEnter);
    return () => window.removeEventListener('viewer:enter-pdf-fullscreen', onEnter);
  }, []);
  useEffect(() => {
    if (pendingFsRef.current && numPages > 0) {
      pendingFsRef.current = false;
      enterFullscreen();
    }
  }, [numPages, enterFullscreen]);

  const toggleFullscreen = useCallback(() => {
    if (!fullscreen) return enterFullscreen();
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    setFullscreen(false);
  }, [fullscreen, enterFullscreen]);
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) setFullscreen(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // ── 👣 페이지 따라가기 (교육용) — follow ON이면 다른 기기의 페이지를 따라감 ──
  const [follow, setFollow] = useState(false);
  const followRef = useRef(false);
  useEffect(() => {
    followRef.current = follow;
  }, [follow]);
  const deviceIdRef = useRef(null);
  if (deviceIdRef.current == null) {
    let d = '';
    try {
      d = localStorage.getItem('calc-device-id') || '';
    } catch {}
    if (!d) {
      d = 'dev_' + Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
      try {
        localStorage.setItem('calc-device-id', d);
      } catch {}
    }
    deviceIdRef.current = d;
  }

  // follow OFF일 때 내 페이지를 보고 (리더 기기)
  useEffect(() => {
    if (!filePath || !numPages || followRef.current) return;
    reportPdfPosition(filePath, currentPage, deviceIdRef.current);
  }, [filePath, currentPage, numPages]);

  // follow ON일 때 리더의 페이지를 2초마다 따라감
  useEffect(() => {
    if (!filePath) return;
    let stopped = false;
    const tick = async () => {
      if (stopped || typeof document === 'undefined' || document.hidden) return;
      if (!followRef.current) return;
      const pos = await getPdfPosition(filePath);
      if (stopped || !followRef.current || !pos || !pos.page || pos.device === deviceIdRef.current) return;
      if (pos.page >= 1 && pos.page <= numPages && pos.page !== currentPageRef.current) {
        goToPage(pos.page);
      }
    };
    const id = setInterval(tick, 2000);
    return () => {
      stopped = true;
      clearInterval(id);
    };
  }, [filePath, numPages, goToPage]);

  // currentPage를 항상 최신으로 유지하는 ref (follow 틱에서 사용)
  const currentPageRef = useRef(currentPage);
  useEffect(() => {
    currentPageRef.current = currentPage;
  }, [currentPage]);
  useEffect(() => {
    setToc(null);
    setTocOpen(false);
    setFlashPage(null);
    setLoadError(null);
    setNumPages(0);

    return () => {
      // 이전 PDF 문서/페이지 참조 해제 (메모리 누수 방지)
      const doc = pdfDocRef.current;
      if (doc) {
        pdfDocRef.current = null;
        try {
          const p = doc.destroy?.();
          if (p && typeof p.catch === 'function') p.catch(() => {});
        } catch {
          /* already destroyed */
        }
      }
      pageRefs.current = {};
    };
  }, [url]);

  // 외부 점프(문제 목록)로 지정한 시작 페이지 — 문서 로드 시 적용
  useEffect(() => {
    initialPageRef.current = initialPage && initialPage > 0 ? initialPage : 1;
  }, [initialPage]);

  useEffect(() => {
    if (!flashPage) return;
    const timer = setTimeout(() => setFlashPage(null), 2200);
    return () => clearTimeout(timer);
  }, [flashPage]);
  const jumpToSearchHit = useCallback(
    (page) => {
      goToPage(page);
      setFlashPage(page);
    },
    [goToPage],
  );
  async function loadDocument(pdf) {
    setLoadedUrl(url);
    setNumPages(pdf.numPages);
    const jump = initialPageRef.current;
    const start = Math.min(jump, pdf.numPages);
    setCurrentPage(start);
    if (jump > 1) {
      setFlashPage(start);
    }
    setLoadError(null);
    pdfDocRef.current = pdf;
    try {
      const outline = await pdf.getOutline();
      if (pdfDocRef.current !== pdf) return;
      if (outline?.length > 0) {
        const resolved = await resolveOutlineItems(outline, pdf);

        if (pdfDocRef.current !== pdf) return;
        setToc(resolved.length > 0 ? resolved : null);
      } else {
        setToc(null);
      }
    } catch {
      if (pdfDocRef.current === pdf) setToc(null);
    }
  }

  return {
    currentPage,
    numPages,
    goToPage,
    loadError,
    setLoadError,
    setNumPages,
    loadDocument,
    toc,
    tocOpen,
    setTocOpen,
    fullscreen,
    toggleFullscreen,
    zoomLevel,
    setZoomLevel,
    chromeVisible,
    setChromeVisible,
    follow,
    setFollow,
    containerRef,
    documentRef,
    restoreScroll,
    pageRefs,
    pdfDocRef,
    onTouchStart,
    onTouchEnd,
    flashPage,
    jumpToSearchHit,
  };
}
