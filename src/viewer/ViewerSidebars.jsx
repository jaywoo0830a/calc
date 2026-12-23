import { useEffect, useRef, useState } from 'react';
import ZipTree from '../components/ZipTree.jsx';
import ArchiveBar from './ArchiveBar.jsx';

function ReadingProgress({ previewRef }) {
  const bar = useRef(null);
  useEffect(() => {
    const el = previewRef.current;
    const indicator = bar.current;
    function update() {
      const distance = el.scrollHeight - el.clientHeight;
      const progress = distance > 0 ? Math.min(1, Math.max(0, el.scrollTop / distance)) : 0;
      indicator.style.transform = 'scaleX(' + progress + ')';
    }
    const observer = new ResizeObserver(update);
    observer.observe(el);
    if (el.firstElementChild) observer.observe(el.firstElementChild);
    el.addEventListener('scroll', update, { passive: true });
    update();
    return () => {
      observer.disconnect();
      el.removeEventListener('scroll', update);
    };
  }, [previewRef]);
  return <div ref={bar} className="reader__progress" aria-hidden="true" />;
}

function Outline({ toc, previewRef, onJump }) {
  const [active, setActive] = useState('');
  useEffect(() => {
    const el = previewRef.current;
    const headings = toc.map((h) => el.querySelector('#' + h.id)).filter(Boolean);
    function track() {
      const threshold = el.getBoundingClientRect().top + 60;
      const atEnd = el.scrollTop > 0 && el.scrollTop + el.clientHeight >= el.scrollHeight - 2;
      const heading = atEnd
        ? headings.at(-1)
        : headings.findLast((h) => h.getBoundingClientRect().top <= threshold);
      setActive((heading || headings[0])?.id);
    }
    track();
    el.addEventListener('scroll', track, { passive: true });
    return () => el.removeEventListener('scroll', track);
  }, [toc, previewRef]);
  return (
    <nav aria-label="On this page">
      {toc.map((h) => (
        <button
          key={h.id}
          className={'viewer__toc-item viewer__toc-item--' + h.tag}
          aria-current={active === h.id ? 'location' : undefined}
          onClick={() => {
            onJump();
            previewRef.current.querySelector('#' + h.id)?.scrollIntoView({ block: 'start' });
          }}
        >
          {h.text}
        </button>
      ))}
    </nav>
  );
}

export default function ViewerSidebars({
  zipTree,
  selectedPath,
  openFile,
  toc,
  previewRef,
  fullscreen,
  markdown,
  archive,
  controls,
  children,
}) {
  const [normalPanel, setNormalPanel] = useState(null);
  const [focusPanel, setFocusPanel] = useState('');
  const [panel, setPanel] = fullscreen ? [focusPanel, setFocusPanel] : [normalPanel, setNormalPanel];
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 64rem)').matches);
  const toggleRef = useRef(null);
  const landing = !selectedPath;
  const current = landing ? 'files' : (panel ?? (wide ? 'files' : ''));
  const showing = current === 'outline' && !toc.length ? '' : current;
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 64rem)');
    const update = () => {
      setWide(mq.matches);
      setNormalPanel(null);
      setFocusPanel('');
    };
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    if (!fullscreen) setFocusPanel('');
    if (!selectedPath) setNormalPanel(null);
    else if (!wide) setPanel('');
  }, [selectedPath, wide, fullscreen, setPanel]);
  useEffect(() => {
    if (!showing || landing) return;
    function escape(e) {
      if (e.key === 'Escape' && !e.defaultPrevented && !e.target.closest('input,textarea,dialog')) {
        setPanel('');
        toggleRef.current?.focus();
      }
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [showing, landing]);
  const toggle = (name) => setPanel(showing === name ? '' : name);
  const dismiss = () => {
    if (!wide) setPanel('');
  };
  const path = selectedPath.split('/');
  const title = path.pop();
  return (
    <div className={'reader' + (landing ? ' reader--home' : '')}>
      {!landing && (
        <div className="reader__bar">
          <button
            ref={toggleRef}
            className="reader__switch"
            aria-expanded={showing === 'files'}
            onClick={() => toggle('files')}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
              <path
                d="M2 5h8l2 3h10v12H2z"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.7"
                strokeLinejoin="round"
              />
            </svg>
            Files
          </button>
          <div className="reader__path" title={selectedPath}>
            <span>{[archive.fileName, ...path].join(' / ')} / </span>
            <strong>{title}</strong>
          </div>
          {!!toc.length && (
            <button
              className="reader__switch"
              aria-expanded={showing === 'outline'}
              onClick={() => toggle('outline')}
            >
              Outline
            </button>
          )}
          {controls}
          {markdown && <ReadingProgress key={selectedPath} previewRef={previewRef} />}
        </div>
      )}
      <div className="viewer__panes">
        {!landing && showing && !wide && (
          <button className="reader__shade" aria-label="Dismiss sidebar" onClick={() => setPanel('')} />
        )}
        <aside hidden={!showing} className="reader__rail" aria-label={showing === 'outline' ? 'Outline' : 'Files'}>
          {landing ? (
            <header>
              <h1>Document viewer</h1>
              <p>
                {zipTree
                  ? 'Select a document to start reading.'
                  : 'Open a ZIP archive to read Markdown, PDFs and images.'}
              </p>
            </header>
          ) : (
            <div className="reader__rail-head">
              <strong>{showing === 'outline' ? 'On this page' : 'Files'}</strong>
              <button
                aria-label="Close sidebar"
                onClick={() => {
                  setPanel('');
                  toggleRef.current?.focus();
                }}
              >
                ×
              </button>
            </div>
          )}
          {showing === 'outline' && <Outline {...{ toc, previewRef }} onJump={dismiss} />}
          <div hidden={showing === 'outline'}>
            {zipTree && (
              <section className="reader__tree">
                <h2>{archive.fileName}</h2>
                <ZipTree
                  key={archive.fileName}
                  tree={zipTree}
                  selectedPath={selectedPath}
                  onSelect={(node) => {
                    dismiss();
                    openFile(node);
                  }}
                />
              </section>
            )}
            <ArchiveBar {...archive} landing={landing} />
          </div>
        </aside>
        {children}
      </div>
    </div>
  );
}
