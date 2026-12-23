import { useEffect, useRef } from 'react';
import { formatNumber } from '../lib/calculator.js';

export default function Display({ calc, copy, notice, expressionMode }) {
  const result = useRef(null);
  useEffect(() => {
    result.current.scrollLeft = result.current.scrollWidth;
  }, [calc.result]);
  return (
    <section className="calculator__display" aria-label="Calculator display">
      <div className="calculator__line">
        <small className="calculator__method">{expressionMode ? 'Expression' : 'Sequential'}</small>
        <button
          onClick={() => calc.run('undo')}
          disabled={!calc.canUndo}
          title="Undo (⌘/Ctrl Z)"
          aria-label="Undo"
        >
          ↶
        </button>
        <button
          onClick={() => calc.run('redo')}
          disabled={!calc.canRedo}
          title="Redo (⌘/Ctrl Shift Z)"
          aria-label="Redo"
        >
          ↷
        </button>
        <button onClick={() => copy(calc.result)} disabled={!!calc.error}>
          Copy
        </button>
      </div>
      <div className="calculator__readout">
        <div className="calculator__registers">
          {calc.mem != null && (
            <button onClick={() => calc.run('mem', 'recall')} title={'Recall memory ' + calc.mem}>
              M = {formatNumber(calc.mem, 6)}
            </button>
          )}
          {calc.temp != null && (
            <button onClick={() => calc.run('temp', 'recall')} title={'Recall T ' + calc.temp}>
              T = {formatNumber(calc.temp, 6)}
            </button>
          )}
        </div>
        <span role="status">{notice}</span>
      </div>
      <div className="calculator__expression" title={calc.expression}>
        {calc.expression || '\u00a0'}
      </div>
      <div
        className="calculator__result"
        ref={result}
        title={calc.raw}
        aria-live="polite"
        style={{
          fontSize: calc.result.length > 20 ? '1.35rem' : calc.result.length > 13 ? '1.8rem' : undefined,
        }}
      >
        {calc.result}
      </div>
      {calc.error && <p role="alert">{calc.error}</p>}
    </section>
  );
}
