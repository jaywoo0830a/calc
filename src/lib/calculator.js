import Decimal from 'decimal.js';

// Guard digits stay internal. Formatting never feeds a subsequent operation.
const D = Decimal.clone({ precision: 48, rounding: Decimal.ROUND_HALF_EVEN });
const pi = D.acos(-1);
const constants = { pi: pi.toString(), e: D.exp(1).toString() };
const operators = { add: '+', sub: '−', mul: '×', div: '÷', pow: '^', mod: 'mod' };
const prefixes = ['y', 'z', 'a', 'f', 'p', 'n', 'µ', 'm', '', 'k', 'M', 'G', 'T', 'P', 'E', 'Z', 'Y'];
export const SI_PREFIX_KEYS = prefixes.map((sym, i) => ({ sym, exp: (i - 8) * 3 })).filter((p) => p.sym);
const fail = (message) => {
  throw new Error(message);
};
function checked(value) {
  if (!value.isFinite()) fail('No finite real result.');
  if (Math.abs(value.e) > 10000) fail('Result exceeds the supported exponent range (±10000).');
  return value;
}
function binary(a, op, b) {
  let value;
  switch (op) {
    case 'add':
      value = a.plus(b);
      break;
    case 'sub':
      value = a.minus(b);
      break;
    case 'mul':
      value = a.times(b);
      break;
    case 'div':
      if (b.isZero()) fail('Cannot divide by zero.');
      value = a.div(b);
      break;
    case 'mod':
      if (b.isZero()) fail('Cannot take a remainder with zero.');
      value = a.mod(b);
      break;
    case 'pow':
      if (a.isZero() && b.isZero()) fail('Zero to the power of zero is undefined here.');
      if (a.isZero() && b.lt(0)) fail('Zero cannot have a negative exponent.');
      if (a.lt(0) && !b.isInteger()) fail('Use an integer power for a negative base.');
      value = a.pow(b);
      if (!a.isZero() && value.isZero()) fail('Result is too small.');
      break;
    default:
      fail('Unknown operator.');
  }
  return checked(value);
}
function trig(x, fn, degrees) {
  if (!degrees && x.abs().gte('1e15')) fail('Use a smaller angle in radians.');
  const turn = degrees ? new D(360) : pi.times(2);
  const angle = x.mod(turn);
  const quarter = turn.div(4);
  // Handle exact axes without treating a nearby angle as a singularity.
  const turns = angle.div(quarter);
  if (turns.isInteger()) {
    const i = (turns.toNumber() + 4) % 4;
    if (fn === 'tan' && i % 2) fail('Tangent is undefined at this angle.');
    return new D(fn === 'sin' ? [0, 1, 0, -1][i] : fn === 'cos' ? [1, 0, -1, 0][i] : 0);
  }
  if (degrees && fn === 'tan' && angle.mod(90).abs().eq(45)) {
    const reduced = angle.plus(360).mod(180);
    return new D(reduced.eq(45) ? 1 : -1);
  }
  const rad = degrees ? angle.times(pi).div(180) : x;
  return rad[fn]();
}
function unary(x, fn, degrees) {
  let value;
  switch (fn) {
    case 'cbrt':
      value = x.cbrt();
      break;
    case 'sqrt':
      if (x.lt(0)) fail('Square root requires a nonnegative value.');
      value = x.sqrt();
      break;
    case 'square':
      value = x.pow(2);
      break;
    case 'cube':
      value = x.pow(3);
      break;
    case 'inv':
      return binary(new D(1), 'div', x);
    case 'abs':
      value = x.abs();
      break;
    case 'sin':
    case 'cos':
    case 'tan':
      value = trig(x, fn, degrees);
      break;
    case 'asin':
    case 'acos':
    case 'atan':
      if (fn !== 'atan' && x.abs().gt(1)) fail('Input must be between −1 and 1.');
      // Preserve exact multiples of 30°, 45° and 90° through inverse operations.
      if (degrees) {
        if (fn === 'atan' && x.abs().eq(1)) return new D(x.lt(0) ? -45 : 45);
        if (fn !== 'atan' && (x.isZero() || x.abs().eq(1) || x.abs().eq('0.5'))) {
          const angle = x.isZero() ? 0 : (x.lt(0) ? -1 : 1) * (x.abs().eq(1) ? 90 : 30);
          return new D(fn === 'asin' ? angle : 90 - angle);
        }
      }
      value = x[fn]();
      if (degrees) value = value.times(180).div(pi);
      break;
    case 'log':
    case 'log2':
    case 'ln':
      if (x.lte(0)) fail('Logarithms require a positive value.');
      value = fn === 'ln' ? x.ln() : x.log(fn === 'log2' ? 2 : 10);
      break;
    case '10x':
      return binary(new D(10), 'pow', x);
    case 'exp':
    case 'ex':
      if (x.abs().gt(24000)) fail('Exponent is out of range.');
      value = x.exp();
      break;
    case 'factorial':
      if (!x.isInteger() || x.lt(0) || x.gt(1000)) fail('Factorial requires an integer from 0 to 1000.');
      value = new D(1);
      for (let i = 2; i <= x.toNumber(); i++) value = value.times(i);
      break;
    default:
      fail('Unknown function. Try sqrt, sin, cos, log or ln.');
  }
  return checked(value);
}

