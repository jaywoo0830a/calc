import { useState, useEffect, useCallback } from 'react';
import { saveConcept, deleteConcept } from '../../lib/storage.js';
import { addNode, suggestId, conceptsToMap, conceptIdBase } from '../../lib/conceptMap.js';
import ConceptInput from '../ConceptInput.jsx';

export default function ConceptCapture({
  tool,
  filePath,
  currentPage,
  numPages,
  conceptCapture,
  setConceptCapture,
  concepts,
  setConcepts,
  setToast,
  sheetMode,
  kbLiftStyle,
}) {
  const [conceptLabel, setConceptLabel] = useState('');
  const [conceptParent, setConceptParent] = useState(''); // 캡처 시 부모 (항상 '' = 최상위 기본)

  useEffect(() => {
    if (tool !== 'concept') setConceptCapture(null);
  }, [tool, setConceptCapture]);
  useEffect(() => {
    setConceptLabel('');
    setConceptParent('');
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
      setConceptParent(''); // 항상 최상위(Top Level) 기본 — 체인 생성 방지
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [filePath, numPages, currentPage]);
  // ── 🧭 개념 노드 — 코어 연산 후 변경분만 서버에 반영 (순수 diff) ──
  const persistConceptDiff = useCallback(
    (oldMap, newMap) => {
      const ops = [];
      for (const id of Object.keys(oldMap)) {
        if (!newMap[id]) ops.push(deleteConcept(id));
      }
      for (const id of Object.keys(newMap)) {
        const n = newMap[id];
        const o = oldMap[id];
        if (
          !o ||
          n.label !== o.label ||
          n.summary !== o.summary ||
          n.status !== o.status ||
          n.parent !== o.parent ||
          n.order !== o.order ||
          n.pageNumber !== o.pageNumber
        ) {
          ops.push(
            saveConcept({
              id: n.id,
              filePath,
              label: n.label,
              summary: n.summary,
              status: n.status,
              parentId: n.parent || '',
              pageNumber: n.pageNumber,
              order: n.order,
            }),
          );
        }
      }
      return Promise.all(ops);
    },
    [filePath],
  );

  const commitConceptMap = useCallback(
    (oldMap, newMap) => {
      setConcepts(
        Object.values(newMap).map((n) => ({
          id: n.id,
          filePath,
          label: n.label,
          summary: n.summary,
          status: n.status,
          parentId: n.parent || '',
          pageNumber: n.pageNumber,
          order: n.order,
          createdAt: n.createdAt || new Date().toISOString(),
          updatedAt: n.updatedAt || new Date().toISOString(),
        })),
      );
      persistConceptDiff(oldMap, newMap).catch(() => setToast('Concept sync failed — will retry'));
    },
    [filePath, persistConceptDiff, setConcepts, setToast],
  );

  // 캡처 바 → 노드 생성 (status 기본 ○, 부모는 선택값)
  const submitConcept = useCallback(() => {
    const cap = conceptCapture;
    if (!cap) return;
    const label = conceptLabel.trim();
    setConceptCapture(null);
    setConceptLabel('');
    setConceptParent('');
    if (!label) return;
    const map = conceptsToMap(concepts);
    const id = suggestId(map, conceptIdBase(filePath));
    try {
      const newMap = addNode(map, { id, label, parent: conceptParent || null, pageNumber: cap.pageNumber });
      commitConceptMap(map, newMap);
      setToast('🧭 Concept added');
    } catch (e) {
      setToast(String(e.message || e));
    }
  }, [
    conceptCapture,
    conceptLabel,
    conceptParent,
    filePath,
    commitConceptMap,
    concepts,
    setConceptCapture,
    setToast,
  ]);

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
            parent={conceptParent}
            onParentChange={setConceptParent}
            concepts={concepts}
            onSubmit={submitConcept}
            onCancel={() => {
              setConceptCapture(null);
              setConceptLabel('');
              setConceptParent('');
            }}
          />
        </div>
      )}
    </>
  );
}
