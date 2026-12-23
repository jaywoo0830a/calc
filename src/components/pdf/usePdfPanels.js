import { useState, useEffect, useCallback, useRef } from 'react';
import { api } from '../../lib/api.js';
import { useClearGate } from '../../hooks/useClearGate.js';

export default function usePdfPanels({ filePath, url, reader, setToast }) {
  const { currentPage, numPages, jumpToSearchHit } = reader;
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [problems, setProblems] = useState([]); // 현재 문서의 푼/틀린 문제 (서버)
  const [problemsOpen, setProblemsOpen] = useState(false);
  const [annotationsOpen, setAnnotationsOpen] = useState(false); // 주석 모아보기 사이드바
  const [searchOpen, setSearchOpen] = useState(false); // 🔎 전체 텍스트 검색
  const [searchHits, setSearchHits] = useState(new Map()); // pageNumber → 정규화 사각형 목록
  // ── 현재 문서의 푼/틀린 문제 (서버 DB) — 풀스크린 포함 접근 ──
  const activeFile = useRef(filePath);
  const request = useRef(0);
  const refreshProblems = useCallback(async () => {
    if (!filePath || activeFile.current !== filePath) return;
    const seq = ++request.current;
    const results = await api.listProblems({ doc: filePath }).catch(() => []);
    if (seq === request.current) setProblems(results);
  }, [filePath]);
  useEffect(() => {
    activeFile.current = filePath;
    setProblems([]);
    refreshProblems();
    return () => {
      activeFile.current = null;
      request.current++;
    };
  }, [filePath, refreshProblems]);

  // Viewer 좌하단 📋 버튼 — PDF에서도 같은 위치에서 Problems 사이드바를 토글
  useEffect(() => {
    const onToggle = () => {
      setProblemsOpen((open) => !open);
      refreshProblems();
    };
    window.addEventListener('pdf:toggle-problems', onToggle);
    return () => window.removeEventListener('pdf:toggle-problems', onToggle);
  }, [refreshProblems]);

  const jumpToProblemPage = useCallback(
    (p) => {
      if (p.doc_path !== filePath) {
        console.warn('[problem-jump] pdf doc mismatch', p.doc_path, filePath);
        setToast('That problem belongs to another document');
        setProblemsOpen(false);
        return;
      }
      const page = Number(p.ref);
      if (page > 0 && page <= numPages) {
        console.log('[problem-jump] pdf → page', page);

        jumpToSearchHit(page);
      } else {
        console.warn('[problem-jump] pdf invalid page', p.ref, numPages);
        setToast("Couldn't find the page: " + (p.ref || '?'));
      }
      setProblemsOpen(false);
    },
    [filePath, numPages, jumpToSearchHit, setToast],
  );
  const handleSearchHits = useCallback((m) => setSearchHits(m), []);
  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    setSearchHits(new Map());
  }, []);

  // 상태 지정(맞음/틀림) — 같은 상태 재클릭도 시도 횟수로 기록
  const setProblemStatus = useCallback(
    (p, status) => {
      api
        .updateProblem(p.id, { status, attempts: p.attempts + 1 })
        .then(refreshProblems)
        .catch(() => {});
    },
    [refreshProblems],
  );

  const { requireClear, gateProps } = useClearGate(); // 파괴적 작업 비밀번호 게이트

  const removeProblemItem = useCallback(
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
  // ── RangeSelect(✂️ Selecting) → 문제 등록 ──
  useEffect(() => {
    const onMark = (e) => {
      const { text, status } = e.detail || {};
      if (!text || !status || !filePath) return;
      api
        .saveProblem({
          docId: filePath,
          docPath: filePath,
          ref: String(currentPage),
          text: String(text).slice(0, 500),
          status,
        })
        .then(() => {
          setToast(status === 'solved' ? '✓ Marked as solved' : '✗ Marked as wrong');
          refreshProblems();
        })
        .catch(() => {
          setToast('Failed to save — check server');
        });
    };
    window.addEventListener('problems:mark', onMark);
    return () => window.removeEventListener('problems:mark', onMark);
  }, [filePath, currentPage, refreshProblems]);

  useEffect(() => {
    closeSearch();
  }, [url, closeSearch]);

  return {
    problemsOpen,
    setProblemsOpen,
    problems,
    refreshProblems,
    jumpToProblemPage,
    setProblemStatus,
    removeProblemItem,
    gateProps,
    searchOpen,
    setSearchOpen,
    searchHits,
    closeSearch,
    handleSearchHits,
    bookmarksOpen,
    setBookmarksOpen,
    annotationsOpen,
    setAnnotationsOpen,
  };
}
