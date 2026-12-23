import JSZip from 'jszip';
import { releaseImages } from '../lib/zipCache.js';
export const IMAGE_EXT_RE = /\.(png|jpg|jpeg|gif|svg|webp|ico)$/i;

/**
 * 확장자 → MIME type.
 * JSZip의 async('blob')은 type이 빈 문자열('')인 Blob을 만든다.
 * PNG/JPG 등은 매직바이트로 스니핑되지만, SVG는 XML 텍스트라 스니핑이 불가능해
 * Content-Type이 없으면 <img>가 렌더되지 않는다. 그래서 확장자로 type을 지정한다.
 */
function mimeTypeForPath(path) {
  const dot = path.lastIndexOf('.');
  const ext = dot >= 0 ? path.slice(dot + 1).toLowerCase() : '';
  switch (ext) {
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'gif':
      return 'image/gif';
    case 'svg':
      return 'image/svg+xml';
    case 'webp':
      return 'image/webp';
    case 'ico':
      return 'image/x-icon';
    default:
      return '';
  }
}

export function resolvePath(dir, path) {
  const parts = path.startsWith('/') ? path.split('/') : (dir + path).split('/');
  const resolved = [];
  for (const p of parts) {
    if (p === '' || p === '.') continue;
    if (p === '..') {
      resolved.pop();
      continue;
    }
    resolved.push(p);
  }
  return resolved.join('/');
}

export function buildZipTree(zip) {
  const root = { name: 'root', children: Object.create(null), isDir: true };
  for (const [path, file] of Object.entries(zip.files)) {
    const parts = path.split('/').filter(Boolean);
    let node = root;
    for (const [i, name] of parts.entries()) {
      const isDir = file.dir || i < parts.length - 1;
      node.children[name] ??= {
        name,
        path,
        isDir,
        children: isDir ? Object.create(null) : null,
        file: isDir ? null : file,
      };
      node = node.children[name];
    }
  }
  return root;
}

export async function parseArchive(blob, fileName, isCurrent) {
  const zip = await JSZip.loadAsync(blob);
  if (!isCurrent()) return null;
  const tree = buildZipTree(zip);
  const blobs = Object.create(null);
  try {
    for (const [path, file] of Object.entries(zip.files)) {
      if (file.dir || !IMAGE_EXT_RE.test(path)) continue;
      const data = await file.async('blob');
      if (!isCurrent()) {
        releaseImages(blobs);
        return null;
      }
      // JSZip blob은 type이 비어 있어 SVG가 <img>에서 렌더되지 않는다.
      // 확장자 MIME으로 재포장해 브라우저가 이미지로 인식하게 한다.
      const typed = new Blob([data], { type: mimeTypeForPath(path) });
      const url = URL.createObjectURL(typed);
      blobs[path] = url;
      const base = path.split('/').pop();
      blobs[base] = url;
      blobs['./' + base] = url;
      blobs['./' + path] = url;
    }

    return { zip, tree, blobs, fileName };
  } catch (error) {
    releaseImages(blobs);
    throw error;
  }
}
