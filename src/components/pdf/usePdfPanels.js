import { useState, useEffect, useCallback } from 'react';

export default function usePdfPanels(url) {
  const [bookmarksOpen, setBookmarksOpen] = useState(false);
  const [annotationsOpen, setAnnotationsOpen] = useState(false); // 주석 모아보기 사이드바
  const [searchOpen, setSearchOpen] = useState(false); // 🔎 전체 텍스트 검색
  const [searchHits, setSearchHits] = useState(new Map()); // pageNumber → 정규화 사각형 목록
  const handleSearchHits = useCallback((m) => setSearchHits(m), []);
  const closeSearch = useCallback(() => {
    setSearchOpen(false);
    setSearchHits(new Map());
  }, []);

  useEffect(() => {
    closeSearch();
  }, [url, closeSearch]);

  return {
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
