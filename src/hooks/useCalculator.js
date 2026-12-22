import { useEffect, useReducer, useState } from 'react';
import { initialCalculator, timeline, displayState, currentValue, readHistory } from '../lib/calculator.js';

const key = 'calc.history.v1';
function init() {
  let history = [];
  try {
    history = readHistory(sessionStorage.getItem(key));
  } catch {}
  return {
    past: [],
    present: { ...initialCalculator, history, ans: history[0]?.result ?? null },
    future: [],
  };
}

export function useCalculator() {
  const [{ past, present, future }, dispatch] = useReducer(timeline, null, init);
  const [digits, setDigits] = useState(() => {
    try {
      const n = Number(localStorage.getItem('calc_digits'));
      if (Number.isInteger(n) && n >= 4 && n <= 32) return n;
    } catch {}
    return 10;
  });
  const [degrees, setDegrees] = useState(true);
  const [volatile, setVolatile] = useState(false);
  useEffect(() => {
    try {
      if (present.history.length) sessionStorage.setItem(key, JSON.stringify(present.history));
      else sessionStorage.removeItem(key);
      setVolatile(false);
    } catch {
      setVolatile(true);
    }
  }, [present.history]);
  useEffect(() => {
    try {
      localStorage.setItem('calc_digits', String(digits));
    } catch {}
  }, [digits]);
  return {
    ...present,
    ...displayState(present, digits),
    raw: currentValue(present),
    digits,
    setDigits,
    degrees,
    setDegrees,
    volatile,
    canUndo: !!past.length,
    canRedo: !!future.length,
    run: (action, value) => dispatch({ action, value, degrees }),
  };
}
