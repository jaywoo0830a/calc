import { useState } from 'react';
import { saveAnnotation } from '../../lib/storage.js';

export default function CommentEditor({
  draft,
  onClose,
  filePath,
  annotations,
  setAnnotations,
  sheetMode,
  kbLiftStyle,
}) {
  const [commentText, setCommentText] = useState(draft.text || '');
  async function submitComment() {
    onClose();
    const editing = !!draft.id;
    const text = editing ? commentText.replace(/\s+/g, ' ').trim() : commentText.trim();
    if (!text) return;
    const original = editing ? annotations.find((a) => a.id === draft.id) : null;
    if (editing && !original) return;
    const saved = await saveAnnotation({
      ...(original || {}),
      filePath,
      pageNumber: draft.pageNumber,
      type: 'comment',
      color: original?.color || '#ffc864',
      text,
      rect: original?.rect || { x: draft.x, y: draft.y, w: 0.03, h: 0.03 },
    });
    setAnnotations((prev) =>
      editing ? prev.map((item) => (item.id === saved.id ? saved : item)) : [...prev, saved],
    );
  }

  return (
    <>
      <div
        className={'pdf-annotator__comment-input' + (sheetMode ? ' pdf-annotator__comment-input--sheet' : '')}
        style={
          sheetMode
            ? kbLiftStyle
            : {
                position: 'fixed',
                left: draft.px,
                top: draft.py,
              }
        }
      >
        <textarea
          autoFocus
          rows={3}
          placeholder="Enter a comment…"
          value={commentText}
          onChange={(e) => setCommentText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && e.ctrlKey) submitComment();
            if (e.key === 'Escape') onClose();
          }}
        />
        <div className="pdf-annotator__comment-actions">
          <button onClick={submitComment}>Save</button>
          <button onClick={onClose}>Cancel</button>
        </div>
      </div>
    </>
  );
}
