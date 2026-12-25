import PdfAnnotator from './PdfAnnotator.jsx';

/**
 * PDF 뷰어 — 어노테이션(형광펜, 밑줄, 주석) 지원
 * IndexedDB에 어노테이션 자동 저장/복원
 */
export default function PdfViewer({ url, archiveId, filePath, initialPage, initialScrollTop, onOpenConcepts }) {
  return (
    <PdfAnnotator
      url={url}
      filePath={filePath}
      archiveId={archiveId}
      initialPage={initialPage}
      initialScrollTop={initialScrollTop}
      onOpenConcepts={onOpenConcepts}
    />
  );
}
