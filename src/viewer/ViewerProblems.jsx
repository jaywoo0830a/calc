import { useState, useEffect, useMemo, useCallback } from 'react';
import ViewerProblemsFab from '../components/ViewerProblemsFab.jsx';
import { api } from '../lib/api.js';
import { zipEntries } from '../lib/zipCache.js';

export default function ViewerProblems({
  selectedPath,
  pdfUrl,
  requireClear,
  setMdToast,
  openProblem,
  hasArchive,
}) {
  const [problems, setProblems] = useState([]);
  const [problemsOpen, setProblemsOpen] = useState(false);
  const [problemsFilter, setProblemsFilter] = useState('all'); // all | solved | wrong
  const [problemsScope, setProblemsScope] = useState('current'); // current(현재 문서) | all(전체)
  // 문제 목록 로드
  const refreshProblems = useCallback(() => {
    api
      .listProblems()
      .then(setProblems)
      .catch(() => {});
  }, []);
  useEffect(() => {
    refreshProblems();
  }, [refreshProblems]);
  // ── RangeSelect(✂️ Selecting) → 문제 등록 (마크다운 문서) ──
  // PDF가 열려 있으면 PdfAnnotator가 처리하므로 여기선 건너뛴다.
  useEffect(() => {
    if (pdfUrl) return;
    const onMark = (e) => {
      const { text, status, ref } = e.detail || {};
      if (!text || !status || !selectedPath) return;
      api
        .saveProblem({
          docId: selectedPath,
          docPath: selectedPath,
          // ref는 RangeSelect가 선택 확정 시점에 계산해 전달한다.
          // (버튼 클릭으로 선택이 지워진 뒤에는 계산 불가 — 여기서 다시 안 구함)
          ref: ref || '',
          text: String(text).slice(0, 500),
          status,
        })
        .then(() => {
          refreshProblems();
          setMdToast(status === 'solved' ? '✓ Marked as solved' : '✗ Marked as wrong');
        })
        .catch(() => {
          setMdToast('Failed to save — check server');
        });
    };
    window.addEventListener('problems:mark', onMark);
    return () => window.removeEventListener('problems:mark', onMark);
  }, [pdfUrl, selectedPath, refreshProblems, setMdToast]);

  // 상태 지정(맞음/틀림) — 같은 상태 재클릭도 "한 번 더 풀었다"로 attempts 기록
  const setProblemStatus = useCallback(
    (p, status) => {
      api
        .updateProblem(p.id, { status, attempts: p.attempts + 1 })
        .then(refreshProblems)
        .catch(() => {});
    },
    [refreshProblems],
  );

  const removeProblem = useCallback(
    (p) => {
      requireClear('Delete this problem', () => {
        api
          .deleteProblem(p.id)
          .then(refreshProblems)
          .catch(() => {});
      });
    },
    [requireClear, refreshProblems],
  );

  function isDocCached(path) {
    return zipEntries().some(([, entry]) => entry.zip.files[path] && !entry.zip.files[path].dir);
  }
  function jumpToProblem(problem) {
    setProblemsOpen(false);
    openProblem(problem);
  }
  // 현재 문서 기준 필터: 'current'면 열린 문서만, 'all'이면 전체 (문서별 그룹)
  const effectiveScope = problemsScope === 'current' && selectedPath ? 'current' : 'all';
  const docProblems = useMemo(() => {
    let list = problems;
    if (effectiveScope === 'current') {
      list = list.filter((p) => p.doc_path === selectedPath);
    }
    if (problemsFilter !== 'all') {
      list = list.filter((p) => p.status === problemsFilter);
    }
    return list;
  }, [problems, problemsFilter, effectiveScope, selectedPath]);

  const groupedProblems = useMemo(() => {
    const groups = new Map();
    for (const p of docProblems) {
      if (!groups.has(p.doc_path)) groups.set(p.doc_path, []);
      groups.get(p.doc_path).push(p);
    }
    return [...groups.entries()];
  }, [docProblems]);

  return (
    <>
      {/* 좌하단 플로팅 문제 버튼 — 항상 표시 (PDF 풀스크린 포함, 포털로 렌더링).
          PDF에서는 PdfAnnotator의 Problems 사이드바를 토글한다. */}
      <ViewerProblemsFab
        active={problemsOpen && !pdfUrl}
        pdfMode={!!pdfUrl}
        onToggle={() => {
          if (pdfUrl) {
            window.dispatchEvent(new CustomEvent('pdf:toggle-problems'));
            return;
          }
          setProblemsOpen(!problemsOpen);
          if (!problemsOpen) refreshProblems();
        }}
      />
      {/* 푼/틀린 문제 관리 (마크다운 전용 — PDF는 자체 패널 사용) */}
      {!pdfUrl && problemsOpen && (
        <div className="viewer__problems-panel">
          <div className="viewer__problems-header">
            <span className="viewer__problems-title">📋 Problems ({docProblems.length})</span>
            <button className="viewer__problems-close" onClick={() => setProblemsOpen(false)}>
              ×
            </button>
          </div>
          <div className="viewer__problems-toolbar">
            <div className="viewer__problems-scope">
              <button
                className={
                  'viewer__problems-filter' +
                  (effectiveScope === 'current' ? ' viewer__problems-filter--active' : '')
                }
                onClick={() => setProblemsScope('current')}
                disabled={!selectedPath}
                title="Show problems in the currently open document"
              >
                This doc
              </button>
              <button
                className={
                  'viewer__problems-filter' +
                  (effectiveScope === 'all' ? ' viewer__problems-filter--active' : '')
                }
                onClick={() => setProblemsScope('all')}
                title="Show problems from all documents"
              >
                All docs
              </button>
            </div>
            <div className="viewer__problems-filters">
              {Object.entries({ all: 'All', solved: '✓ Solved', wrong: '✗ Wrong' }).map(([value, label]) => (
                <button
                  key={value}
                  className={
                    'viewer__problems-filter' +
                    (problemsFilter === value ? ' viewer__problems-filter--active' : '')
                  }
                  onClick={() => setProblemsFilter(value)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div className="viewer__problems-list">
            {docProblems.length === 0 ? (
              <div className="viewer__problems-empty">
                {effectiveScope === 'current' && selectedPath ? (
                  <>
                    No problems in <strong>{selectedPath}</strong> yet.
                    <br />
                    Select problem text and press ✓ / ✗.
                  </>
                ) : (
                  <>
                    No problems registered yet.
                    <br />
                    Select problem text in a document and press ✓ / ✗.
                  </>
                )}
              </div>
            ) : (
              groupedProblems.map(([docPath, items]) => (
                <div key={docPath} className="viewer__problems-group">
                  <div className="viewer__problems-group-title">{docPath}</div>
                  {items.map((p) => {
                    const missing = effectiveScope === 'all' && hasArchive && !isDocCached(p.doc_path);
                    return (
                      <div key={p.id} className={'viewer__problem-item viewer__problem-item--' + p.status}>
                        <button
                          className="viewer__problem-open"
                          onClick={() => jumpToProblem(p)}
                          title="Open in document"
                        >
                          <span className="viewer__problem-status">{p.status === 'solved' ? '✓' : '✗'}</span>
                          <span className="viewer__problem-body">
                            <span className="viewer__problem-src">
                              {p.doc_path}
                              {p.ref ? ` · p.${p.ref}` : ''}
                            </span>
                            <span className="viewer__problem-text">{p.text}</span>
                            <span className="viewer__problem-meta">
                              {p.attempts} attempt{p.attempts === 1 ? '' : 's'} · {p.wrong_count} wrong
                              {missing && (
                                <span className="viewer__problem-missing"> · not in current archive</span>
                              )}
                            </span>
                          </span>
                        </button>
                        <div className="viewer__problem-actions">
                          <button
                            className="viewer__problem-solve"
                            onClick={() => setProblemStatus(p, 'solved')}
                            title="Mark as solved (again)"
                          >
                            ✓
                          </button>
                          <button
                            className="viewer__problem-wrong"
                            onClick={() => setProblemStatus(p, 'wrong')}
                            title="Mark as wrong (again)"
                          >
                            ✗
                          </button>
                          <button
                            className="viewer__problem-delete"
                            onClick={() => removeProblem(p)}
                            title="Delete"
                          >
                            🗑️
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </>
  );
}
