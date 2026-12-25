import { useState, useRef, useCallback, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useFullscreenPortal } from '../lib/fullscreenPortal.js';
import { useNavigate } from 'react-router-dom';
import AppLayout from '../components/AppLayout.jsx';
import PdfViewer from '../components/PdfViewer.jsx';
import ImageLightbox from '../components/ImageLightbox.jsx';
import SolverTimer from '../components/SolverTimer.jsx';
import RandomPicker from '../components/RandomPicker.jsx';
import ClearGate from '../components/ClearGate.jsx';
import { useClearGate } from '../hooks/useClearGate.js';
import Workspace from '../problems/Workspace.jsx';
import { MarkdownMarkers } from '../problems/Markers.jsx';
import ViewerSidebars from '../viewer/ViewerSidebars.jsx';
import useReadingView from '../viewer/useReadingView.js';
import useViewerNavigation from '../viewer/useViewerNavigation.js';
import MarkdownContent from '../viewer/MarkdownContent.jsx';
import 'katex/contrib/copy-tex';
import 'katex/dist/katex.min.css';
import 'highlight.js/styles/github.css';

export default function Viewer() {
  const navigate = useNavigate();
  const portal = useFullscreenPortal();
  const [mdToast, setMdToast] = useState(null); // 등록 피드백 (PDF와 통일)
  const previewRef = useRef(null);
  const [lightbox, setLightbox] = useState(null); // 이미지 라이트박스 { src, alt }
  // ── 파괴적 작업 비밀번호 게이트 (문제/아카이브 삭제) ──
  const { requireClear, gateProps } = useClearGate();

  const {
    fileName,
    zipId,
    zipTree,
    selectedPath,
    pdfUrl,
    pdfInitialPage,
    initialScrollTop,
    rendered,
    toc,
    loading,
    dlProgress,
    readability,
    setReadability,
    activeId,
    uploadFiles,
    openArchive,
    openProblem,
    jump,
    openFile,
    navigateTo,
  } = useViewerNavigation(previewRef, setMdToast);
  useEffect(() => {
    function capture({ detail }) {
      if (selectedPath)
        navigate('/concepts', { state: { capture: { ...detail, archiveId: zipId, filePath: selectedPath } } });
    }
    window.addEventListener('concepts:capture', capture);
    return () => window.removeEventListener('concepts:capture', capture);
  }, [zipId, navigate, selectedPath]);
  const { viewerRef, readabilityVars, fullscreen, toggleFullscreen } = useReadingView(readability);
  useEffect(() => {
    if (fullscreen && (pdfUrl || !selectedPath)) toggleFullscreen();
  }, [fullscreen, pdfUrl, selectedPath, toggleFullscreen]);
  const handleContentClick = useCallback(
    (e) => {
      // 이미지 클릭 → 라이트박스(오버레이)에서 확대/이동 (링크보다 우선)
      const img = e.target.closest('img');
      if (img && img.src) {
        e.preventDefault();
        setLightbox({ src: img.currentSrc || img.src, alt: img.alt || '' });
        return;
      }
      const a = e.target.closest('a');
      if (!a) return;
      const href = a.getAttribute('href');
      if (!href) return;
      // 외부 URL은 통과
      if (/^(https?:|data:|blob:|\/\/)/.test(href)) return;
      // 같은 문서 내 해시 링크
      if (href.startsWith('#')) {
        e.preventDefault();
        const el = document.getElementById(href.slice(1));
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        return;
      }
      // .md 또는 .pdf 파일 링크 → 내부 네비게이션
      if (/\.(md|pdf)(#|$)/.test(href)) {
        e.preventDefault();
        navigateTo(href);
      }
    },
    [navigateTo],
  );

  // 등록 피드백 자동 해제
  useEffect(() => {
    if (!mdToast) return;
    const t = setTimeout(() => setMdToast(null), 2000);
    return () => clearTimeout(t);
  }, [mdToast]);

  return (
    <Workspace
      navigating={loading}
      {...{ zipId, fileName, selectedPath, pdfUrl, openProblem, jump, requireClear, previewRef }}
    >
      <AppLayout
        className={'viewer' + (fullscreen ? ' viewer--fullscreen' : '')}
        data-vocab-path={selectedPath || undefined}
        data-vocab-archive={zipId}
        hideNav={fullscreen}
        style={readabilityVars}
        ref={viewerRef}
      >
        <ViewerSidebars
          {...{ zipTree, selectedPath, openFile, toc, previewRef, fullscreen }}
          markdown={!!rendered && !pdfUrl}
          archive={{ fileName, openArchive, uploadFiles, requireClear, activeId, setMdToast }}
          controls={
            !pdfUrl && (
              <div className="reader__controls">
                {!!rendered && (
                  <div className="reader__type" role="group" aria-label="Text size">
                    <button
                      disabled={readability === 0}
                      aria-label="Decrease readability"
                      onClick={() => setReadability(readability - 1)}
                    >
                      A−
                    </button>
                    <button title="Reset text size" aria-label="Reset text size" onClick={() => setReadability(0)}>
                      {Math.round(readabilityVars['--md-font-scale'] * 100)}%
                    </button>
                    <button
                      disabled={readability === 5}
                      aria-label="Increase readability"
                      onClick={() => setReadability(readability + 1)}
                    >
                      A+
                    </button>
                  </div>
                )}
                <button
                  aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                  title={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
                  onClick={toggleFullscreen}
                >
                  {fullscreen ? '⊠' : '⛶'}
                </button>
              </div>
            )
          }
        >
          <div className={'viewer__preview' + (pdfUrl ? ' viewer__preview--pdf' : '')} ref={previewRef}>
            {pdfUrl ? (
              <PdfViewer
                url={pdfUrl}
                archiveId={zipId}
                filePath={selectedPath}
                initialPage={pdfInitialPage}
                initialScrollTop={initialScrollTop}
                onOpenConcepts={() => {
                  navigate('/concepts', { state: { document: selectedPath, archiveId: zipId } });
                }}
              />
            ) : rendered ? (
              <>
                <MarkdownContent key={selectedPath} html={rendered} onClick={handleContentClick} />
                <MarkdownMarkers />
              </>
            ) : null}
          </div>
          {loading && (
            <div className="viewer__loading-overlay">
              <div className="viewer__spinner" />
              {dlProgress ? (
                <>
                  <span>
                    Downloading…{' '}
                    {dlProgress.total > 0
                      ? Math.min(100, Math.round((dlProgress.loaded / dlProgress.total) * 100)) + '%'
                      : (dlProgress.loaded / 1048576).toFixed(0) + ' MB'}
                  </span>
                  <div className="viewer__progress">
                    <div
                      className="viewer__progress-bar"
                      style={{
                        width:
                          (dlProgress.total > 0
                            ? Math.min(100, (dlProgress.loaded / dlProgress.total) * 100)
                            : 10) + '%',
                      }}
                    />
                  </div>
                </>
              ) : (
                <span>Loading…</span>
              )}
            </div>
          )}
        </ViewerSidebars>
        {/* 이미지 라이트박스 — 마크다운/이미지 파일에서 이미지 클릭 시 (확대·이동은 라이트박스 안에서) */}
        {lightbox && <ImageLightbox dataUrl={lightbox.src} alt={lightbox.alt} onClose={() => setLightbox(null)} />}
        {/* 좌하단 플로팅 10분 문제 풀이 타이머 (마크다운/PDF 공통) */}
        <SolverTimer />
        {/* 좌하단 플로팅 🎲 랜덤 숫자 뽑기 */}
        <RandomPicker
          toc={toc}
          onJumpHeading={(id) => {
            const el = document.getElementById(id);
            if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
          }}
        />
        {mdToast && <div className="viewer__md-toast">{mdToast}</div>}

        {portal && createPortal(<ClearGate {...gateProps} />, portal)}
      </AppLayout>
    </Workspace>
  );
}
