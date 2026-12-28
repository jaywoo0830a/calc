import { Marked, Tokenizer } from 'marked';
import katex from 'katex';
import 'katex/contrib/mhchem';

// Let Marked determine block, code, link and cell boundaries before rendering
// TeX. A missing delimiter must not eat the rest of the document.
const expression = /^(\${1,2})((?:\\[\s\S]|[^\\$])+)\1/;
const display = /^ {0,3}\$\$((?:\\[\s\S]|[^\\$])+)\$\$[ \t]*(?=\n|$)/;

function inlineMath(src) {
  const match = expression.exec(src);
  if (!match || !match[2].trim()) return;
  // Don't mistake the start of another price or formula for a closing $.
  if (/\s$/.test(match[2])) {
    const next = src.charAt(match[0].length);
    const anotherPrice = /^\d/.test(match[2]) && /[\d$]/.test(next);
    const anotherMath = /\S/.test(next) && expression.test(src.slice(match[0].length - match[1].length));
    if (anotherPrice || anotherMath) return;
  }
  return { type: 'math', raw: match[0], text: match[2].trim(), display: match[1] === '$$' };
}

// GFM splits rows before inline tokenization, including at bars in |x|,
// P(A | B) and TeX's \|. Only protect bars in complete, same-row spans,
// and never take away a separator needed for the declared column count.
function protectRow(row, columns, tokenizer) {
  if (!row.includes('$') && !row.includes('`')) return row;
  const separators = (s) => (s.replace(/\\./g, '').match(/\|/g) || []).length;
  const interior = row.trim().replace(/^\||\|$/g, '');
  let extra = separators(interior) - (columns - 1);
  let result = '';
  for (let i = 0; i < row.length;) {
    if (row[i] === '\\') {
      result += row.slice(i, i + 2);
      i += 2;
      continue;
    }
    const code = row[i] === '`';
    const token = code ? tokenizer.codespan(row.slice(i)) : row[i] === '$' && inlineMath(row.slice(i));
    if (token) {
      const bars = separators(token.raw);
      // In `$unfinished | $|x|$` the first bar is a cell boundary.
      const crossesCell = !code && bars === 1 && token.text.endsWith('|') && !token.text.endsWith('\\|');
      if (!crossesCell && (!bars || bars <= extra)) {
        extra -= bars;
        // Keep GFM's \| unescaping in code spans and preserve TeX verbatim.
        result += code
          ? token.raw.replace(/\\.|\|/g, (part) => part === '|' ? '\0' : part)
          : token.raw.replaceAll('|', '\0');
        i += token.raw.length;
        continue;
      }
    }
    result += row[i++];
  }
  return result;
}

class MathTokenizer extends Tokenizer {
  paragraph(src) {
    const token = super.paragraph(src);
    // A line starting with + or - inside inline TeX is not a Markdown list.
    if (!token || !/^\n {0,3}[+-][ \t]/.test(src.slice(token.raw.length))) return token;
    const dollars = token.raw.replace(/\\./g, '').match(/\$/g);
    if (!dollars || dollars.length % 2 === 0) return token;
    const start = token.raw.lastIndexOf('$');
    const math = inlineMath(src.slice(start));
    if (!math || /\n\s*\n|\n *[|>`~]/.test(math.raw)) return token;
    const end = src.indexOf('\n', start + math.raw.length);
    const text = src.slice(0, end === -1 ? src.length : end);
    return { type: 'paragraph', raw: text, text, tokens: this.lexer.inline(text) };
  }

  table(src) {
    const match = this.rules.block.table.exec(src);
    if (!match || !this.rules.other.tableDelimiter.test(match[2])) return;
    const columns = match[2].replace(this.rules.other.tableAlignChars, '').split('|').length;
    const lines = match[0].replace(/\n+$/, '').split('\n');
    // A standalone display immediately below a table starts a new block.
    const end = lines.findIndex((line, i) => i >= 2 && (/^ {0,3}\$\$\s*$/.test(line) || display.test(line)));
    if (end >= 0) lines.length = end;
    const masked = lines.map((line) => protectRow(line, columns, this)).join('\n');
    const table = super.table(masked);
    if (!table || !masked.includes('\0')) return table;
    table.raw = lines.join('\n');
    for (const cells of [table.header, ...table.rows]) {
      for (const cell of cells) {
        if (!cell.text.includes('\0')) continue;
        cell.text = cell.text.replaceAll('\0', '|');
        cell.tokens = this.lexer.inline(cell.text);
      }
    }
    return table;
  }
}

// Keep the controls text-free so saved selection offsets stay valid.
const speaker = `<button type="button" class="md-math__speak" aria-label="Read formula in English" title="Read formula in English" hidden><svg
  aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none"
  stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path
  d="M11 4 5 9H2v6h3l6 5zM15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14"/><rect
  x="5" y="5" width="14" height="14" rx="2" fill="currentColor"/></svg></button>`;
const enlarge = `<button type="button" class="md-math__open" aria-label="Enlarge formula" title="Enlarge formula" hidden><svg
  aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
  stroke="currentColor" stroke-width="1.8"><path
  d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/></svg></button>`;

function renderMath({ text, display, raw }) {
  try {
    const formula = katex.renderToString(text, {
      displayMode: display,
      throwOnError: false,
      trust: true,
      strict: false,
    });
    const classes = display ? 'md-math md-math--display' : 'md-math';
    const controls = formula.includes('class="katex-mathml"') ? speaker + enlarge : enlarge;
    return `<span class="${classes}"><span class="md-math__window"><span class="md-math__ink">${formula}</span></span>${controls}</span>`;
  } catch {
    return raw.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  }
}

const markdown = new Marked({
  breaks: true,
  gfm: true,
  walkTokens(token) {
    // Image alt text is an attribute, not a place for formula controls.
    if (token.type === 'image' && token.text.includes('$')) token.tokens = undefined;
  },
  extensions: [
    {
      name: 'math',
      level: 'inline',
      start: (src) => src.indexOf('$'),
      tokenizer(src) {
        const math = inlineMath(src);
        if (math) return math;
        // Keep unmatched pairs literal rather than reopening at the second $.
        if (src.startsWith('$$')) return { type: 'text', raw: '$$', text: '$$' };
      },
      renderer: renderMath,
    },
    {
      name: 'displayMath',
      level: 'block',
      start: (src) => src.search(/\n {0,3}\$\$/),
      tokenizer(src) {
        const match = display.exec(src);
        if (match && match[1].trim()) {
          return { type: 'displayMath', raw: match[0], text: match[1].trim(), display: true };
        }
      },
      renderer: renderMath,
    },
  ],
});

export function renderMarkdown(source) {
  // Reserve NUL for protected bars during GFM cell splitting.
  return markdown.parse(source.replaceAll('\0', '\uFFFD'), { tokenizer: new MathTokenizer() });
}
