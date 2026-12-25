import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync, readdirSync, writeFileSync, createReadStream } from 'node:fs';
import { join, dirname } from 'node:path';

// react-pdf can depend on a different PDF.js version than the application.
function pdfFiles(root) {
  const resolve = createRequire(join(root, 'package.json'));
  const pdf = createRequire(resolve.resolve('react-pdf')).resolve('pdfjs-dist/package.json');
  const dir = dirname(pdf);
  const base = 'pdf-runtime/' + JSON.parse(readFileSync(pdf, 'utf8')).version + '/';
  const files = new Map([
    [base + 'worker.js', join(dir, 'build/pdf.worker.min.mjs')],
    [base + 'LICENSE', join(dir, 'LICENSE')],
  ]);
  for (const group of ['cmaps', 'standard_fonts', 'wasm', 'iccs']) {
    for (const name of readdirSync(join(dir, group))) {
      files.set(base + group + '/' + name, join(dir, group, name));
    }
  }
  return files;
}
const digest = (data) => createHash('sha256').update(data).digest('base64');
export function offlineBuild(root) {
  const files = pdfFiles(root);
  return {
    name: 'calc-offline',
    enforce: 'post',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const name = req.url?.split('?')[0].slice(1);
        if (!files.has(name)) return next();
        res.setHeader(
          'Content-Type',
          name.endsWith('.js')
            ? 'text/javascript'
            : name.endsWith('.wasm')
              ? 'application/wasm'
              : 'application/octet-stream',
        );
        createReadStream(files.get(name)).on('error', next).pipe(res);
      });
    },
    generateBundle() {
      for (const [fileName, path] of files) this.emitFile({ type: 'asset', fileName, source: readFileSync(path) });
    },
    writeBundle({ dir }, bundle) {
      // Hash only the files in this build. Never include stale output or user data.
      const paths = [
        ...Object.keys(bundle).filter(
          (name) => !/(?:\.map|\/LICENSE[^/]*)$/.test(name) && !/^assets\/KaTeX_.*\.(woff|ttf)$/.test(name),
        ),
        'manifest.json',
        'favicon.svg',
        ...readdirSync(join(root, 'public/icons'))
          .filter((n) => n.endsWith('.png'))
          .map((n) => 'icons/' + n),
        ...readdirSync(join(root, 'public/scanic-ml'))
          .filter((n) => /\.(mjs|wasm|ort)$/.test(n))
          .map((n) => 'scanic-ml/' + n),
      ].sort();
      const manifest = Object.fromEntries(
        paths.map((name) => ['/' + name, digest(readFileSync(join(dir, name)))]),
      );
      if (!manifest['/index.html']) throw new Error('Offline entry is missing');
      const template = readFileSync(join(root, 'src/pwa/worker.js'), 'utf8');
      const version = digest(template + JSON.stringify(manifest)).slice(0, 20);
      writeFileSync(
        join(dir, 'sw.js'),
        template.replace('__CALC_RELEASE__', () => JSON.stringify({ version, manifest })),
      );
    },
  };
}
