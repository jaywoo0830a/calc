import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createFormulaReader } from './formulaReader.js';
import FormulaDialog from './FormulaDialog.jsx';

function updateEdges(view) {
  const end = view.scrollWidth - view.clientWidth;
  view.classList.toggle('has-left', view.scrollLeft > 1);
  view.classList.toggle('has-right', end - view.scrollLeft > 1);
}

// Read all natural widths before changing layout. The ink stays max-content even
// when the surrounding line scrolls, so loading KaTeX fonts also triggers a refit.
function observeFormulas(root) {
  const items = [];
  for (const box of root.querySelectorAll('.md-math')) {
    const view = box.querySelector('.md-math__window');
    const ink = view?.querySelector('.md-math__ink');
    const button = box.querySelector('.md-math__open');
    if (!ink || !button) continue;
    const speaker = box.querySelector('.md-math__speak');
    // A cell sizes itself from its contents, including the controls. Measuring
    // against it makes the enlarge button appear and disappear on every refit.
    const table = box.closest('table');
    let parent = table || box.parentElement;
    while (!table && parent !== root && getComputedStyle(parent).display === 'inline') parent = parent.parentElement;
    items.push({
      box,
      view,
      ink,
      button,
      speaker,
      parent,
      table,
      scale: 100,
      display: box.classList.contains('md-math--display'),
    });
  }
  if (!items.length) return;
  const canSpeak = !!(window.speechSynthesis && window.SpeechSynthesisUtterance);
  for (const { speaker } of items) {
    if (speaker) speaker.hidden = !canSpeak;
  }

  function fit() {
    const enlarged = Number(getComputedStyle(root).getPropertyValue('--md-font-scale')) > 1;
    const widths = new Map();
    const sizes = items.map(({ box, ink, parent, speaker, scale, table }) => {
      if (!widths.has(parent)) {
        const style = getComputedStyle(parent);
        widths.set(parent, parent.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight));
      }
      const style = getComputedStyle(box);
      const reserved = speaker && !speaker.hidden ? speaker.offsetWidth + parseFloat(style.columnGap) : 0;
      const width = widths.get(parent) - reserved;
      const natural = ink.getBoundingClientRect().width / (scale / 100);
      const long = natural > width + 0.5;
      // One scrollbar for the whole table. Keep every cell at natural scale.
      if (table) return { long, scale: 100 };
      const ratio = (width - 2) / natural;
      const shrink = long && !enlarged && ratio >= 1 / 1.2 && ratio * parseFloat(style.fontSize) >= 15;
      // Keep the previous scale when only sub-pixel font rounding changed.
      const desired = shrink ? ratio * 100 : 100;
      return {
        long,
        scale: shrink && scale < 100 && Math.abs(scale - desired) < 0.3 ? scale : Math.floor(desired * 10) / 10,
      };
    });
    items.forEach(({ box, ink, button, view, display, table }, i) => {
      const { long, scale } = sizes[i];
      const showButton = long && scale === 100;
      if (button.hidden === showButton) button.hidden = !showButton;
      if (table) return;
      box.classList.toggle('md-math--line', display || long);
      if (items[i].scale !== scale) {
        items[i].scale = scale;
        ink.style.fontSize = scale + '%';
      }
      if (showButton) view.tabIndex = 0;
      else view.removeAttribute('tabindex');
    });
    for (const { view, table } of items) if (!table) updateEdges(view);
  }
  fit();
  let frame;
  const observer = new ResizeObserver(() => {
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(fit);
  });
  for (const { parent, ink } of items) {
    observer.observe(parent);
    observer.observe(ink);
  }
  return () => {
    observer.disconnect();
    cancelAnimationFrame(frame);
  };
}

export default function MarkdownContent({ html, onClick }) {
  const ref = useRef(null);
  // Preserve the observed nodes, their scroll offsets and active text selections.
  const markup = useMemo(() => ({ __html: html }), [html]);
  const [source, setSource] = useState(null);
  const reader = useMemo(() => createFormulaReader(), []);
  useLayoutEffect(() => {
    const disconnect = observeFormulas(ref.current);
    return () => {
      disconnect?.();
      reader.stop();
    };
  }, [html, reader]);

  function handleClick(event) {
    const speaker = event.target.closest('.md-math__speak');
    if (speaker) {
      event.preventDefault();
      reader.toggle(speaker);
      return;
    }
    const button = event.target.closest('.md-math__open');
    if (!button) return onClick(event);
    event.preventDefault();
    setSource(button.parentElement.querySelector('.md-math__ink'));
  }

  return (
    <>
      <div
        ref={ref}
        className="viewer__content markdown-body"
        onClick={handleClick}
        onScrollCapture={(e) => {
          if (e.target.matches('.md-math__window')) updateEdges(e.target);
        }}
        dangerouslySetInnerHTML={markup}
      />
      {source && <FormulaDialog source={source} dismiss={() => setSource(null)} />}
    </>
  );
}
