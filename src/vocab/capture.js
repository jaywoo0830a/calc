import { clean } from './model.js';

// Anchor to the actual occurrence, even when the word appears more than once.
export function capture(range, page, ref, text) {
  const el = range.startContainer.nodeType === 1 ? range.startContainer : range.startContainer.parentElement;
  const viewer = document.querySelector('.viewer[data-vocab-path]');
  if (!viewer || (!page && !ref)) return;
  const root = page?.querySelector('.textLayer') || el.closest('p,li,blockquote,td,h1,h2,h3,h4,h5,h6,pre') || el;
  if (!root?.contains(range.commonAncestorContainer)) return;
  const before = range.cloneRange(),
    after = range.cloneRange();
  before.selectNodeContents(root);
  before.setEnd(range.startContainer, range.startOffset);
  after.selectNodeContents(root);
  after.setStart(range.endContainer, range.endOffset);
  const left = before
    .toString()
    .slice(-300)
    .split(/[.!?。！？]\s+/)
    .pop();
  const right = after
    .toString()
    .slice(0, 300)
    .match(/^[\s\S]*?(?:[.!?。！？](?=\s)|$)/)[0];
  return {
    sentence: clean(left + text + right),
    quote: text,
    ref,
    archiveId: viewer.dataset.vocabArchive,
    filePath: viewer.dataset.vocabPath,
    pageNumber: Number(page?.dataset.page) || 0,
  };
}
