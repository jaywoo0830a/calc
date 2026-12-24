import { useState, useEffect, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { getRangeSelectState, subscribeRangeSelect } from '../lib/rangeSelectState.js';
import { IS_TOUCH_PRIMARY } from '../lib/device.js';
import { useIsMobileMedia } from '../hooks/useIsMobileMedia.js';
import { useVisualViewportKb, kbLiftStyleOf } from '../hooks/useVisualViewportKb.js';
import ClearGate from './ClearGate.jsx';
import PdfSearchPanel from './PdfSearchPanel.jsx';
import CommentEditor from './pdf/CommentEditor.jsx';
import ConceptCapture from './pdf/ConceptCapture.jsx';
import ImagePlacement from './pdf/ImagePlacement.jsx';
import PageNavigation from './pdf/PageNavigation.jsx';
import PdfCanvas from './pdf/PdfCanvas.jsx';
import PdfProblems from './pdf/PdfProblems.jsx';
import PdfSidebars from './pdf/PdfSidebars.jsx';
import PdfToolbar from './pdf/PdfToolbar.jsx';
import PlacementAim from './pdf/PlacementAim.jsx';
import TextSelection from './pdf/TextSelection.jsx';
import useAnnotationActions from './pdf/useAnnotationActions.js';
import usePagePlacement from './pdf/usePagePlacement.js';
import usePdfNavigation from './pdf/usePdfNavigation.js';
import usePdfPanels from './pdf/usePdfPanels.js';
import usePdfRecords from './pdf/usePdfRecords.js';

export default function PdfAnnotator({ url, filePath, initialPage, initialScrollTop, onOpenConcepts }) {
  const [tool, setTool] = useState(null); // null = read mode (default)
  const [toast, setToast] = useState(null); // 잠깐 표시되는 등록 피드백
  const pendingImageRef = useRef(null); // 이미지 배치 위치 { pageNumber, x, y }
  const [imageChoice, setImageChoice] = useState(null); // 📷/🖼️ 선택 팝업 위치 { px, py }
  const [conceptCapture, setConceptCapture] = useState(null); // 캡처 바 위치 { pageNumber, px, py }
  // ✂️ Selecting(전역) 활성 여부 — 활성이면 PDF 텍스트 레이어를 켜서 선택 가능
  const { active: rangeActive } = useSyncExternalStore(subscribeRangeSelect, getRangeSelectState);

  // 모바일(≤767px) 여부 — 풀스크린 유도 / 비풀스크린 최소 크롬용
  const isMobile = useIsMobileMedia();

  const [draft, setDraft] = useState(null);
  const reader = usePdfNavigation({ url, filePath, initialPage, initialScrollTop, tool, isMobile });
  const { fullscreen, currentPage, numPages, pageRefs } = reader;
  const {
    annotations,
    setAnnotations,
    bookmarks,
    removeBookmark,
    isBookmarked,
    toggleBookmark,
    concepts,
    setConcepts,
  } = usePdfRecords(filePath, currentPage);
  const panels = usePdfPanels({ url, filePath, reader, setToast });
  const actions = useAnnotationActions({ reader, panels, annotations, setAnnotations, setToast, setDraft });
  const { jumpToAnnotation, removeAnnotation, updateCommentStatus, setOpenCommentId } = actions;
  const { handlePageClick, ...aimProps } = usePagePlacement({
    tool,
    currentPage,
    pageRefs,
    setDraft,
    setImageChoice,
    pendingImageRef,
    setConceptCapture,
  });
  const { searchOpen, closeSearch, handleSearchHits, gateProps } = panels;
  const { pdfDocRef, jumpToSearchHit, containerRef } = reader;

  useEffect(() => {
    setDraft(null);
    setOpenCommentId(null);
    setConceptCapture(null);
    setImageChoice(null);
    pendingImageRef.current = null;
  }, [currentPage, url, setOpenCommentId]);
  // ⌨️ 온스크린 키보드 높이 추적 — iOS 등 키보드가 오버레이로 덮는 환경에서
  // 입력 시트(코멘트/컨셉)를 키보드 위로 들어 올린다 (visualViewport 기준).
  const kbH = useVisualViewportKb();

  // 키보드가 열린 동안 시트를 키보드 위로 들어 올리는 인라인 스타일
  const kbLiftStyle = kbLiftStyleOf(kbH);

  // 터치 기기(태블릿 가로 포함)는 탭 지점 고정 팝업 대신 바닥 시트 사용 —
  // 가로(landscape)에서는 isMobile(≤767px)이 false라도 온스크린 키보드가
  // 하단을 덮어 팝업이 잘리므로, 터치 우선 기기면 항상 시트 + 키보드 리프트.
  const sheetMode = IS_TOUCH_PRIMARY || (isMobile && fullscreen);
  // ── Toast auto-dismiss ────────────────────────────────
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2000);
    return () => clearTimeout(t);
  }, [toast]);
  const isFakeFullscreen = fullscreen && !document.fullscreenElement;

  const content = (
    <div
      className={
        'pdf-annotator' +
        (fullscreen ? ' pdf-annotator--fullscreen' : '') +
        (sheetMode && (draft || conceptCapture) ? ' pdf-annotator--input-open' : '')
      }
      ref={containerRef}
    >
      <PdfToolbar {...{ reader, panels, tool, setTool, isBookmarked, toggleBookmark, onOpenConcepts }} />
      <PdfSidebars
        {...{ reader, panels, bookmarks, removeBookmark, annotations, jumpToAnnotation, removeAnnotation }}
      />
      <PdfProblems {...{ panels, annotations, jumpToAnnotation, removeAnnotation, updateCommentStatus }} />
      {/* Search Sidebar — 문서 전체 텍스트 검색 (인덱스 페이지 등) */}
      <PdfSearchPanel
        filePath={filePath}
        pdf={pdfDocRef.current}
        numPages={numPages}
        open={searchOpen}
        onClose={closeSearch}
        onJump={jumpToSearchHit}
        onHitsChange={handleSearchHits}
      />

      {draft && (
        <CommentEditor
          key={draft.id ?? [draft.pageNumber, draft.x, draft.y].join(':')}
          onClose={() => setDraft(null)}
          {...{ draft, filePath, annotations, setAnnotations, sheetMode, kbLiftStyle }}
        />
      )}
      <ConceptCapture
        {...{
          tool,
          filePath,
          currentPage,
          numPages,
          conceptCapture,
          setConceptCapture,
          concepts,
          setConcepts,
          setToast,
          sheetMode,
          kbLiftStyle,
        }}
      />
      <PlacementAim {...aimProps} />
      <PdfCanvas {...{ reader, panels, url, tool, rangeActive, annotations, handlePageClick }} {...actions} />
      <TextSelection {...{ tool, currentPage, filePath, setAnnotations, rangeActive }} />
      <ImagePlacement
        key={url}
        {...{
          tool,
          setTool,
          filePath,
          annotations,
          setAnnotations,
          setToast,
          pageRefs,
          imageChoice,
          setImageChoice,
          pendingImageRef,
        }}
      />
      <PageNavigation {...{ reader, isMobile }} />
      {toast && <div className="pdf-annotator__toast">{toast}</div>}
      <ClearGate {...gateProps} />
    </div>
  );

  return isFakeFullscreen ? createPortal(content, document.body) : content;
}
