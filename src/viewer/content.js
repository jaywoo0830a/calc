import { marked } from 'marked';
import katex from 'katex';
import hljs from 'highlight.js';
import 'katex/contrib/mhchem';
import { resolvePath, IMAGE_EXT_RE } from './archive.js';

/** 속성값 안전 이스케이프 (blob URL/파일명) */
function escapeAttr(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

/**
 * 이미지 파일 경로 → 뷰어에 표시할 <img> HTML.
 * blobMap에 blob URL이 있으면 사용한다. 없으면 ''를 반환해
 * 호출부가 기존 오류 표시/폴백을 하도록 둔다.
 */
function imageHtmlFor(path, blobMap) {
  if (!blobMap) return '';
  const url = blobMap[path] || blobMap[path.split('/').pop()];
  if (!url) return '';
  return `<img src="${escapeAttr(url)}" alt="${escapeAttr(path.split('/').pop())}">`;
}

function processContent(markdown, resolveImage) {
  // ── 토크나이저: 문자 단위로 $$ / $ 블록을 안전하게 추출 ──
  const mathBlocks = [];
  let out = '';
  let i = 0;
  const len = markdown.length;

  while (i < len) {
    // Escape 문자 — 다음 글자와 함께 그대로 통과
    if (markdown[i] === '\\' && i + 1 < len) {
      out += markdown[i] + markdown[i + 1];
      i += 2;
      continue;
    }
    // $$ display math
    if (markdown[i] === '$' && markdown[i + 1] === '$') {
      const start = i;
      i += 2;
      while (i < len) {
        if (markdown[i] === '\\' && i + 1 < len) {
          i += 2;
          continue;
        }
        if (markdown[i] === '$' && markdown[i + 1] === '$') {
          i += 2;
          break;
        }
        i++;
      }
      mathBlocks.push(markdown.slice(start, i));
      out += '%%MATH' + (mathBlocks.length - 1) + '%%';
      continue;
    }
    // $ inline math (allow multi-line within same paragraph)
    if (markdown[i] === '$') {
      const start = i;
      i++;
      while (i < len) {
        // paragraph break (blank line) → stop, inline math shouldn't span paragraphs
        if (markdown[i] === '\n' && i + 1 < len && markdown[i + 1] === '\n') break;
        if (markdown[i] === '\\' && i + 1 < len) {
          i += 2;
          continue;
        }
        if (markdown[i] === '$') {
          i++;
          break;
        }
        i++;
      }
      const raw = markdown.slice(start, i);
      if (raw.startsWith('$') && raw.endsWith('$') && raw.length > 2 && !raw.startsWith('$$')) {
        mathBlocks.push(raw);
        out += '%%MATH' + (mathBlocks.length - 1) + '%%';
      } else {
        out += raw;
      }
      continue;
    }
    out += markdown[i];
    i++;
  }

  let html = marked.parse(out, { breaks: true, gfm: true });
  if (resolveImage) {
    html = html.replace(/<img\s[^>]*\bsrc="([^"]+)"/g, (match, src) => {
      if (/^(https?:|data:|blob:)/.test(src)) return match;
      const blob = resolveImage(src);
      return blob ? match.replace(src, blob) : match;
    });
  }
  // Restore literal TeX in Markdown code spans and fenced code before highlighting.
  html = html.replace(/<code\b[^>]*>[\s\S]*?<\/code>|%%MATH(\d+)%%/g, (match, i) => {
    if (i === undefined) {
      return match.replace(/%%MATH(\d+)%%/g, (token, index) => escapeAttr(mathBlocks[index] ?? token));
    }
    if (!mathBlocks[i]) return match;
    const m = mathBlocks[+i];
    const tex = m.startsWith('$$') ? m.slice(2, -2).trim() : m.slice(1, -1).trim();
    try {
      const formula = katex.renderToString(tex, {
        displayMode: m.startsWith('$$'),
        throwOnError: false,
        trust: true,
        strict: false,
      });
      // Keep controls free of text so saved Markdown selection offsets stay valid.
      const display = m.startsWith('$$') ? ' md-math--display' : '';
      const speaker = formula.includes('class="katex-mathml"') ? `<button type="button" class="md-math__speak" aria-label="Read formula in English" title="Read formula in English" hidden><svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4 5 9H2v6h3l6 5zM15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14"/><rect x="5" y="5" width="14" height="14" rx="2" fill="currentColor"/></svg></button>` : '';
      return `<span class="md-math${display}"><span class="md-math__window"><span class="md-math__ink">${formula}</span></span>${speaker}<button type="button" class="md-math__open" aria-label="Enlarge formula" title="Enlarge formula" hidden><svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M3 9V3h6m6 0h6v6M3 15v6h6m6 0h6v-6"/></svg></button></span>`;
    } catch {
      return m;
    }
  });

  // ── Apply syntax highlighting to code blocks ──────────────────────────
  html = html.replace(
    /<pre><code(?:\s+class="language-(\w+)")?>([\s\S]*?)<\/code><\/pre>/g,
    (match, lang, code) => {
      const decoded = code
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&')
        .replace(/&quot;/g, '"')
        .replace(/&#0?39;/g, "'");
      try {
        if (lang && hljs.getLanguage(lang)) {
          const highlighted = hljs.highlight(decoded, { language: lang }).value;
          return `<pre><code class="hljs language-${lang}">${highlighted}</code></pre>`;
        }
        const auto = hljs.highlightAuto(decoded);
        return `<pre><code class="hljs language-${auto.language || ''}">${auto.value}</code></pre>`;
      } catch {
        return match;
      }
    },
  );

  return html;
}

