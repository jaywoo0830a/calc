import { useCallback, useState, useRef, useEffect } from 'react';
// 가독성 스케일: [font, line-height, letter-spacing, paragraph-gap] 승수
const READABILITY_SCALES = [
  [1, 1, 1, 1], // 0: 기본
  [1.1, 1.08, 1.5, 1.2], // 1
  [1.2, 1.16, 2.0, 1.4], // 2
  [1.35, 1.25, 2.5, 1.7], // 3
  [1.55, 1.38, 3.2, 2.0], // 4
  [1.8, 1.55, 4.0, 2.5], // 5: 최대
];

export default function useReadingView(readability) {
  const [fullscreen, setFullscreen] = useState(false);
  const viewerRef = useRef(null);
  const nativeFsRef = useRef(false); // 네이티브 풀스크린으로 진입했는지 (fullscreenchange 동기화용)
  const readabilityVars = {
    '--md-font-scale': READABILITY_SCALES[readability][0],
    '--md-lh-scale': READABILITY_SCALES[readability][1],
    '--md-ls-scale': READABILITY_SCALES[readability][2],
    '--md-para-scale': READABILITY_SCALES[readability][3],
    '--md-heading-scale': Math.min(READABILITY_SCALES[readability][0] * 0.85, 1.5),
  };
  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e) => {
      if (e.key === 'Escape') setFullscreen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fullscreen]);

  // 마크다운 풀스크린 — 네이티브 Fullscreen API 우선, 실패/iOS는 CSS 폴백(viewer--fullscreen)
  const toggleFullscreen = useCallback(() => {
    if (fullscreen) {
      nativeFsRef.current = false;
      if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
      setFullscreen(false);
      return;
    }
    setFullscreen(true); // CSS 폴백 즉시 적용
    const el = viewerRef.current;
    if (el && el.requestFullscreen) {
      el.requestFullscreen()
        .then(() => {
          nativeFsRef.current = true;
        })
        .catch(() => {
          nativeFsRef.current = false;
        });
    }
  }, [fullscreen]);

  // 브라우저 UI(ESC 등)로 풀스크린을 나가면 상태 동기화
  useEffect(() => {
    const onFs = () => {
      if (nativeFsRef.current && !document.fullscreenElement) {
        nativeFsRef.current = false;
        setFullscreen(false);
      }
    };
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  return { readabilityVars, fullscreen, toggleFullscreen, viewerRef };
}
