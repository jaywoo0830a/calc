import { parse, derivative } from 'mathjs';
import { validateVarName } from './relation.js';

const constants = new Set(['pi', 'PI', 'e', 'E', 'tau', 'phi']);
const functions = new Set(('abs sqrt cbrt exp log log2 log10 sin cos tan asin acos atan atan2 sinh cosh tanh asinh acosh atanh sec csc cot sign floor ceil round min max pow nthRoot hypot mod').split(' '));

// Only infer scaling from products, quotients and constant powers.
// A local elasticity alone cannot establish a global power law.
function exponent(node, name) {
  if (node.isParenthesisNode) return exponent(node.content, name);
  if (node.isConstantNode) return 0;
  if (node.isSymbolNode) return Number(node.name === name);
  const [a, b] = node.args;
  const left = exponent(a, name);
  if (node.op === '*' || node.op === '/') {
    return left + (node.op === '*' ? 1 : -1) * exponent(b, name);
  }
  if ((node.op === '-' || node.op === '+') && !b) return left;
  if (node.name === 'sqrt') return left / 2;
  if (node.name === 'cbrt') return left / 3;
  if ((node.op === '^' || node.name === 'pow') && b) {
    let power = b;
    while (power.isParenthesisNode) power = power.content;
    if (power.isConstantNode) return left * power.value;
    if (power.fn === 'unaryMinus' && power.args[0].isConstantNode) return -left * power.args[0].value;
  }
  return NaN;
}

function differentiate(node, name) {
  try {
    const result = derivative(node, name, { simplify: false });
    return result.compile();
  } catch { return null; }
}

export function createModel(expr, input, output) {
  const node = parse(expr);
  const names = new Set([input]);
  let hasInput = false;
  let size = 0;
  node.traverse((part, path) => {
    if (++size > 100) throw Error('Use a shorter expression.');
    if (part.isSymbolNode && path !== 'fn') {
      const key = part.name;
      if (key === input) hasInput = true;
      if (key === input || !constants.has(key)) {
        if (!validateVarName(key) || key === output) throw Error('Check input and output names.');
        names.add(key);
      }
    } else if (part.isFunctionNode) {
      if (!functions.has(part.name)) throw Error('Unsupported function: ' + part.name);
    } else if (part.isOperatorNode) {
      if (!['+', '-', '*', '/', '^', '%'].includes(part.op)) throw Error('Use scalar arithmetic.');
    } else if (!part.isConstantNode && !part.isParenthesisNode && path !== 'fn') {
      throw Error('Use a single numeric expression.');
    }
  });
  if (names.size > 10) throw Error('Use up to ten variables.');
  if (!hasInput && names.size > 1) {
    throw Error('Choose an input variable used in the formula: ' + [...names].slice(1).join(', '));
  }
  const code = node.compile();
  const variables = [...names].map(name => ({
    name, power: exponent(node, name), partial: differentiate(node, name),
  }));
  return { variables, code };
}

function real(code, scope) {
  try {
    const y = code.evaluate(scope);
    return Number.isFinite(y) ? y : NaN;
  } catch { return NaN; }
}

export function bindModel(model, values) {
  const scope = new Map();
  for (const { name } of model.variables.slice(1)) {
    const raw = Object.hasOwn(values, name) ? values[name] : 1;
    scope.set(name, raw === '' ? NaN : Number(raw));
  }
  const [axis] = model.variables;
  function at(name, x, code = model.code) {
    const old = scope.get(name);
    scope.set(name, x);
    const y = real(code, scope);
    scope.set(name, old);
    return y;
  }
  const f = x => at(axis.name, x);
  function slope(variable, x) {
    if (!Number.isFinite(at(variable.name, x))) return NaN;
    const exact = variable.partial && at(variable.name, x, variable.partial);
    if (Number.isFinite(exact)) return exact;
    const h = 1e-5 * Math.max(1, Math.abs(x));
    return (at(variable.name, x+h) - at(variable.name, x-h)) / (2*h);
  }
  const fp = x => slope(axis, x);
  const fpp = x => {
    // Keep both samples inside the positive domain for small activities.
    const h = 1e-3 * (Math.abs(x) || 1);
    if (axis.partial) return (fp(x+h) - fp(x-h)) / (2*h);
    return (f(x+h) - 2*f(x) + f(x-h)) / (h*h);
  };
  function scenario(x, percent) {
    scope.set(axis.name, x);
    const base = f(x);
    const rows = model.variables.map(variable => {
      const value = scope.get(variable.name);
      const rate = slope(variable, value);
      const doubled = at(variable.name, value*2);
      return { ...variable, value, rate, doubled, elasticity: base ? value*rate/base : NaN,
        ratio: base ? doubled/base : NaN };
    });
    const next = x * (1 + percent/100);
    const actual = f(next);
    const estimate = base + fp(x)*(next-x);
    return { rows, base, next, actual, estimate };
  }
  return { f, fp, fpp, scenario };
}

export function compensate(axis, other, factor) {
  if (!(factor > 0 && axis.value > 0 && other.value > 0 && other.power)) return NaN;
  return other.value * factor ** (-axis.power / other.power);
}