/** HTML entity decode — handles &#39;, &amp;, etc. */
function decodeEntities(text) {
  const el = document.createElement('span');
  el.innerHTML = text;
  return el.textContent;
}

/** 렌더링된 HTML에서 h1~h3 제목을 추출하여 TOC 배열과 ID 주입된 HTML 반환 */
function extractToc(html) {
  const toc = [];
  let counter = 0;
  const withIds = html.replace(/<(h[123])([^>]*)>([^<]*)<\/\1>/gi, (match, tag, attrs, text) => {
    const id = `hd-${counter++}`;
    const clean = decodeEntities(text.replace(/<[^>]+>/g, '').trim());
    toc.push({ id, tag: tag.toLowerCase(), text: clean || '(empty)' });
    return `<${tag}${attrs} id="${id}">${text}</${tag}>`;
  });
  return { html: withIds, toc };
}
function resolveImagePath(src, dir, blobMap) {
  // 이미 절대 URL(프로토콜/프로토콜 상대)이면 그대로
  if (/^(https?:|data:|blob:|\/\/)/.test(src)) return blobMap[src] || null;

  // 루트 절대경로(/images/a.svg)는 ZIP 루트 기준으로 해석
  const normalized = resolvePath(dir, src);
  // blobMap 에서 여러 변형 시도
  return (
    blobMap[normalized] ||
    blobMap[normalized.split('/').pop()] || // 파일명만
    blobMap[src] || // 원본 그대로
    null
  );
}

// Every entry point reads the same document representation. Object URLs for
// PDFs are created only after navigation has won the race to commit.
export async function readDocument(entry, path) {
  const file = entry.zip.files[path];
  if (!file || file.dir) throw new Error('Document not found');
  if (/\.pdf$/i.test(path)) return { pdf: await file.async('blob') };
  if (IMAGE_EXT_RE.test(path)) return { html: imageHtmlFor(path, entry.blobs), toc: [] };
  const dir = path.slice(0, path.lastIndexOf('/') + 1);
  const markdown = await file.async('text');
  return extractToc(processContent(markdown, (src) => resolveImagePath(src, dir, entry.blobs)));
}
