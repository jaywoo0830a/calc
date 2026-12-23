import { useEffect, useRef } from 'react';

export default function PlacementAim({ aim, setAim, confirmAim }) {
  const aimDragRef = useRef(null); // 조준선 드래그 세션 { id, startX, startY, baseX, baseY }
  useEffect(() => {
    if (!aim) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setAim(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [aim]);

  return (
    <>
      {/* ✛ 터치 조준선 — 주석(코멘트·이미지·요약) 배치 위치 정밀 조정 */}
      {aim && (
        <div
          className="pdf-annotator__comment-aim"
          style={{ left: aim.px, top: aim.py }}
          onPointerDown={(e) => {
            if (e.target.closest('button')) return;
            e.preventDefault();
            aimDragRef.current = {
              id: e.pointerId,
              startX: e.clientX,
              startY: e.clientY,
              baseX: aim.px,
              baseY: aim.py,
            };
            e.currentTarget.setPointerCapture?.(e.pointerId);
          }}
          onPointerMove={(e) => {
            const d = aimDragRef.current;
            if (!d || d.id !== e.pointerId) return;
            const px = Math.max(12, Math.min(window.innerWidth - 12, d.baseX + (e.clientX - d.startX)));
            const py = Math.max(12, Math.min(window.innerHeight - 12, d.baseY + (e.clientY - d.startY)));
            setAim((a) => (a ? { ...a, px, py } : a));
          }}
          onPointerUp={() => {
            aimDragRef.current = null;
          }}
          onPointerCancel={() => {
            aimDragRef.current = null;
          }}
        >
          <span className="pdf-annotator__comment-aim-ring" />
          <span className="pdf-annotator__comment-aim-cross" />
          <div className="pdf-annotator__comment-aim-actions">
            <button onClick={confirmAim} title="Place here" aria-label="Place">
              ✓
            </button>
            <button onClick={() => setAim(null)} title="Cancel" aria-label="Cancel aim">
              ✕
            </button>
          </div>
          <div className="pdf-annotator__comment-aim-hint">Drag to fine-tune · ✓ to place</div>
        </div>
      )}
    </>
  );
}
