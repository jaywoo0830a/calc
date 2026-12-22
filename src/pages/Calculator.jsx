import { useEffect, useRef, useState } from 'react';
import AppLayout from '../components/AppLayout.jsx';
import Display from '../components/Display.jsx';
import Keypad from '../components/Keypad.jsx';
import { useCalculator } from '../hooks/useCalculator.js';
import { useSound } from '../hooks/useSound.js';
import { formatNumber, shortExpression, SI_PREFIX_KEYS } from '../lib/calculator.js';

const shortcuts = {
  '+': ['operator', 'add'],
  '-': ['operator', 'sub'],
  '*': ['operator', 'mul'],
  '/': ['operator', 'div'],
  '^': ['operator', 'pow'],
  '.': ['decimal'],
  '%': ['percent'],
  Enter: ['equals'],
  '=': ['equals'],
  Escape: ['clear'],
  Backspace: ['backspace'],
  Delete: ['ce'],
};

export default function Calculator() {
  const calc = useCalculator();
  const sound = useSound();
  const [muted, setMuted] = useState(false);
  const [sci, setSci] = useState(false);
  const [inv, setInv] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(() => window.matchMedia('(min-width: 960px)').matches);
  const [panel, setPanel] = useState('');
  const [formula, setFormula] = useState('');
  const [notice, setNotice] = useState('');
  const timer = useRef(null);
  const input = useRef(null);
  const [search, setSearch] = useState('');

  const toggle = (name) => setPanel((p) => (p === name ? '' : name));
  function flash(msg) {
    setNotice(msg);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNotice(''), 2000);
  }
  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => {
    if (panel === 'formula') input.current?.focus();
  }, [panel]);
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      flash('Copied');
    } catch {
      flash('Select the value to copy');
    }
  }
  function handleAction(action, value) {
    if (!muted) {
      try {
        sound.unlock();
        sound.play(['digit', 'decimal', 'equals', 'clear', 'operator'].includes(action) ? action : 'func');
      } catch {
        /* Audio is optional. */
      }
    }
    if (action === 'toggleInv') {
      setInv(!inv);
      return;
    }
    if (action === 'formula') input.current?.focus();
    else if (action !== 'prefix') setPanel('');
    calc.run(action, value);
  }
  // The same keypad edits the expression at the caret while ƒx is open.
  function keypad(action, value) {
    if (panel !== 'formula' || !input.current || action === 'toggleInv') return handleAction(action, value);
    if (action === 'equals') return handleAction('formula', formula);
    const el = input.current;
    let start = el.selectionStart,
      end = el.selectionEnd;
    const selected = formula.slice(start, end);
    let text = value,
      offset = 0;
    if (action === 'clear' || action === 'ce') {
      start = 0;
      end = formula.length;
      text = '';
    }
    if (action === 'backspace') {
      if (start === end) start = Math.max(0, start - 1);
      text = '';
    }
    if (action === 'negate') text = selected ? '-(' + selected + ')' : '-';
    if (action === 'operator')
      text = { add: '+', sub: '-', mul: '*', div: '/', pow: '^', mod: ' mod ' }[value];
    if (action === 'percent') text = '/100';
    if (action === 'ans') text = 'Ans';
    if (action === 'mem' || action === 'temp') {
      if (value !== 'recall') {
        calc.run(action, value);
        return;
      }
      text = action === 'mem' ? 'M' : 'T';
    }
    if (action === 'unary') {
      const suffix = { square: '^2', cube: '^3', factorial: '!' }[value];
      if (suffix) text = (selected ? '(' + selected + ')' : '') + suffix;
      else {
        const fn = { ex: 'exp', inv: '1/', '10x': '10^' }[value] || value;
        text = fn + '(' + selected + ')';
        if (!selected) offset = 1;
      }
    }
    const next = formula.slice(0, start) + text + formula.slice(end);
    if (next.length > 512) {
      flash('Expression is too long');
      return;
    }
    setFormula(next);
    const caret = start + text.length - offset;
    requestAnimationFrame(() => {
      if (el.isConnected) {
        el.focus();
        el.setSelectionRange(caret, caret);
      }
    });
  }
  function changeAngle() {
    calc.setDegrees((d) => !d);
  }
  function recall(value) {
    handleAction('recall', value);
    if (!window.matchMedia('(min-width: 960px)').matches) setHistoryOpen(false);
  }
  useEffect(() => {
    const onKey = (e) => {
      if (e.defaultPrevented || e.isComposing || e.altKey) return;
      if (e.key === 'Escape' && (panel || e.target.matches('input'))) {
        e.preventDefault();
        setPanel('');
        e.target.blur();
        return;
      }
      if (e.target.closest('input,textarea,select,[contenteditable],dialog,[role=dialog]')) return;
      if (e.metaKey || e.ctrlKey) {
        if (e.key.toLowerCase() === 'z') {
          e.preventDefault();
          calc.run(e.shiftKey ? 'redo' : 'undo');
        }
        return;
      }
      if (e.key === 'Enter' && e.target.closest('button,a')) return;
      if (e.key === '(' && panel === 'formula') {
        e.preventDefault();
        keypad('token', '(');
        return;
      }
      if (e.key === '(' || e.key === 'f') {
        e.preventDefault();
        setPanel('formula');
        if (e.key === '(') setFormula('(');
        input.current?.focus();
        return;
      }
      const entry = /^\d$/.test(e.key) ? ['digit', e.key] : shortcuts[e.key];
      if (!entry) return;
      e.preventDefault();
      if (e.target.closest('button,a')) e.target.blur();
      keypad(...entry);
    };
    const paste = (e) => {
      if (e.defaultPrevented || e.target.closest('input,textarea,select,[contenteditable],dialog')) return;
      const text = e.clipboardData?.getData('text/plain').trim();
      if (!text) return;
      e.preventDefault();
      if (text.length > 512) {
        flash('Paste up to 512 characters');
        return;
      }
      setFormula(text);
      setPanel('formula');
      input.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('paste', paste);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('paste', paste);
    };
  });
  const items = calc.history.filter((i) =>
    (i.expression + ' ' + i.result).toLowerCase().includes(search.toLowerCase()),
  );
  return (
    <AppLayout className={'calculator' + (sci ? ' calculator--sci' : '')}>
      <div className={'calculator__layout' + (historyOpen ? ' with-history' : '')}>
        <div className="calculator__main">
          <div className="calculator__toolbar">
            <div className="calculator__modes" role="group" aria-label="Calculator mode">
              <button
                aria-pressed={!sci}
                onClick={() => {
                  setSci(false);
                  setInv(false);
                }}
              >
                Basic
              </button>
              <button aria-pressed={sci} onClick={() => setSci(true)}>
                Scientific
              </button>
            </div>
            <button
              aria-pressed={panel === 'formula'}
              onClick={() => toggle('formula')}
              title="Type a formula (F)"
            >
              ƒx
            </button>
            <button aria-pressed={historyOpen} onClick={() => setHistoryOpen((v) => !v)}>
              History
            </button>
          </div>
          <Display calc={calc} copy={copy} notice={notice} />
          <div className="calculator__toolbar">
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
            <div className="calculator__spacer" />
            <button onClick={changeAngle} title="Switch degree and radian input">
              {calc.degrees ? 'DEG' : 'RAD'}
            </button>
            <button aria-pressed={panel === 'si'} onClick={() => toggle('si')}>
              SI
            </button>
            <select
              aria-label="Display precision"
              value={calc.digits}
              onChange={(e) => calc.setDigits(+e.target.value)}
            >
              {[...new Set([6, 8, 10, 12, 16, 24, 32, calc.digits])]
                .sort((a, b) => a - b)
                .map((n) => (
                  <option value={n} key={n}>
                    {n} digits
                  </option>
                ))}
            </select>
          </div>
          {panel === 'si' && (
            <div className="calculator__panel">
              <div className="calculator__prefixes">
                {SI_PREFIX_KEYS.map(({ sym, exp }) => (
                  <button
                    key={sym}
                    disabled={!calc.current}
                    onClick={() => {
                      handleAction('prefix', sym);
                      setPanel('');
                    }}
                  >
                    {sym}
                    <small>
                      10<sup>{exp}</sup>
                    </small>
                  </button>
                ))}
              </div>
              <button
                onClick={() => {
                  handleAction('prefix', 'SI');
                  setPanel('');
                }}
              >
                {calc.si ? 'Show numeric value' : 'Auto SI · display only'}
              </button>
            </div>
          )}
          {panel === 'formula' && (
            <form
              className="calculator__panel"
              onSubmit={(e) => {
                e.preventDefault();
                handleAction('formula', formula);
              }}
            >
              <div className="calculator__line">
                <input
                  ref={input}
                  aria-label="Expression"
                  placeholder="(2 + 3) * 4 or sin(30)"
                  autoComplete="off"
                  spellCheck={false}
                  value={formula}
                  maxLength={512}
                  onChange={(e) => setFormula(e.target.value)}
                />
                <button type="submit" disabled={!formula.trim()}>
                  Calculate
                </button>
              </div>
              <div className="calculator__line">
                {['(', ')', '^', '!'].map((token) => (
                  <button key={token} type="button" onClick={() => keypad('token', token)}>
                    {token}
                  </button>
                ))}
                <button type="button" onClick={() => keypad('token', '(' + calc.raw + ')')}>
                  Value
                </button>
              </div>
              <small>
                Standard precedence · use * to multiply · {calc.degrees ? 'degrees' : 'radians'} · Enter to
                calculate
              </small>
              <details>
                <summary>Expression guide</summary>
                <p>
                  Use + − * / ^, parentheses, factorial (!), pi, e, Ans, M and T. Functions include sqrt,
                  cbrt, abs, exp, log (base 10), log2, ln, sin, cos, tan, asin, acos and atan.
                </p>
                <p>
                  Try (2 + 3)^2, sqrt(Ans) or 1.25e-3. Here the keypad edits the expression and % inserts
                  /100. Close ƒx for left-to-right keypad calculations.
                </p>
              </details>
            </form>
          )}
          <Keypad onAction={keypad} sciMode={sci} invMode={inv} calc={calc} />
          <footer className="calculator__footer">
            <small>
              {panel === 'formula' ? 'Expression' : 'Sequential'} · {calc.digits} digits · truncated
            </small>
            <button onClick={() => setMuted(sound.toggle())} aria-label="Toggle sound" aria-pressed={muted}>
              {muted ? 'Sound off' : 'Sound on'}
            </button>
          </footer>
        </div>
        {historyOpen && (
          <aside className="calculator__history" aria-label="Calculation history">
            <div className="calculator__line">
              <h2>History</h2>
              <button
                disabled={!calc.history.length}
                onClick={() => {
                  if (confirm('Clear this tab’s calculation history and undo steps?')) {
                    calc.run('forget');
                    setSearch('');
                  }
                }}
              >
                Clear
              </button>
              <button aria-label="Close history" onClick={() => setHistoryOpen(false)}>
                ×
              </button>
            </div>
            <small>
              {calc.volatile ? 'In memory only' : 'This tab'} · {calc.history.length} / 50 results
            </small>
            {!!calc.history.length && (
              <input
                type="search"
                aria-label="Search history"
                value={search}
                placeholder="Search calculations"
                onChange={(e) => setSearch(e.target.value)}
              />
            )}
            <div className="calculator__entries">
              {!calc.history.length ? (
                <div className="calculator__empty">
                  <strong>Your results will appear here.</strong>
                  <p>Select a result to use it in the next calculation.</p>
                  <p>
                    Try <b>200 + 15% =</b> for a percentage increase. Press <b>ƒx</b> for parentheses and
                    powers.
                  </p>
                </div>
              ) : !items.length ? (
                <p>No matching calculations.</p>
              ) : (
                items.map(({ expression, result }, i) => (
                  <button key={i} onClick={() => recall(result)} title={'Use ' + result}>
                    <span>{shortExpression(expression, calc.digits)}</span>
                    <strong>{formatNumber(result, calc.digits)}</strong>
                  </button>
                ))
              )}
            </div>
          </aside>
        )}
      </div>
    </AppLayout>
  );
}
