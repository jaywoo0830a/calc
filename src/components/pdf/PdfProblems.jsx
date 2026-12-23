import { useMemo } from 'react';

export default function PdfProblems({
  panels,
  annotations,
  jumpToAnnotation,
  removeAnnotation,
  updateCommentStatus,
}) {
  const { problems, problemsOpen, setProblemsOpen, jumpToProblemPage, removeProblemItem, setProblemStatus } =
    panels;
  // 스캔 PDF용 — ✗/✓ 상태가 붙은 코멘트를 문제처럼 Problems 패널에 합쳐 보여준다
  const commentProblems = useMemo(
    () => annotations.filter((a) => a.type === 'comment' && (a.status === 'wrong' || a.status === 'solved')),
    [annotations],
  );

  return (
    <>
      {/* Problems Sidebar — 풀스크린 포함 접근 가능 */}
      <div className={'pdf-annotator__toc-sidebar' + (problemsOpen ? ' pdf-annotator__toc-sidebar--open' : '')}>
        <div className="pdf-annotator__toc-header">
          <span>📋 Problems</span>
          <button className="pdf-annotator__toc-close" onClick={() => setProblemsOpen(false)}>
            ×
          </button>
        </div>
        <div className="pdf-annotator__toc-list">
          {problems.length === 0 && commentProblems.length === 0 ? (
            <div className="pdf-annotator__toc-item" style={{ opacity: 0.5, cursor: 'default' }}>
              No problems in this document yet
            </div>
          ) : (
            <>
              {problems.map((p) => (
                <div key={p.id} className={'pdf-annotator__problem pdf-annotator__problem--' + p.status}>
                  <button
                    className="pdf-annotator__problem-open"
                    onClick={() => jumpToProblemPage(p)}
                    title="Go to page"
                  >
                    <span className="pdf-annotator__problem-status">{p.status === 'solved' ? '✓' : '✗'}</span>
                    <span className="pdf-annotator__problem-body">
                      <span className="pdf-annotator__problem-src">
                        {p.ref ? `p.${p.ref}` : ''} · {p.attempts} attempt{p.attempts === 1 ? '' : 's'} ·{' '}
                        {p.wrong_count} wrong
                      </span>
                      <span className="pdf-annotator__problem-text">{p.text}</span>
                    </span>
                  </button>
                  <div className="pdf-annotator__problem-actions">
                    <button
                      className="pdf-annotator__problem-solve"
                      onClick={() => setProblemStatus(p, 'solved')}
                      title="Mark as solved (again)"
                    >
                      ✓
                    </button>
                    <button
                      className="pdf-annotator__problem-wrong"
                      onClick={() => setProblemStatus(p, 'wrong')}
                      title="Mark as wrong (again)"
                    >
                      ✗
                    </button>
                    <button
                      className="pdf-annotator__problem-delete"
                      onClick={() => removeProblemItem(p)}
                      title="Delete"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              ))}
              {/* 스캔 PDF용 — ✗/✓ 상태가 붙은 코멘트를 문제처럼 표시 */}
              {commentProblems.map((a) => (
                <div key={'c' + a.id} className={'pdf-annotator__problem pdf-annotator__problem--' + a.status}>
                  <button
                    className="pdf-annotator__problem-open"
                    onClick={() => {
                      jumpToAnnotation(a);
                      setProblemsOpen(false);
                    }}
                    title="Go to page"
                  >
                    <span className="pdf-annotator__problem-status">{a.status === 'solved' ? '✓' : '✗'}</span>
                    <span className="pdf-annotator__problem-body">
                      <span className="pdf-annotator__problem-src">
                        p.{a.pageNumber} · comment
                        {(a.attempts || 0) > 0 &&
                          ` · ${a.attempts} attempt${a.attempts === 1 ? '' : 's'} · ${a.wrong_count || 0} wrong`}
                      </span>
                      <span className="pdf-annotator__problem-text">{a.text}</span>
                    </span>
                  </button>
                  <div className="pdf-annotator__problem-actions">
                    <button
                      className="pdf-annotator__problem-solve"
                      onClick={() => updateCommentStatus(a, 'solved')}
                      title="Mark as solved"
                    >
                      ✓
                    </button>
                    <button
                      className="pdf-annotator__problem-wrong"
                      onClick={() => updateCommentStatus(a, 'wrong')}
                      title="Mark as wrong"
                    >
                      ✗
                    </button>
                    <button
                      className="pdf-annotator__problem-delete"
                      onClick={() => removeAnnotation(a.id)}
                      title="Delete"
                    >
                      🗑️
                    </button>
                  </div>
                </div>
              ))}
            </>
          )}
        </div>
      </div>
      <div className="pdf-annotator__toc-overlay" onClick={() => setProblemsOpen(false)} />
    </>
  );
}
