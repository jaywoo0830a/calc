import { renderMarkdown } from './markdownMath.js';
import hljs from 'highlight.js';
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
  let html = renderMarkdown(markdown);
  if (resolveImage) {
    html = html.replace(/<img\s[^>]*\bsrc="([^"]+)"/g, (match, src) => {
      if (/^(https?:|data:|blob:)/.test(src)) return match;
      const blob = resolveImage(src);
      return blob ? match.replace(src, blob) : match;
    });
  }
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
