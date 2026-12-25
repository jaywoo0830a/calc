import { offlineBuild } from './src/pwa/build.js';
import { build, defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { createReadStream, statSync } from 'node:fs';
import { join, normalize, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = fileURLToPath(new URL('.', import.meta.url));

// scanic ML 자산(ORT 런타임 .mjs/.wasm + 모델 .ort)을 dev에서도 원본 그대로 서빙
// Vite는 public/ 파일의 동적 import(?import)를 소스 변환하려다 실패하므로,
// 내부 미들웨어보다 먼저 등록해 변환 없이 스트리밍한다. (프로덕션은 nginx가 정적 서빙)
function serveScanicMlRaw() {
  const dir = join(rootDir, 'public', 'scanic-ml');
  const mime = {
    '.mjs': 'text/javascript',
    '.wasm': 'application/wasm',
    '.ort': 'application/octet-stream',
  };
  return {
    name: 'scanic-ml-raw',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        if (!req.url || !req.url.startsWith('/scanic-ml/')) return next();
        const pathname = decodeURIComponent(req.url.split('?')[0]);
        const name = normalize(pathname.slice('/scanic-ml/'.length));
        if (name.includes('..') || name.startsWith('/')) return next();
        const file = join(dir, name);
        try {
          if (!statSync(file).isFile()) return next();
        } catch {
          return next();
        }
        res.statusCode = 200;
        res.setHeader('Content-Type', mime[extname(file)] || 'application/octet-stream');
        res.setHeader('Cache-Control', 'no-cache');
        createReadStream(file).pipe(res);
      });
    },
  };
}

// A single classic script lets the opaque-origin sandbox load its dependencies
// without granting access to the app's DOM, storage or module graph.
function sceneRuntime() {
  const id = 'virtual:scene-runtime';
  const entry = join(rootDir, 'src/studio/runtime.js');
  let dev = false,
    bundle;
  async function compile() {
    const result = await build({
      configFile: false,
      publicDir: false,
      logLevel: 'error',
      build: {
        write: false,
        target: 'es2020',
        lib: { entry, formats: ['iife'], name: 'SceneRuntime' },
      },
    });
    return [result].flat()[0].output.find((file) => file.type === 'chunk').code;
  }
  return {
    name: 'scene-runtime',
    resolveId(source) {
      if (source === id) return '\0' + id;
    },
    async load(source) {
      if (source !== '\0' + id) return;
      if (dev) return 'export default "/scene-runtime.js"';
      const ref = this.emitFile({ type: 'asset', name: 'scene-runtime.js', source: await compile() });
      return 'export default import.meta.ROLLUP_FILE_URL_' + ref;
    },
    configureServer(server) {
      dev = true;
      server.watcher.on('change', (file) => {
        if (file === entry || file.endsWith('/sceneState.js') || file.endsWith('/OrbitControls.js')) bundle = null;
      });
      server.middlewares.use('/scene-runtime.js', async (_req, res, next) => {
        try {
          bundle ??= compile();
          res.setHeader('Content-Type', 'application/javascript');
          res.setHeader('Cache-Control', 'no-store');
          res.end(await bundle);
        } catch (error) {
          bundle = null;
          next(error);
        }
      });
    },
  };
}

export default defineConfig({
  plugins: [sceneRuntime(), serveScanicMlRaw(), react(), offlineBuild(rootDir)],
  build: {
    outDir: 'dist',
    assetsDir: 'assets',
    sourcemap: false,
    target: 'es2020',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/pdfjs-dist') || id.includes('node_modules/react-pdf')) return 'pdfjs';
          if (id.includes('node_modules/katex') || id.includes('node_modules/mathjs')) return 'math';
          if (id.includes('node_modules/plotly.js-dist-min')) return 'plotly';
          if (id.includes('node_modules/three')) return 'three';
        },
      },
    },
  },
  server: {
    host: true,
    port: 3000,
    proxy: {
      '/api': {
        // 호스트에서 직접 개발할 땐 localhost:3001, docker dev(calc-dev 컨테이너)에서는
        // compose가 VITE_API_PROXY=http://api:3001 로 override — api 컨테이너로 연결.
        target: process.env.VITE_API_PROXY || 'http://localhost:3001',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api/, ''),
      },
    },
  },
});
