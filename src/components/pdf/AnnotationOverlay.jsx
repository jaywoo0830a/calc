import { useState, useRef, useLayoutEffect } from 'react';
import { getPageCanvasRect, annoRect } from '../../lib/pdfAnnotator.js';
import { UNDERLINE_COLORS } from './palette.js';

/**
 * Renders a single annotation overlay.
 * (memo 미사용 — 줌/캔버스 재렌더/레이아웃 변경마다 useLayoutEffect가
 *  위치를 다시 계산해야 하므로 부모 리렌더마다 갱신한다. 값 비교로 불필요한
 *  setState는 막아 루프 없이 안정적으로 동작한다)
 */
export default function AnnotationOverlay({
  annotation,
  pageEl,
  onDelete,
  onSave,
  eraseMode,
  viewOpen,
  onViewComment,
  onEditComment,
  onToggleStatus,
}) {
  // Always find page element fresh from DOM — prop may be stale after page navigation
  const getPageEl = () => document.querySelector(`[data-page="${annotation.pageNumber}"]`) || pageEl;
  const [rect, setRect] = useState(null);
  const [markerPos, setMarkerPos] = useState(null); // 엣지 보정된 코멘트 마커 위치 { left, top, edgeLeft, edgeRight, edgeTop }
  const prevRectRef = useRef(null);

  // Recalculate rect after every render — onRenderSuccess on <Page> ensures
  // we re-render once the PDF canvas is actually in the DOM.
  // Compare by value (not reference) to avoid infinite re-render loops.
  // 페이지 엣지에 가까운 코멘트는 아이콘이 잘리지 않게 좌표를 보정하고,
  // 툴팁이 페이지 밖으로 나가지 않도록 edge 플래그를 계산한다.
  useLayoutEffect(() => {
    const el = getPageEl();
    const next = annoRect(annotation, el);
    const pr = el ? el.getBoundingClientRect() : null;
    const pageW = pr ? pr.width : 0;
    const pageH = pr ? pr.height : 0;
    const pos = next
      ? {
          left: pageW ? Math.max(14, Math.min(next.left, pageW - 14)) : next.left,
          top: pageH ? Math.max(14, Math.min(next.top, pageH - 14)) : next.top,
          edgeLeft: next.left < 100,
          edgeRight: pageW - next.left < 100,
          edgeTop: next.top < 48,
        }
      : null;
    const prev = prevRectRef.current;
    if (
      next &&
      prev &&
      prev.rect &&
      prev.pos &&
      next.left === prev.rect.left &&
      next.top === prev.rect.top &&
      next.width === prev.rect.width &&
      next.height === prev.rect.height &&
      pos.left === prev.pos.left &&
      pos.top === prev.pos.top &&
      pos.edgeLeft === prev.pos.edgeLeft &&
      pos.edgeRight === prev.pos.edgeRight &&
      pos.edgeTop === prev.pos.edgeTop
    ) {
      return;
    }
    prevRectRef.current = next ? { rect: next, pos } : null;
    setRect(next);
    setMarkerPos(pos);
  });

  const handleDelete = eraseMode
    ? (e) => {
        e.stopPropagation();
        onDelete(annotation.id);
      }
    : undefined;
  // READ 모드: 첫 터치 = 툴팁 열기, 열린 상태에서 다시 터치 = 수정 입력창
  const handleCommentClick = eraseMode
    ? handleDelete
    : (e) => {
        e.stopPropagation();
        if (movedRef.current) return; // 드래그 직후 클릭 무시 (이미지 주석과 동일)
        if (viewOpen) onEditComment(annotation, e);
        else onViewComment(annotation.id);
      };
  // 툴팁 본문을 터치해도 바로 수정 (지우개 모드 제외, 드래그 직후 클릭 무시)
  const handleTooltipClick = eraseMode
    ? undefined
    : (e) => {
        e.stopPropagation();
        if (movedRef.current) return;
        onEditComment(annotation, e);
      };
  // 문제 코멘트(✗/✓ 상태)와 일반 텍스트 코멘트는 툴팁 액션이 다르다
  const isProblemComment = annotation.status === 'wrong' || annotation.status === 'solved';

  // ── 💬 코멘트 마커 드래그 — 이미지 주석처럼 끌어서 위치 갱신 (드래그 후 저장) ──
  const markerElRef = useRef(null);
  const dragRef = useRef(null); // { px, py, left, top }
  const movedRef = useRef(false); // 탭(툴팁) vs 드래그 구분 — 다음 pointerdown까지 유지

  const startCommentDrag = (e) => {
    if (eraseMode) return;
    if (e.target && e.target.closest && e.target.closest('button')) return; // 툴팁 버튼/삭제 버튼은 클릭으로
    const el = markerElRef.current;
    if (!el) return;
    e.stopPropagation();
    dragRef.current = {
      px: e.clientX,
      py: e.clientY,
      left: parseFloat(el.style.left) || (markerPos?.left ?? 0),
      top: parseFloat(el.style.top) || (markerPos?.top ?? 0),
    };
    movedRef.current = false;
    el.style.willChange = 'left, top';
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      /* 합성 이벤트 무시 */
    }
  };

  const moveCommentDrag = (e) => {
    const d = dragRef.current;
    const el = markerElRef.current;
    if (!d || !el) return;
    const dx = e.clientX - d.px;
    const dy = e.clientY - d.py;
    if (Math.abs(dx) > 4 || Math.abs(dy) > 4) movedRef.current = true;
    el.style.left = `${d.left + dx}px`;
    el.style.top = `${d.top + dy}px`;
  };

  const endCommentDrag = () => {
    const el = markerElRef.current;
    if (!dragRef.current) {
      if (el) el.style.willChange = '';
      return;
    }
    dragRef.current = null;
    if (!el) return;
    el.style.willChange = '';
    if (!movedRef.current) return; // 탭 — 클릭 핸들러가 툴팁/수정 처리
    // 위치 저장 — wrapper 기준 px → 캔버스 기준 정규화 좌표 (렌더 경로와 동일한 역변환)
    const page = getPageEl();
    const canvasRect = getPageCanvasRect(page);
    const wrapperRect = page ? page.getBoundingClientRect() : null;
    if (!canvasRect || !wrapperRect) return;
    const x = (parseFloat(el.style.left) + wrapperRect.left - canvasRect.left) / canvasRect.width;
    const y = (parseFloat(el.style.top) + wrapperRect.top - canvasRect.top) / canvasRect.height;
    onSave(annotation.id, {
      rect: {
        x: Math.max(0.02, Math.min(0.98, x)),
        y: Math.max(0.02, Math.min(0.98, y)),
        w: annotation.rect.w || 0.03,
        h: annotation.rect.h || 0.03,
      },
    });
  };

  if (annotation.type === 'comment') {
    return (
      <div
        ref={markerElRef}
        data-annotation-id={annotation.id}
        className={
          'pdf-annotator__comment-marker' +
          (eraseMode ? ' pdf-annotator__comment-marker--erasable' : ' pdf-annotator__comment-marker--viewable') +
          (viewOpen ? ' pdf-annotator__comment-marker--open' : '') +
          (annotation.status === 'wrong' ? ' pdf-annotator__comment-marker--wrong' : '') +
          (annotation.status === 'solved' ? ' pdf-annotator__comment-marker--solved' : '') +
          (markerPos?.edgeLeft ? ' pdf-annotator__comment-marker--edge-left' : '') +
          (markerPos?.edgeRight ? ' pdf-annotator__comment-marker--edge-right' : '') +
          (markerPos?.edgeTop ? ' pdf-annotator__comment-marker--edge-top' : '')
        }
        style={{
          left: markerPos ? markerPos.left : rect ? rect.left : `${annotation.rect.x * 100}%`,
          top: markerPos ? markerPos.top : rect ? rect.top : `${annotation.rect.y * 100}%`,
        }}
        title={annotation.text}
        onPointerDown={startCommentDrag}
        onPointerMove={moveCommentDrag}
        onPointerUp={endCommentDrag}
        onPointerCancel={endCommentDrag}
        onClick={handleCommentClick}
      >
        <span className="pdf-annotator__comment-icon" aria-hidden>
          {annotation.status === 'wrong' ? '✗' : annotation.status === 'solved' ? '✓' : '💬'}
        </span>
        <span className="pdf-annotator__comment-tooltip" onClick={handleTooltipClick}>
          <span className="pdf-annotator__comment-tooltip-text">{annotation.text}</span>
          {!eraseMode && isProblemComment && (
            <>
              <button
                className="pdf-annotator__comment-status-btn pdf-annotator__comment-status-btn--solved"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleStatus(annotation, 'solved');
                }}
                aria-label="One more attempt — mark as solved"
                title="✓ One more attempt — solved"
              >
                ✓
              </button>
              <button
                className="pdf-annotator__comment-status-btn pdf-annotator__comment-status-btn--wrong"
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleStatus(annotation, 'wrong');
                }}
                aria-label="One more attempt — mark as wrong"
                title="✗ One more attempt — wrong"
              >
                ✗
              </button>
            </>
          )}
        </span>
        <button
          className="pdf-annotator__delete-btn"
          onClick={(e) => {
            e.stopPropagation();
            onDelete(annotation.id);
          }}
        >
          ×
        </button>
      </div>
    );
  }

  if (!rect) return null;

  const isDashed = annotation.type === 'underline' && annotation.style === 'dashed';

  return (
    <div
      data-annotation-id={annotation.id}
      className={
        'pdf-annotator__mark pdf-annotator__mark--' +
        annotation.type +
        (isDashed ? ' pdf-annotator__mark--dashed' : '') +
        (eraseMode ? ' pdf-annotator__mark--erasable' : '')
      }
      style={{
        left: rect.left,
        top: rect.top,
        width: rect.width,
        height: rect.height,
        backgroundColor: annotation.type === 'highlight' ? annotation.color : 'transparent',
        borderBottom:
          !isDashed && annotation.type === 'underline'
            ? `2px solid ${annotation.color || UNDERLINE_COLORS[0].color}`
            : isDashed
              ? `2px dashed ${annotation.color}`
              : 'none',
      }}
      title={annotation.text + (eraseMode ? ' — click to delete' : '')}
      onClick={handleDelete}
    >
      <button
        className="pdf-annotator__delete-btn"
        onClick={(e) => {
          e.stopPropagation();
          onDelete(annotation.id);
        }}
      >
        ×
      </button>
    </div>
  );
}
