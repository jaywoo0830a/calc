import { useEffect, useRef, useState } from 'react';

const tools = [
  ['', 'Read', 'M5 3l14 10-7 1-3 7z'],
  ['highlight', 'Highlight', 'M5 14 16 3l5 5-11 11zM4 17l3 3M3 22h18'],
  ['underline', 'Underline', 'M6 4v7a6 6 0 0012 0V4M4 21h16'],
  ['comment', 'Comment', 'M4 4h16v13H10l-6 4zM8 9h8M8 13h5'],
  ['image', 'Image', 'M3 4h18v16H3zM4 17l6-6 5 6 3-3 3 3M15 8h1'],
  ['concept', 'Concept', 'M10 16h4M10 20h4M9 16c0-4-4-4-4-8a7 7 0 0114 0c0 4-4 4-4 8'],
  ['erase', 'Erase', 'M3 14 14 3l7 7-10 10H9zM8 9l8 8M10 20h11'],
];
function Icon({ path, filled = false }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width="18"
      height="18"
      aria-hidden="true"
      fill={filled ? 'currentColor' : 'none'}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={path} />
    </svg>
  );
}

export default function PdfToolbar({
  reader,
  panels,
  tool,
  setTool,
  isBookmarked,
  toggleBookmark,
  onOpenConcepts,
}) {
  const {
    chromeVisible,
    setChromeVisible,
    follow,
    setFollow,
    fullscreen,
    toggleFullscreen,
    toc,
    tocOpen,
    setTocOpen,
  } = reader;
  const {
    searchOpen,
    setSearchOpen,
    closeSearch,
    annotationsOpen,
    setAnnotationsOpen,
    bookmarksOpen,
    setBookmarksOpen,
    problemsOpen,
    setProblemsOpen,
    refreshProblems,
  } = panels;
  const [more, setMore] = useState(false);
  const menu = useRef(null);
  const trigger = useRef(null);
  useEffect(() => {
    if (!more) return;
    function dismiss(e) {
      if (e.key === 'Escape') {
        setMore(false);
        trigger.current?.focus();
      } else if (!e.key && !menu.current?.contains(e.target)) setMore(false);
    }
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('keydown', dismiss);
    return () => {
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('keydown', dismiss);
    };
  }, [more]);
  if (!chromeVisible) return null;
  const bookmarkLabel = isBookmarked ? 'Remove bookmark from this page' : 'Add bookmark to this page';
  return (
    <div className="pdf-annotator__toolbar">
      <div className="pdf-bar">
        <div className="pdf-bar__tools" role="group" aria-label="Annotation tools">
          {tools.map(([value, name, path]) => (
            <button
              key={name}
              title={name}
              aria-label={name}
              aria-pressed={(tool || '') === value}
              onClick={() => setTool(value === tool ? null : value || null)}
            >
              <Icon path={path} />
              <span>{name}</span>
            </button>
          ))}
        </div>
        <select
          aria-label="Reading and annotation tools"
          value={tool || ''}
          onChange={(e) => setTool(e.target.value || null)}
        >
          {tools.map(([value, name]) => (
            <option key={name} value={value}>
              {name}
            </option>
          ))}
        </select>
        <div className="pdf-bar__actions">
          <button
            title="Search text in this document"
            aria-label="Search text in this document"
            aria-expanded={searchOpen}
            onClick={() => (searchOpen ? closeSearch() : setSearchOpen(true))}
          >
            <Icon path="M17 10a7 7 0 11-14 0 7 7 0 0114 0zm-2 5 6 6" />
          </button>
          <button
            title={bookmarkLabel}
            aria-label={bookmarkLabel}
            aria-pressed={isBookmarked}
            onClick={toggleBookmark}
          >
            <Icon path="M6 3h12v18l-6-4-6 4z" filled={isBookmarked} />
          </button>
          <div className="pdf-bar__more" ref={menu}>
            <button ref={trigger} aria-expanded={more} onClick={() => setMore(!more)}>
              More <span aria-hidden="true">⌄</span>
            </button>
            {more && (
              <div className="pdf-bar__menu" onClick={() => setMore(false)}>
                {toc && <button onClick={() => setTocOpen(!tocOpen)}>Outline</button>}
                <button title="Notes" onClick={() => setAnnotationsOpen(!annotationsOpen)}>
                  Notes
                </button>
                <button title="Bookmarks" onClick={() => setBookmarksOpen(!bookmarksOpen)}>
                  Bookmarks
                </button>
                <button
                  onClick={() => {
                    setProblemsOpen(!problemsOpen);
                    if (!problemsOpen) refreshProblems();
                  }}
                >
                  Problems
                </button>
                <button onClick={onOpenConcepts}>Concepts</button>
                <button aria-pressed={follow} onClick={() => setFollow(!follow)}>
                  {follow ? 'Following another device' : 'Follow another device'}
                </button>
                <button title="Hide toolbar" onClick={() => setChromeVisible(false)}>
                  Hide toolbar
                </button>
              </div>
            )}
          </div>
          <button
            title={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'}
            onClick={toggleFullscreen}
          >
            <Icon
              path={fullscreen ? 'M9 3v6H3m12-6v6h6M9 21v-6H3m12 6v-6h6' : 'M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6'}
            />
          </button>
        </div>
      </div>
    </div>
  );
}