export function formatNumber(text, digits = 10, si = false) {
  const number = new D(text || 0);
  if (number.isZero()) return '0';
  const power = si ? Math.max(-8, Math.min(8, Math.floor(number.e / 3))) : 0;
  const n = number
    .div(new D(10).pow(power * 3))
    .toSignificantDigits(40)
    .toSignificantDigits(digits, D.ROUND_DOWN);
  return (
    (n.e >= digits || n.e < -6 ? n.toExponential() : n.toFixed()) + (power ? ' ' + prefixes[power + 8] : '')
  );
}

// Small numeric grammar. Decimal literals never pass through a JS Number.
export function evaluateExpression(source, { degrees = true, ans = null, temp = null, mem = null } = {}) {
  if (!source.trim()) fail('Enter an expression.');
  if (source.length > 512) fail('Use at most 512 characters.');
  const text = source
    .replaceAll('−', '-')
    .replaceAll('×', '*')
    .replaceAll('÷', '/')
    .replaceAll('π', 'pi')
    .replaceAll('√', 'sqrt');
  const lex = /\s+|(?:\d+\.?\d*|\.\d+)(?:[Ee][+-]?\d+)?|[A-Za-z][A-Za-z0-9]*|[+\-*/^!()]/gy;
  const tokens = [];
  for (let i = 0; i < text.length;) {
    const token = lex.exec(text);
    if (!token) fail('Unexpected character at position ' + (i + 1) + '.');
    if (token[0].trim()) tokens.push(token[0]);
    i = lex.lastIndex;
  }
  let index = 0;
  const take = (t) => tokens[index] === t && (++index, true);
  function atom() {
    const token = tokens[index++];
    if (!token) fail('Expected a number or closing parenthesis.');
    if (/^[\d.]/.test(token)) {
      if (/[eE]/.test(token) && Math.abs(Number(token.split(/[eE]/)[1])) > 10000)
        fail('Exponent is out of range.');
      return checked(new D(token));
    }
    const name = token.toLowerCase();
    if (Object.hasOwn(constants, name)) return new D(constants[name]);
    if (['ans', 't', 'm'].includes(name)) {
      const value = { ans, t: temp, m: mem }[name];
      if (value == null) fail(token + ' has no stored value.');
      return new D(value);
    }
    if (token !== '(' && !take('(')) fail('Expected a number, constant or function.');
    const value = sum();
    if (!take(')')) fail('Missing closing parenthesis.');
    return token === '(' ? value : unary(value, name, degrees);
  }
  function signedPower() {
    if (take('-')) return signedPower().negated();
    if (take('+')) return signedPower();
    let value = atom();
    if (take('!')) value = unary(value, 'factorial');
    if (take('^')) value = binary(value, 'pow', signedPower());
    return value;
  }
  function product() {
    let value = signedPower();
    while (['*', '/', 'mod'].includes(tokens[index])) {
      const op = { '*': 'mul', '/': 'div', mod: 'mod' }[tokens[index++]];
      value = binary(value, op, signedPower());
    }
    return value;
  }
  function sum() {
    let value = product();
    while (tokens[index] === '+' || tokens[index] === '-') {
      const op = tokens[index++] === '+' ? 'add' : 'sub';
      value = binary(value, op, product());
    }
    return value;
  }
  const value = sum();
  if (index !== tokens.length) fail('Check parentheses and use * for multiplication.');
  return value.toString();
}

