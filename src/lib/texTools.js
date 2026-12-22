import katex from 'katex';
import 'katex/contrib/mhchem';

export function readMacros(text) {
  const macros = {};
  for (const line of text.split('\n').filter((s) => s.trim())) {
    const match = line.match(/^\s*(\\[A-Za-z]+)\s*=\s*(.+)$/);
    if (!match) throw Error('Use one macro per line, for example \\RR = \\mathbb{R}.');
    macros[match[1]] = match[2];
  }
  return macros;
}

export function render(tex, displayMode = true, macros = {}) {
  return katex.renderToString(tex, {
    displayMode,
    macros: { ...macros },
    throwOnError: true,
    strict: 'ignore',
    trust: false,
    maxSize: 50,
    maxExpand: 1000,
  });
}

export function diagnose(tex, display, macros) {
  try {
    return { html: render(tex, display, macros) };
  } catch (error) {
    const pos = Math.min(tex.length, error.position ?? tex.length);
    const lines = tex.slice(0, pos).split('\n');
    const message = error.message
      .replace(/^KaTeX parse error: /, '')
      .split(/ at (?:position \d+|end of input)/)[0];
    let fix, hint;
    const mismatch = message.match(/\\begin\{(\w+\*?)\} matched/);
    if (mismatch)
      fix = tex.slice(0, pos) + tex.slice(pos).replace(/^\\end\{[^}]+\}/, '\\end{' + mismatch[1] + '}');
    else if (/Double (super|sub)script/.test(message))
      hint = 'Group the scripts with braces, for example x^{2^3} or x_{i_j}.';
    else if (/Undefined control/.test(message)) {
      hint = 'Check the spelling or search Symbols for a supported command.';
    } else if (pos === tex.length && !tex.includes('%')) {
      const braces = tex
        .replace(/\\./g, '')
        .split('')
        .reduce((n, c) => n + (c === '{' ? 1 : c === '}' ? -1 : 0), 0);
      if (braces > 0 && braces < 32) fix = tex + '}'.repeat(braces);
      else if (/end of input|EOF/.test(error.message))
        hint = 'Check for a missing argument, closing delimiter or environment end.';
    }
    if (fix === tex) fix = undefined;
    if (fix) {
      try {
        render(fix, display, macros);
      } catch {
        fix = undefined;
      }
    }
    return {
      message,
      pos,
      length: error.length || 1,
      line: lines.length,
      column: lines.at(-1).length + 1,
      fix,
      hint,
    };
  }
}

export function matrixTex(type, rows, cols, cells) {
  const lines = Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => {
      const equation = type === 'aligned' || type === 'system';
      const value = cells[r + ',' + c]?.trim() || (equation ? '' : '0');
      if (/\\\\|&/.test(value.replace(/\\&/g, ''))) throw Error('Unexpected cell separator.');
      return equation && c === 1 ? '= ' + value : value;
    }).join(' & '),
  );
  const env = type === 'system' ? 'aligned' : type;
  return (
    (type === 'system' ? '\\left\\{' : '') +
    '\\begin{' +
    env +
    '}\n' +
    lines.join(' \\\\\n') +
    '\n\\end{' +
    env +
    '}' +
    (type === 'system' ? '\\right.' : '')
  );
}

export function libraryItems(data) {
  if (!Array.isArray(data) || data.length > 500)
    throw Error('Choose a library array with up to 500 entries.');
  return data.map((item) => {
    if (
      !item ||
      typeof item.tex !== 'string' ||
      !item.tex.trim() ||
      item.tex.length > 20000 ||
      typeof item.title !== 'string' ||
      !item.title.trim()
    )
      throw Error('Each entry needs a title and LaTeX source.');
    const { title, tex, folder, tags, favorite, macros } = item;
    return {
      title,
      tex,
      folder: String(folder || ''),
      tags: String(tags || ''),
      favorite: !!favorite,
      macros: String(macros || ''),
    };
  });
}
