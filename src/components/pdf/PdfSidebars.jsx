import { useMemo } from 'react';

export default function PdfSidebars({
  reader,
  panels,
  bookmarks,
  removeBookmark,
  annotations,
  jumpToAnnotation,
  removeAnnotation,
}) {
  const { toc, tocOpen, setTocOpen, goToPage } = reader;
  const { bookmarksOpen, setBookmarksOpen, annotationsOpen, setAnnotationsOpen } = panels;
  const notes = useMemo(
    () => annotations.filter((a) => a.type !== 'summary').sort((a, b) => a.pageNumber - b.pageNumber),
    [annotations],
  );

  return (
    <>
      {/* TOC Sidebar */}
      {toc && (
        <>
          <div className={'pdf-annotator__toc-sidebar' + (tocOpen ? ' pdf-annotator__toc-sidebar--open' : '')}>
            <div className="pdf-annotator__toc-header">
              <span>📑 Outline</span>
              <button className="pdf-annotator__toc-close" onClick={() => setTocOpen(false)}>
                ×
              </button>
            </div>
            <div className="pdf-annotator__toc-list">
              {toc.map((item, i) => (
                <button
                  key={i}
                  className={
                    'pdf-annotator__toc-item' +
                    (item.bold ? ' pdf-annotator__toc-item--bold' : '') +
                    (item.italic ? ' pdf-annotator__toc-item--italic' : '')
                  }
                  style={{ paddingLeft: `${0.5 + (item.depth || 1) * 0.75}rem` }}
                  onClick={() => {
                    if (item.pageNumber) {
                      goToPage(item.pageNumber);
                      setTocOpen(false);
                    }
                  }}
                  disabled={!item.pageNumber}
                  title={item.pageNumber ? `Page ${item.pageNumber}` : 'No destination'}
                >
                  <span className="pdf-annotator__toc-label">{item.title || '(Untitled)'}</span>
                  {item.pageNumber ? (
                    <span className="pdf-annotator__toc-page">{item.pageNumber}</span>
                  ) : (
                    <span className="pdf-annotator__toc-page" style={{ opacity: 0.3 }}>
                      —
                    </span>
                  )}
                </button>
              ))}
            </div>
          </div>
          <div className="pdf-annotator__toc-overlay" onClick={() => setTocOpen(false)} />
        </>
      )}

      {/* Bookmarks Sidebar */}
      <div className={'pdf-annotator__toc-sidebar' + (bookmarksOpen ? ' pdf-annotator__toc-sidebar--open' : '')}>
        <div className="pdf-annotator__toc-header">
          <span>🔖 Bookmarks</span>
          <button className="pdf-annotator__toc-close" onClick={() => setBookmarksOpen(false)}>
            ×
          </button>
        </div>
        <div className="pdf-annotator__toc-list">
          {bookmarks.length === 0 ? (
            <div className="pdf-annotator__toc-item" style={{ opacity: 0.5, cursor: 'default' }}>
              No bookmarks yet
            </div>
          ) : (
            [...bookmarks]
              .sort((a, b) => a.pageNumber - b.pageNumber)
              .map((bm) => (
                <div
                  key={bm.id}
                  className="pdf-annotator__toc-item"
                  role="button"
                  tabIndex={0}
                  onClick={() => {
                    goToPage(bm.pageNumber);
                    setBookmarksOpen(false);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      goToPage(bm.pageNumber);
                      setBookmarksOpen(false);
                    }
                  }}
                >
                  <span className="pdf-annotator__toc-label">Page {bm.pageNumber}</span>
                  <button
                    className="pdf-annotator__delete-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      removeBookmark(bm.id);
                    }}
                    title="Remove bookmark"
                  >
                    ×
                  </button>
                </div>
              ))
          )}
        </div>
      </div>
      <div className="pdf-annotator__toc-overlay" onClick={() => setBookmarksOpen(false)} />

      {/* Notes Sidebar — 주석 모아보기 (클릭 → 해당 페이지/주석으로 이동) */}
      <div className={'pdf-annotator__toc-sidebar' + (annotationsOpen ? ' pdf-annotator__toc-sidebar--open' : '')}>
        <div className="pdf-annotator__toc-header">
          <span>🗒️ Notes ({notes.length})</span>
          <button className="pdf-annotator__toc-close" onClick={() => setAnnotationsOpen(false)}>
            ×
          </button>
        </div>
        <div className="pdf-annotator__toc-list">
          {notes.length === 0 ? (
            <div className="pdf-annotator__toc-item" style={{ opacity: 0.5, cursor: 'default' }}>
              No notes yet
            </div>
          ) : (
            notes.map((a) => (
              <div key={a.id} className="pdf-annotator__note">
                <button
                  className="pdf-annotator__note-open"
                  onClick={() => jumpToAnnotation(a)}
                  title={`Go to page ${a.pageNumber}`}
                >
                  <span className="pdf-annotator__note-icon">
                    {a.type === 'comment'
                      ? a.status === 'wrong'
                        ? '✗'
                        : a.status === 'solved'
                          ? '✓'
                          : '💬'
                      : a.type === 'image'
                        ? '🖼️'
                        : a.type === 'underline'
                          ? '⎁'
                          : '🖍️'}
                  </span>
                  <span className="pdf-annotator__note-body">
                    <span className="pdf-annotator__note-page">
                      p.{a.pageNumber} · {a.type}
                      {a.type === 'image' && a.scanner && (
                        <span className="pdf-annotator__note-scanner">
                          {' '}
                          · {a.scanner === 'ml' ? 'ML' : 'Classic'}
                        </span>
                      )}
                    </span>
                    {a.type === 'image' ? (
                      <img className="pdf-annotator__note-thumb" src={a.dataUrl} alt="" />
                    ) : (
                      a.text && <span className="pdf-annotator__note-text">{a.text}</span>
                    )}
                  </span>
                </button>
                <button
                  className="pdf-annotator__delete-btn"
                  onClick={() => removeAnnotation(a.id)}
                  title="Delete note"
                >
                  ×
                </button>
              </div>
            ))
          )}
        </div>
      </div>
      <div className="pdf-annotator__toc-overlay" onClick={() => setAnnotationsOpen(false)} />
    </>
  );
}
