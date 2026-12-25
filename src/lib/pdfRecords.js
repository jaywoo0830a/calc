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
