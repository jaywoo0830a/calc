import { useCallback, useLayoutEffect, useMemo, useState } from 'react';
import FormulaActions from './FormulaActions.jsx';
import FormulaDialog from './FormulaDialog.jsx';

export default function MarkdownContent({ html, onClick }) {
  // Opening the popup must not replace selected text or reset scroll positions.
  const markup = useMemo(() => ({ __html: html }), [html]);
  const [box, setBox] = useState(null);
  const [source, setSource] = useState(null);
  const dismiss = useCallback(() => {
    setBox(null);
    setSource(null);
  }, []);
  useLayoutEffect(dismiss, [html, dismiss]);

  function activate(event) {
    const formula = event.target.closest('.md-math');
    if (!formula || event.target.closest('a, img')) return onClick(event);
    if (event.detail && window.getSelection()?.isCollapsed === false) return;
    setBox((current) => current === formula ? null : formula);
  }

  return (
    <>
      <div
        className="viewer__content markdown-body"
        onClick={activate}
        onKeyDown={(event) => {
          if (!event.target.matches('.md-math') || !['Enter', ' '].includes(event.key)) return;
          event.preventDefault();
          if (!event.repeat) event.target.click();
        }}
        dangerouslySetInnerHTML={markup}
      />
      {box && (
        <FormulaActions
          box={box}
          dismiss={dismiss}
          expand={() => {
            box.focus({ preventScroll: true });
            setBox(null);
            setSource(box.querySelector('.md-math__ink'));
          }}
        />
      )}
      {source && <FormulaDialog source={source} dismiss={dismiss} />}
    </>
  );
}
