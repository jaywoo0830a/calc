import { useState, useEffect, useCallback, useRef } from 'react';
import { saveAnnotation } from '../../lib/storage.js';
import { fitImageRect } from '../../lib/imageRect.js';
import { MAX_IMAGE_MB, getPageCanvasRect, compressImageFile } from '../../lib/pdfAnnotator.js';
import ScanAreaModal from '../ScanAreaModal.jsx';

export default function ImagePlacement({
  tool,
  setTool,
  filePath,
  annotations,
  setAnnotations,
  setToast,
  pageRefs,
  imageChoice,
  setImageChoice,
  pendingImageRef,
}) {
  const imageInputRef = useRef(null); // 🖼️ 이미지 업로드용 숨김 input
  const cameraInputRef = useRef(null); // 📷 카메라 촬영용 숨김 input (모바일 capture)
  const scanPendingRef = useRef(null); // 📐 스캔 세션 중 배치 위치 보관 — setTool(null) effect가 pendingImageRef를 비워도 유지
  const [scanImage, setScanImage] = useState(null); // 📐 scanic 스캔 영역 지정 세션 { dataUrl, aspect, suggestedRange }

  useEffect(() => {
    if (tool !== 'image') {
      setImageChoice(null);
      pendingImageRef.current = null;
    }
  }, [tool, pendingImageRef, setImageChoice]);
  // ── 🖼️ 이미지 주석 — 파일 압축 후 해당 위치에 배치 ──────────
  const placeImage = useCallback(
    async (dataUrl, aspect, scanner, opts = {}) => {
      const pending = pendingImageRef.current || scanPendingRef.current;
      pendingImageRef.current = null;
      scanPendingRef.current = null;
      if (!pending) return;
      // 세로 사진이 페이지를 벗어나 잘리지 않도록 처음부터 페이지 안으로 맞춘다
      const pageEl =
        pageRefs.current[pending.pageNumber] || document.querySelector(`[data-page="${pending.pageNumber}"]`);
      const canvasRect = getPageCanvasRect(pageEl);
      const pageAspect = canvasRect ? canvasRect.height / canvasRect.width : 1.4;
      // 📒 요약 범위 — 역전(start > end)이면 교환해서 항상 start ≤ end 유지
      let rangeStart = 0;
      let rangeEnd = 0;
      if (opts.kind === 'summary') {
        rangeStart = Number(opts.rangeStart) || 0;
        rangeEnd = Number(opts.rangeEnd) || 0;
        if (rangeStart > rangeEnd) [rangeStart, rangeEnd] = [rangeEnd, rangeStart];
      }
      const annotation = {
        filePath,
        pageNumber: pending.pageNumber,
        type: opts.kind === 'summary' ? 'summary' : 'image',
        dataUrl,
        aspect,
        scanner: scanner || '', // 어떤 디텍터가 스캔했는지 (ml | classic | manual)
        rangeStart,
        rangeEnd,
        rect: fitImageRect({ x: pending.x, y: pending.y, w: 0.4 }, aspect, pageAspect),
      };
      const saved = await saveAnnotation(annotation);
      setAnnotations((prev) => [...prev, saved]);
      const label = scanner === 'ml' ? 'ML' : scanner === 'classic' ? 'Classic' : 'Manual';
      if (annotation.type === 'summary') {
        setToast(
          `📒 Summary added — p.${annotation.rangeStart || '?'}–${annotation.rangeEnd || '?'} (Scanned by ${label})`,
        );
      } else {
        setToast(`🖼️ Image added — Scanned by ${label}`);
      }
    },
    [filePath, pageRefs, pendingImageRef, setAnnotations, setToast],
  );

  const handleImageSelected = useCallback(
    async (e) => {
      const file = e.target.files && e.target.files[0];
      e.target.value = '';
      const pending = pendingImageRef.current;
      setImageChoice(null);
      setTool(null); // 1회 배치 후 Read 모드로 복귀
      if (!file || !pending || !file.type.startsWith('image/')) {
        pendingImageRef.current = null;
        setToast('Please choose an image file');
        return;
      }
      if (file.size > MAX_IMAGE_MB * 1024 * 1024) {
        pendingImageRef.current = null;
        setToast(`Image too large — ${MAX_IMAGE_MB}MB max`);
        return;
      }
      try {
        const { dataUrl, aspect } = await compressImageFile(file);
        // 📐 scanic — 스캔 영역 지정 모달 (모서리 드래그 → Apply → 원근 보정)
        // setTool(null)의 effect가 pendingImageRef를 비우므로 세션용 ref에 보관
        scanPendingRef.current = pending;
        // 📒 요약 범위 자동 제안 — 이전 요약의 끝 페이지 다음부터 현재 페이지까지.
        // 같은 페이지에 여러 요약을 쌓으면 역전(start > end)되지 않게 클램프한다.
        const lastEnd = annotations
          .filter((a) => a.type === 'summary')
          .reduce((m, s) => Math.max(m, Number(s.rangeEnd) || s.pageNumber || 0), 0);
        const rangeEnd = pending.pageNumber;
        setScanImage({
          dataUrl,
          aspect,
          suggestedRange: { start: lastEnd ? Math.min(lastEnd + 1, rangeEnd) : 1, end: rangeEnd },
        });
      } catch {
        pendingImageRef.current = null;
        scanPendingRef.current = null;
        setToast('Could not read that image');
      }
    },
    [pendingImageRef, annotations, setImageChoice, setTool, setToast],
  );

  // 📐 scanic 영역 지정 결과 — Apply → 원근 보정된 이미지 배치
  const handleScanApply = useCallback(
    async (result) => {
      setScanImage(null);
      await placeImage(result.dataUrl, result.aspect, result.method, {
        kind: result.kind,
        rangeStart: result.rangeStart,
        rangeEnd: result.rangeEnd,
      });
    },
    [placeImage],
  );

  const handleScanCancel = useCallback(() => {
    pendingImageRef.current = null;
    scanPendingRef.current = null;
    setScanImage(null);
  }, [pendingImageRef]);

  return (
    <>
      {/* 🖼️ 이미지 주석 업로드 (숨김) — 갤러리 */}
      <input ref={imageInputRef} type="file" accept="image/*" hidden onChange={handleImageSelected} />
      {/* 📷 카메라 직접 촬영 (모바일/태블릿: capture=environment) */}
      <input
        ref={cameraInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={handleImageSelected}
      />
      {/* 📷/🖼️ 이미지 소스 선택 팝업 — 이미지 툴로 페이지 탭 시 표시 */}
      {imageChoice && tool === 'image' && (
        <div
          className="pdf-annotator__sel-trigger"
          style={{
            position: 'fixed',
            left: imageChoice.px,
            top: imageChoice.py,
            zIndex: 200,
          }}
          onClick={(e) => e.stopPropagation()}
          onMouseDown={(e) => e.preventDefault()}
        >
          <div className="pdf-annotator__sel-trigger-inner">
            <button className="pdf-annotator__sel-confirm" onClick={() => cameraInputRef.current?.click()}>
              📷 Camera
            </button>
            <button className="pdf-annotator__sel-confirm" onClick={() => imageInputRef.current?.click()}>
              🖼️ Gallery
            </button>
            <button
              className="pdf-annotator__sel-cancel"
              onClick={() => {
                setImageChoice(null);
                pendingImageRef.current = null;
              }}
            >
              ✕
            </button>
          </div>
        </div>
      )}

      {/* 📐 scanic 스캔 영역 지정 모달 — 사진 → 모서리 지정 → 원근 보정 */}
      {scanImage && (
        <ScanAreaModal
          dataUrl={scanImage.dataUrl}
          aspect={scanImage.aspect}
          suggestedRange={scanImage.suggestedRange}
          onApply={handleScanApply}
          onCancel={handleScanCancel}
        />
      )}
    </>
  );
}
