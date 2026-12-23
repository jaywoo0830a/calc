import { useState, useRef, useLayoutEffect } from 'react';
import { fitImageRect } from '../../lib/imageRect.js';
import { rotateImageDataUrl } from '../../lib/docScan.js';
import { getPageCanvasRect } from '../../lib/pdfAnnotator.js';
import ImageLightbox from '../ImageLightbox.jsx';

/**
 * 🖼️ 이미지 주석 오버레이 — 드래그 이동 + 우하단 핸들 리사이즈, 지우개 모드에서 삭제
 * 드래그 중에는 React 상태를 거치지 않고 DOM을 직접 조작해 지연을 없앤다.
 * (서버 동기화는 포인터를 놓는 순간 1회만 수행)
 */
export default function ImageOverlay({ annotation, pageEl, onSave, onDelete, eraseMode }) {
  const [open, setOpen] = useState(false); // 기본 접힘 — 탭하면 펼침
  const [lightbox, setLightbox] = useState(false); // 🖼️ 전체화면 뷰어 (Amazon-style)
  const [pos, setPos] = useState(null);
  const elRef = useRef(null);
  const dragRef = useRef(null); // { mode, px, py, dx, dy, rect, canvasRect, box }
  const movedRef = useRef(false); // 탭(열기) vs 드래그(이동) 구분
  const prevPosRef = useRef(null); // 무한 리렌더 방지용 값 비교

  // 캔버스 기준 정규화 좌표 → 픽셀 (AnnotationOverlay와 동일한 재계산 전략)
  useLayoutEffect(() => {
    if (dragRef.current) return; // 드래그 중에는 imperative 스타일 유지
    const el = document.querySelector(`[data-page="${annotation.pageNumber}"]`) || pageEl;
    const canvasRect = getPageCanvasRect(el);
    if (!canvasRect) {
      setPos(null);
      return;
    }
    const wrapperRect = el.getBoundingClientRect();
    const w = annotation.rect.w * canvasRect.width;
    const h = annotation.aspect
      ? w / annotation.aspect
      : (annotation.rect.h || annotation.rect.w) * canvasRect.height;
    const next = {
      left: canvasRect.left - wrapperRect.left + annotation.rect.x * canvasRect.width,
      top: canvasRect.top - wrapperRect.top + annotation.rect.y * canvasRect.height,
      width: w,
      height: h,
    };
    const prev = prevPosRef.current;
    if (
      prev &&
      prev.left === next.left &&
      prev.top === next.top &&
      prev.width === next.width &&
      prev.height === next.height
    ) {
      return;
    }
    prevPosRef.current = next;
    setPos(next);
  });

  if (!pos || !annotation.dataUrl) return null;

  const startDrag = (e, mode) => {
    if (eraseMode) return;
    // ✕ 닫기 등 내부 <button> 클릭은 드래그로 처리하지 않는다 —
    // 포인터 캡처가 걸리면 click이 버튼 대신 부모로 리타겟되어 버튼이 먹통이 된다.
    if (e.target && e.target.closest && e.target.closest('button')) return;
    e.stopPropagation();
    e.preventDefault();
    const el = document.querySelector(`[data-page="${annotation.pageNumber}"]`) || pageEl;
    const canvasRect = getPageCanvasRect(el);
    if (!canvasRect) return;
    // 기준점은 뷰포트 좌표(bounding box)가 아니라 래퍼 기준 pos — 좌표계 혼합으로 인한
    // 드래그 시작 순간의 순간이동을 방지한다.
    dragRef.current = {
      mode,
      px: e.clientX,
      py: e.clientY,
      dx: 0,
      dy: 0,
      rect: { ...annotation.rect },
      canvasRect,
      left: pos.left,
      top: pos.top,
      width: pos.width,
      height: pos.height,
    };
    movedRef.current = false;
    const node = elRef.current;
    if (node) node.style.willChange = 'transform'; // 합성 레이어 승격 — 드래그 중 리플로우 방지
    try {
      e.currentTarget.setPointerCapture?.(e.pointerId);
    } catch {
      /* 합성 이벤트 등에서 무시 */
    }
  };

  const onMove = (e) => {
    const d = dragRef.current;
    const node = elRef.current;
    if (!d || !node) return;
    d.dx = e.clientX - d.px;
    d.dy = e.clientY - d.py;
    if (Math.abs(d.dx) > 1 || Math.abs(d.dy) > 1) movedRef.current = true;
    if (d.mode === 'move') {
      // transform 기반 이동 — left/top 변경과 달리 레이아웃 없이 합성만 일어난다
      node.style.transform = `translate3d(${d.dx}px, ${d.dy}px, 0)`;
    } else {
      const w = Math.min(Math.max(d.width + d.dx, d.canvasRect.width * 0.12), d.canvasRect.width);
      node.style.width = w + 'px';
      node.style.height = w / (annotation.aspect || 1) + 'px';
    }
  };

  const onUp = () => {
    const d = dragRef.current;
    if (!d) return;
    dragRef.current = null;
    const node = elRef.current;
    if (node) node.style.willChange = '';
    if (!movedRef.current) return; // 움직이지 않으면 저장 생략 (탭 = 열기)
    if (d.mode === 'move' && node) {
      // 같은 프레임에서 transform 해제 + 최종 위치를 left/top에 반영 — 시각 점프 없음
      node.style.transform = '';
      node.style.left = d.left + d.dx + 'px';
      node.style.top = d.top + d.dy + 'px';
    }
    // 페이지 밖으로 나가지 않도록 fit — contain:paint가 페이지 경계 밖을 잘라내므로
    // x/y/w 모두 페이지 안으로 클램프하고 h는 aspect로 재계산한다
    const pageAspect = d.canvasRect.height / d.canvasRect.width;
    const raw =
      d.mode === 'move'
        ? { ...d.rect, x: d.rect.x + d.dx / d.canvasRect.width, y: d.rect.y + d.dy / d.canvasRect.height }
        : { ...d.rect, w: Math.min(Math.max(d.rect.w + d.dx / d.canvasRect.width, 0.12), 1) };
    onSave(annotation.id, { rect: fitImageRect(raw, annotation.aspect, pageAspect) });
  };

  // 🔄 이미지 90° 회전 — dataUrl 회전 + aspect 역수 + 페이지 안으로 재맞춤 후 저장(동기화)
  // 풀스크린 라이트박스에서만 호출 — deg 270 = ↺ CCW, deg 90 = ↻ CW
  const rotateImageBy = async (deg) => {
    try {
      const rotated = await rotateImageDataUrl(annotation.dataUrl, deg);
      const newAspect = 1 / (annotation.aspect || 1);
      const el = document.querySelector(`[data-page="${annotation.pageNumber}"]`) || pageEl;
      const canvasRect = getPageCanvasRect(el);
      const patch = { dataUrl: rotated, aspect: newAspect };
      if (canvasRect) {
        const pageAspect = canvasRect.height / canvasRect.width;
        patch.rect = fitImageRect(annotation.rect, newAspect, pageAspect);
      }
      onSave(annotation.id, patch);
    } catch {
      /* 회전 실패 시 무시 */
    }
  };

  // ── 접힘 상태: 작은 🖼️ 배지 — 탭하면 펼침, 드래그로 이동 ──
  if (!open) {
    return (
      <div
        ref={elRef}
        data-annotation-id={annotation.id}
        className={'pdf-annotator__image-stub' + (eraseMode ? ' pdf-annotator__image-stub--erasable' : '')}
        style={{ left: pos.left, top: pos.top }}
        onPointerDown={(e) => startDrag(e, 'move')}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onClick={() => {
          if (eraseMode) {
            onDelete(annotation.id);
            return;
          }
          if (movedRef.current) return; // 드래그 후 클릭으로 열리지 않게
          // 펼치기 전에 페이지 안으로 맞춤 — 예전에 저장된 범위 밖 주석도 잘리지 않는다
          const el = document.querySelector(`[data-page="${annotation.pageNumber}"]`) || pageEl;
          const canvasRect = getPageCanvasRect(el);
          if (canvasRect) {
            const pageAspect = canvasRect.height / canvasRect.width;
            const fitted = fitImageRect(annotation.rect, annotation.aspect, pageAspect);
            const r = annotation.rect;
            if (
              Math.abs(fitted.x - r.x) > 1e-4 ||
              Math.abs(fitted.y - r.y) > 1e-4 ||
              Math.abs(fitted.w - r.w) > 1e-4 ||
              Math.abs(fitted.h - r.h) > 1e-4
            ) {
              onSave(annotation.id, { rect: fitted });
            }
          }
          setOpen(true);
        }}
        title={eraseMode ? 'Delete image' : 'Tap to view image'}
      >
        {annotation.type === 'summary' ? '📒' : '🖼️'}
        {eraseMode && <span className="pdf-annotator__image-note-erase">🗑️</span>}
      </div>
    );
  }

  return (
    <div
      ref={elRef}
      data-annotation-id={annotation.id}
      className={'pdf-annotator__image-note' + (eraseMode ? ' pdf-annotator__image-note--erasable' : '')}
      style={{ left: pos.left, top: pos.top, width: pos.width, height: pos.height }}
      onPointerDown={(e) => startDrag(e, 'move')}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onClick={(e) => {
        if (eraseMode) {
          onDelete(annotation.id);
          return;
        }
        if (movedRef.current) return; // 드래그 후 클릭 무시
        if (e.target.closest('.pdf-annotator__image-note-handle')) return; // 리사이즈 핸들 제외
        setLightbox(true); // 이미지 클릭 → 전체화면 뷰어
      }}
    >
      <img src={annotation.dataUrl} alt="" draggable={false} />
      {!eraseMode && annotation.scanner && (
        <span className="pdf-annotator__image-note-scanner" title="Document scanner detector">
          {annotation.scanner === 'ml'
            ? 'Scanned by ML'
            : annotation.scanner === 'classic'
              ? 'Scanned by Classic'
              : 'Manual'}
        </span>
      )}
      {!eraseMode && annotation.type === 'summary' && (annotation.rangeStart || annotation.rangeEnd) > 0 && (
        <span className="pdf-annotator__image-note-summary" title="Summary covers these pages">
          📒 p.{annotation.rangeStart || '?'}–{annotation.rangeEnd || '?'}
        </span>
      )}
      {!eraseMode && (
        <span
          className="pdf-annotator__image-note-handle"
          title="Drag to resize"
          onPointerDown={(e) => startDrag(e, 'resize')}
        />
      )}
      {!eraseMode && (
        <button
          className="pdf-annotator__image-note-expand"
          onClick={(e) => {
            e.stopPropagation();
            setLightbox(true);
          }}
          title="View fullscreen"
          aria-label="View fullscreen"
        >
          ⛶
        </button>
      )}
      {!eraseMode && (
        <button
          className="pdf-annotator__image-note-close"
          onClick={(e) => {
            e.stopPropagation();
            setOpen(false);
          }}
          title="Collapse image"
          aria-label="Collapse image"
        >
          ✕
        </button>
      )}
      {eraseMode && <span className="pdf-annotator__image-note-erase">🗑️</span>}
      {lightbox && (
        <ImageLightbox dataUrl={annotation.dataUrl} onClose={() => setLightbox(false)} onRotate={rotateImageBy} />
      )}
    </div>
  );
}
