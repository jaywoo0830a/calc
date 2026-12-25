import { useRef, useState, useEffect } from 'react';
import { api } from '../../lib/api.js';
import ConceptInput from '../ConceptInput.jsx';

export default function ConceptCapture({
  archiveId,
  tool,
  filePath,
  currentPage,
  numPages,
  conceptCapture,
  setConceptCapture,
  setToast,
  sheetMode,
  kbLiftStyle,
}) {
  const [conceptLabel, setConceptLabel] = useState('');

  useEffect(() => {
    if (tool !== 'concept') setConceptCapture(null);
  }, [tool, setConceptCapture]);
  useEffect(() => {
    setConceptLabel('');
  }, [conceptCapture]);
  // ── 🧭 키보드 단축키: N → 현재 페이지에 개념 캡처 바 (입력 중엔 무시) ──
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'n' && e.key !== 'N') return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      const t = e.target;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (!filePath || !numPages) return;
      setConceptCapture({
        pageNumber: currentPage,
        px: Math.min(Math.max(window.innerWidth / 2 - 120, 8), window.innerWidth - 240),
        py: 72,
      });
      setConceptLabel('');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [filePath, numPages, currentPage]);
  const saving = useRef(false);
  async function submitConcept() {
    if (!conceptLabel.trim() || saving.current) return;
    saving.current = true;
    try {
      await api.writeKnowledge('capture', {
        label: conceptLabel,
        archiveId,
        filePath,
        pageNumber: conceptCapture.pageNumber,
      });
      setConceptCapture(null);
      setToast('Concept added');
    } catch (error) {
      setToast(error.message);
    } finally {
      saving.current = false;
    }
  }
  return (
    <>
      {/* 🧭 Concept capture — 재사용 ConceptInput (페이지 탭/단축키 N) */}
      {conceptCapture && (
        <div
          className={
            'pdf-annotator__concept-capture' + (sheetMode ? ' pdf-annotator__concept-capture--sheet' : '')
          }
          style={
            sheetMode
              ? kbLiftStyle
              : { position: 'fixed', left: conceptCapture.px, top: conceptCapture.py, zIndex: 50 }
          }
        >
          <ConceptInput
            label={conceptLabel}
            onLabelChange={setConceptLabel}
            onSubmit={submitConcept}
            onCancel={() => {
              setConceptCapture(null);
              setConceptLabel('');
            }}
          />
        </div>
      )}
    </>
  );
}
