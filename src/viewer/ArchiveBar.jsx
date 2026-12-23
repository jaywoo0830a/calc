import { useCallback, useState, useEffect } from 'react';
import { listZips, deleteZip, loadZip as loadZipFromDB } from '../lib/storage.js';
import { deleteZipEntry } from '../lib/zipCache.js';

/** 저장 위치 표식 — archive source에 따라 라벨/툴팁 (server / local / cached) */
const ZIP_SOURCE_META = {
  server: { text: 'Server', title: 'Stored on the server — available on every device' },
  local: { text: 'Local', title: 'Saved on this device only (offline upload)' },
  cached: { text: 'Cached', title: 'Server not reachable — showing the local cache' },
};

export default function ArchiveBar({ landing, openArchive, uploadFiles, requireClear, activeId, setMdToast }) {
  const [storedZips, setStoredZips] = useState([]);
  const [storedOpen, setStoredOpen] = useState(false); // Saved archives — 기본 접힘
  // 저장된 ZIP 목록 갱신 함수
  const refreshStored = useCallback(async () => {
    try {
      setStoredZips(await listZips());
    } catch {}
  }, []);

  useEffect(() => {
    refreshStored();
  }, [refreshStored]);
  const handleZipFiles = (files) => uploadFiles(Array.from(files), refreshStored);
  const handleLoadStored = (entry) => {
    setStoredOpen(false);
    openArchive(entry.id);
  };
  const handleDeleteStored = useCallback(
    (id, e) => {
      e.stopPropagation();
      requireClear('Delete this archive', async () => {
        await deleteZip(id);
        if (id !== activeId.current) deleteZipEntry(id);
        await refreshStored();
      });
    },
    [requireClear, refreshStored, activeId],
  );
  // 저장된 ZIP 다운로드 — 서버 ZIP은 Content-Disposition(원래 이름)으로 직접 스트리밍,
  // 로컬/캐시 ZIP은 IndexedDB에서 blob을 읽어 다운로드
  const handleDownloadStored = useCallback(
    async (entry, e) => {
      e.stopPropagation();
      try {
        const server = entry.source === 'server';
        const local = server ? null : await loadZipFromDB(entry.id);
        const fileName = local?.name || entry.name || entry.id + '.zip';
        const url = server ? '/api/archives/' + encodeURIComponent(entry.id) : URL.createObjectURL(local.blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        document.body.appendChild(a);
        a.click();
        a.remove();
        if (!server) setTimeout(() => URL.revokeObjectURL(url), 1000);
        setMdToast((server ? 'Downloading — ' : 'Downloaded — ') + fileName);
      } catch {
        setMdToast('Download failed');
      }
    },
    [setMdToast],
  );

  return (
    <>
      <input
        id="zipInput"
        type="file"
        accept=".zip"
        multiple
        hidden
        onChange={(e) => {
          handleZipFiles(e.target.files);
          e.target.value = '';
        }}
      />
      <button
        className="reader__upload"
        onClick={() => document.getElementById('zipInput').click()}
        onDrop={(e) => {
          e.preventDefault();
          handleZipFiles(e.dataTransfer.files);
        }}
        onDragOver={(e) => e.preventDefault()}
      >
        <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true">
          <path
            d="M12 16V3m-6 6 6-6 6 6M3 15v6h18v-6"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
        <strong>Open ZIP</strong>
        {landing && <span>Drop archives here or click to browse</span>}
      </button>
      {storedZips.length > 0 && (
        <section className="reader__library">
          {landing ? (
            <h2>Saved archives ({storedZips.length})</h2>
          ) : (
            <button
              className="viewer__stored-toggle"
              aria-expanded={storedOpen}
              onClick={() => setStoredOpen(!storedOpen)}
            >
              Saved archives ({storedZips.length}) <span>{storedOpen ? '−' : '+'}</span>
            </button>
          )}
          {(landing || storedOpen) &&
            storedZips.map((entry) => (
              <div key={entry.id} className="viewer__stored-item">
                <button className="viewer__stored-name" onClick={() => handleLoadStored(entry)} title={entry.name}>
                  <span>{entry.name}</span>
                  {ZIP_SOURCE_META[entry.source] && (
                    <em
                      className={'viewer__stored-badge viewer__stored-badge--' + entry.source}
                      title={ZIP_SOURCE_META[entry.source].title}
                    >
                      {ZIP_SOURCE_META[entry.source].text}
                    </em>
                  )}
                </button>
                <button
                  className="viewer__stored-download"
                  onClick={(e) => handleDownloadStored(entry, e)}
                  aria-label={`Download ${entry.name}`}
                  title="Download ZIP"
                >
                  ↓
                </button>
                <button
                  className="viewer__stored-delete"
                  onClick={(e) => handleDeleteStored(entry.id, e)}
                  aria-label={`Delete ${entry.name}`}
                >
                  ×
                </button>
              </div>
            ))}
        </section>
      )}
    </>
  );
}
