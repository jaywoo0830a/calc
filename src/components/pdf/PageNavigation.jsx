import { useState } from 'react';

export default function PageNavigation({ reader }) {
  const [pageInput, setPageInput] = useState('');

  const { numPages, currentPage, goToPage, chromeVisible, setChromeVisible, zoomLevel, setZoomLevel } = reader;

  return (
    <>
      {/* Page Navigation Bar */}
      {numPages > 0 && chromeVisible && (
        <div className="pdf-annotator__nav">
          <button
            className="pdf-annotator__nav-btn"
            onClick={() => goToPage(Math.max(1, currentPage - 1))}
            disabled={currentPage <= 1}
            title="Previous page"
          >
            ‹
          </button>
          <div className="pdf-annotator__nav-page">
            <input
              className="pdf-annotator__page-input"
              aria-label="Page number"
              type="number"
              min={1}
              max={numPages}
              value={pageInput}
              placeholder={String(currentPage)}
              onChange={(e) => setPageInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  const p = parseInt(e.target.value, 10);
                  if (p >= 1 && p <= numPages) {
                    goToPage(p);
                    setPageInput('');
                  }
                }
              }}
              onBlur={() => setPageInput('')}
              title={`Go to page (1–${numPages})`}
            />
            <span className="pdf-annotator__nav-info">/ {numPages}</span>
          </div>
          <button
            className="pdf-annotator__nav-btn"
            onClick={() => goToPage(Math.min(numPages, currentPage + 1))}
            disabled={currentPage >= numPages}
            title="Next page"
          >
            ›
          </button>
          {/* Zoom slider */}
          <div className="pdf-annotator__zoom-slider">
            <button
              className="pdf-annotator__layout-btn"
              disabled={zoomLevel <= 0.5}
              onClick={() => setZoomLevel(Math.max(0.5, zoomLevel - 0.1))}
              title="Zoom out"
            >
              −
            </button>
            <input
              aria-label="Zoom"
              type="range"
              min="0.5"
              max="2.0"
              step="0.1"
              value={zoomLevel}
              onChange={(e) => setZoomLevel(parseFloat(e.target.value))}
              onDoubleClick={() => setZoomLevel(1)}
              title={`${Math.round(zoomLevel * 100)}%`}
            />
            <button
              className="pdf-annotator__layout-btn"
              disabled={zoomLevel >= 2}
              onClick={() => setZoomLevel(Math.min(2.0, zoomLevel + 0.1))}
              title="Zoom in"
            >
              +
            </button>
            <button className="pdf-annotator__zoom-label" title="Reset zoom" onClick={() => setZoomLevel(1)}>
              {Math.round(zoomLevel * 100)}%
            </button>
          </div>
        </div>
      )}
      {/* Floating restore button when chrome is hidden */}
      {!chromeVisible && (
        <button
          className="pdf-annotator__chrome-toggle"
          onClick={() => setChromeVisible(true)}
          title="Show toolbar"
          aria-label="Show toolbar"
        >
          ▾
        </button>
      )}
    </>
  );
}