const empty = {
  current: '',
  left: '',
  op: null,
  locked: false,
  expression: '',
  error: '',
  repeat: null,
  si: false,
};
export const initialCalculator = { ...empty, mem: null, temp: null, ans: null, history: [] };
export const currentValue = (s) => s.current || s.left || '0';

export function shortExpression(text, digits = 10) {
  return text.replace(/\b\d+\.\d{17,}(?:e[+-]?\d+)?/gi, (part) => formatNumber(part, digits) + '…');
}

function completed(s, expression, value) {
  const result = value.toString();
  return {
    ...s,
    ...empty,
    current: result,
    ans: result,
    locked: true,
    expression: expression + ' =',
    history: [{ expression, result }, ...s.history].slice(0, 50),
  };
}
function operand(s, value, label = '') {
  return { ...s, current: value, locked: true, si: false, repeat: null, expression: label, error: '' };
}
function apply(s, { action, value, degrees = true }) {
  const raw = currentValue(s);
  switch (action) {
    case 'clear':
      return { ...s, ...empty };
    case 'ce':
      return { ...s, current: '', si: false, locked: false, repeat: null, expression: '' };
    case 'digit':
    case 'decimal': {
      let cur = s.locked ? '' : s.current;
      const digit = action === 'decimal' ? '.' : value;
      if (!/^[0-9.]$/.test(digit) || (digit === '.' && cur.includes('.'))) return s;
      if (cur.length >= 100) fail('Input is limited to 100 characters.');
      if (digit === '.' && !cur) cur = '0';
      if (digit !== '.' && /^-?0$/.test(cur)) cur = cur.slice(0, -1);
      return { ...s, current: cur + digit, locked: false, repeat: null, si: false, expression: '' };
    }
    case 'backspace':
      if (s.locked) return { ...s, current: '', locked: false, si: false, expression: '', repeat: null };
      if (!s.current && s.op) return { ...s, ...empty, current: s.left, locked: true };
      return { ...s, current: s.current.slice(0, -1).replace(/^-$/, ''), expression: '', si: false };
    case 'negate': {
      const cur = s.current || '0';
      return { ...s, current: cur.startsWith('-') ? cur.slice(1) : '-' + cur, expression: '', repeat: null };
    }
    case 'operator': {
      if (!Object.hasOwn(operators, value)) return s;
      if (!s.current && !s.left && value === 'sub') return { ...s, current: '-0' };
      const left = s.op && s.current ? binary(new D(s.left), s.op, new D(s.current)).toString() : raw;
      return { ...s, ...empty, left, op: value };
    }
    case 'equals': {
      const op = s.op || s.repeat?.op;
      const right = s.op ? s.current : s.repeat?.right;
      if (!op || !right) return s;
      const left = s.op ? s.left : raw;
      const result = binary(new D(left), op, new D(right));
      const rhs = s.op && s.expression ? s.expression : right;
      return { ...completed(s, left + ' ' + operators[op] + ' ' + rhs, result), repeat: { op, right } };
    }
    case 'percent': {
      if (!s.current) return s;
      const amount = new D(s.current).div(100);
      const relative = s.op === 'add' || s.op === 'sub';
      const number = checked(relative ? amount.times(s.left) : amount);
      const label = raw + '%';
      return s.op ? operand(s, number.toString(), label) : completed(s, label, number);
    }
    case 'unary': {
      const result = unary(new D(raw), value, degrees);
      const angle = /^a?(sin|cos|tan)$/.test(value) ? (degrees ? ' DEG' : ' RAD') : '';
      const name = { square: 'sqr', inv: '1/', ex: 'exp', '10x': '10^' }[value] || value;
      const label = name + '(' + raw + ')' + angle;
      return s.op ? operand(s, result.toString(), label) : completed(s, label, result);
    }
    case 'const':
      return Object.hasOwn(constants, value) ? operand(s, constants[value], value === 'pi' ? 'π' : 'e') : s;
    case 'prefix': {
      if (value === 'SI') return { ...s, si: !s.si, locked: true };
      const prefix = SI_PREFIX_KEYS.find((p) => p.sym === value);
      if (!prefix || !s.current) return s;
      return operand(s, checked(new D(raw).times(new D(10).pow(prefix.exp))).toString(), raw + ' ' + value);
    }
    case 'temp':
      return value === 'store' ? { ...s, temp: raw } : s.temp == null ? s : operand(s, s.temp);
    case 'mem':
      if (value === 'clear') return { ...s, mem: null };
      if (value === 'recall') return s.mem == null ? s : operand(s, s.mem);
      return {
        ...s,
        mem: checked(new D(s.mem || 0).plus(value === 'sub' ? new D(raw).negated() : raw)).toString(),
      };
    case 'ans':
      return s.ans == null ? s : operand(s, s.ans);
    case 'recall':
      return operand(s, checked(new D(value)).toString());
    case 'formula': {
      const result = evaluateExpression(value, { ...s, degrees });
      const tag = /\b(?:a?sin|a?cos|a?tan)\s*\(/i.test(value) ? (degrees ? ' [DEG]' : ' [RAD]') : '';
      return completed(s, value.trim() + tag, result);
    }
    default:
      return s;
  }
}
export function calculate(state, event) {
  try {
    const retry = state.error && ['digit', 'decimal'].includes(event.action);
    const s = retry
      ? { ...state, current: '', error: '', locked: false, expression: '', repeat: null, si: false }
      : state.error
        ? { ...state, error: '' }
        : state;
    return apply(s, event);
  } catch (e) {
    return { ...state, error: e.message };
  }
}

export function displayState(s, digits) {
  const value = currentValue(s);
  const result = s.si || s.locked || !s.current ? formatNumber(value, digits, s.si) : value;
  const expression = s.op
    ? formatNumber(s.left, digits) + ' ' + operators[s.op] + ' ' + (s.expression || s.current)
    : s.expression;
  return { result, expression: shortExpression(expression, digits) };
}

export function timeline(state, event) {
  const { past, present, future } = state;
  if (event.action === 'undo')
    return past.length
      ? { past: past.slice(0, -1), present: past.at(-1), future: [present, ...future] }
      : state;
  if (event.action === 'redo')
    return future.length ? { past: [...past, present], present: future[0], future: future.slice(1) } : state;
  if (event.action === 'forget') return { past: [], present: { ...present, history: [] }, future: [] };
  const next = calculate(present, event);
  return next === present ? state : { past: [...past.slice(-49), present], present: next, future: [] };
}

export function readHistory(raw) {
  let list;
  try {
    list = JSON.parse(raw);
  } catch {
    return [];
  }
  if (!Array.isArray(list)) return [];
  return list
    .filter((item) => {
      if (
        typeof item?.expression !== 'string' ||
        item.expression.length > 550 ||
        typeof item.result !== 'string' ||
        item.result.length > 120 ||
        !/^-?\d+(?:\.\d*)?(?:e[+-]?\d+)?$/i.test(item.result)
      )
        return false;
      try {
        return checked(new D(item.result)).isFinite();
      } catch {
        return false;
      }
    })
    .slice(0, 50);
}
