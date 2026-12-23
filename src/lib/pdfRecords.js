// Direct grading counts every attempt. Editing a note counts only a change of status.
export function commentProgress(previous, status, grading = true) {
  const changed = (previous?.status || '') !== status;
  return {
    status,
    attempts: (previous?.attempts || 0) + Number(grading || changed),
    wrong_count: (previous?.wrong_count || 0) + Number(status === 'wrong' && changed),
  };
}

// Bookmarks use createdAt, while notes and concepts are versioned by updatedAt.
// A deletion wins a tie. Only strictly newer offline records may be re-created.
export function planRecordSync(local, meta, version = 'updatedAt') {
  const remote = new Map(meta.items.map((item) => [item.id, item]));
  const deleted = new Map((meta.tombstones || []).map((item) => [item.id, item.deletedAt]));
  const upload = [];
  const keep = local.filter((item) => {
    const deletion = deleted.get(item.id);
    if (deletion && (!item[version] || item[version] <= deletion)) return false;
    if (!remote.has(item.id)) upload.push(item);
    return true;
  });
  const refresh =
    keep.length !== remote.size ||
    keep.some((item) => {
      const match = remote.get(item.id);
      return (
        !match ||
        match[version] !== item[version] ||
        (version === 'createdAt' && match.pageNumber !== item.pageNumber)
      );
    });
  return { keep, upload, refresh };
}
