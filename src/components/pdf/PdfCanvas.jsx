import { useCallback, useMemo, memo, useLayoutEffect, useState } from 'react';
import { Document, Page, pdfjs } from 'react-pdf';
import { annoRect } from '../../lib/pdfAnnotator.js';
import AnnotationOverlay from './AnnotationOverlay.jsx';
import { PdfMarkers } from '../../problems/Markers.jsx';
import ImageOverlay from './ImageOverlay.jsx';
import 'react-pdf/dist/Page/AnnotationLayer.css';
import 'react-pdf/dist/Page/TextLayer.css';

// ── PDF.js worker: CDN (most reliable for Vite production builds) ──
// Uses the exact pdfjs-dist version bundled with react-pdf
pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;
// 메모화된 PDF 페이지 — 주석 저장 등 부모 상태 변경으로 인한 캔버스 재렌더(깜빡임) 방지.
// pageNumber/width/textLayer/onRenderSuccess가 바뀔 때만 react-pdf <Page>를 다시 그린다.
const PdfPageMemo = memo(function PdfPageMemo({ pageNumber, width, textLayer, onRenderSuccess }) {
  return (
    <Page
      pageNumber={pageNumber}
      width={width}
      devicePixelRatio={Math.min(window.devicePixelRatio || 1, 2)}
      renderTextLayer={textLayer}
      renderAnnotationLayer={true}
      onRenderSuccess={onRenderSuccess}
    />
  );
});

export default function PdfCanvas({
  reader,
  panels,
  url,
  tool,
  rangeActive,
  annotations,
  handlePageClick,
  handleRenderSuccess,
  openCommentId,
  setOpenCommentId,
  startEditingComment,
  updateImageRect,
  removeAnnotation,
}) {
  const {
    currentPage,
    numPages,
    documentRef,
    restoreScroll,
    pageRefs,
    onTouchStart,
    onTouchEnd,
    loadDocument,
    loadError,
    setLoadError,
    setNumPages,
    fullscreen,
    zoomLevel,
    flashPage,
  } = reader;
  const { searchOpen, searchHits } = panels;
  // Platform detection (set by inline script in index.html)
  const isIOS = typeof document !== 'undefined' && document.documentElement.classList.contains('is-ios');
  const documentOptions = useMemo(
    () => ({
      cMapUrl: `https://unpkg.com/pdfjs-dist@${pdfjs.version}/cmaps/`,
      cMapPacked: true,
      standardFontDataUrl: `https://unpkg.com/pdfjs-dist@${pdfjs.version}/standard_fonts/`,
    }),
    [],
  );

  const onPageRendered = useCallback(() => {
    restoreScroll();
    handleRenderSuccess();
  }, [restoreScroll, handleRenderSuccess]);

  const pageNumber = currentPage;
  const annos = annotations.filter((a) => a.pageNumber === pageNumber);
  const pageHits = searchOpen ? searchHits.get(pageNumber) : undefined;
  // Use the scrollport, including changes caused by the file rail and fullscreen.
  const [available, setAvailable] = useState(0);
  useLayoutEffect(() => {
    const el = documentRef.current;
    const observer = new ResizeObserver(([entry]) => setAvailable(Math.floor(entry.contentRect.width)));
    observer.observe(el);
    return () => observer.disconnect();
  }, [documentRef]);
  const pageW = Math.floor(Math.min(available, fullscreen ? 1100 : 820) * zoomLevel);

  return (
    <div
      ref={documentRef}
      className="pdf-annotator__document pdf-annotator__document--paginated"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onClick={() => setOpenCommentId(null)}
    >
      {loadError ? (
        <div className="pdf-annotator__error">
          <p>📕 Failed to load PDF</p>
          <p className="pdf-annotator__error-detail">{loadError}</p>
          <button
            className="pdf-annotator__retry-btn"
            onClick={() => {
              setLoadError(null);
              setNumPages(0);
            }}
          >
            Try Again
          </button>
        </div>
      ) : (
        <Document
          file={url}
          options={documentOptions}
          onLoadSuccess={loadDocument}
          onLoadError={(err) => {
            const msg = err?.message || String(err);
            setLoadError(msg);
            console.error('PDF load error:', err);
          }}
          onSourceError={(err) => console.error('PDF source error:', err)}
          loading={<div className="pdf-annotator__loading">📄 Loading PDF…</div>}
          noData={<div className="pdf-annotator__error">No PDF file specified</div>}
        >
          {pageW > 0 && pageNumber > 0 && pageNumber <= numPages && (
            <div
              key={pageNumber}
              data-page={pageNumber}
              data-reading={!tool ? 'true' : undefined}
              className={
                'pdf-annotator__page-wrapper' +
                (isIOS ? ' pdf-annotator__page-wrapper--ios' : '') +
                (flashPage === pageNumber ? ' pdf-annotator__page-wrapper--flash' : '')
              }
              ref={(el) => {
                if (el) pageRefs.current[pageNumber] = el;
                else delete pageRefs.current[pageNumber];
              }}
              onClick={handlePageClick(pageNumber)}
              style={{
                width: pageW,
                cursor:
                  tool === 'highlight' || tool === 'underline' || rangeActive
                    ? 'text'
                    : tool === 'concept'
                      ? 'crosshair'
                      : undefined,
              }}
            >
              <PdfPageMemo
                pageNumber={pageNumber}
                width={pageW}
                textLayer={!tool || tool === 'highlight' || tool === 'underline' || rangeActive}
                onRenderSuccess={onPageRendered}
              />
              <PdfMarkers page={pageNumber} drawing={tool === 'problem'} />
              {/* Annotation overlay */}
              {annos.map((a) =>
                a.type === 'image' ? (
                  <ImageOverlay
                    key={a.id}
                    annotation={a}
                    pageEl={pageRefs.current[pageNumber]}
                    onSave={updateImageRect}
                    onDelete={removeAnnotation}
                    eraseMode={tool === 'erase'}
                  />
                ) : (
                  <AnnotationOverlay
                    key={a.id}
                    annotation={a}
                    pageEl={pageRefs.current[pageNumber]}
                    onDelete={removeAnnotation}
                    onSave={updateImageRect}
                    eraseMode={tool === 'erase'}
                    viewOpen={openCommentId === a.id}
                    onViewComment={setOpenCommentId}
                    onEditComment={startEditingComment}
                  />
                ),
              )}
              {/* 🔎 검색 매치 하이라이트 (정규화 좌표 → 캔버스 기준) */}
              {pageHits &&
                pageHits.map((r, i) => {
                  const pos = annoRect({ rect: r }, pageRefs.current[pageNumber]);
                  return (
                    <div
                      key={'s' + i}
                      className="pdf-annotator__search-hit"
                      style={
                        pos
                          ? {
                              left: pos.left,
                              top: pos.top,
                              width: pos.width,
                              height: pos.height,
                            }
                          : {
                              left: `${r.x * 100}%`,
                              top: `${r.y * 100}%`,
                              width: `${r.w * 100}%`,
                              height: `${r.h * 100}%`,
                            }
                      }
                    />
                  );
                })}
            </div>
          )}
        </Document>
      )}
    </div>
  );
}
