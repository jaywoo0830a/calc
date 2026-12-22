import { mathjax } from 'mathjax-full/js/mathjax.js';
import { TeX } from 'mathjax-full/js/input/tex.js';
import { SVG } from 'mathjax-full/js/output/svg.js';
import { browserAdaptor } from 'mathjax-full/js/adaptors/browserAdaptor.js';
import { RegisterHTMLHandler } from 'mathjax-full/js/handlers/html.js';
import 'mathjax-full/js/input/tex/ams/AmsConfiguration.js';
import 'mathjax-full/js/input/tex/color/ColorConfiguration.js';
import 'mathjax-full/js/input/tex/newcommand/NewcommandConfiguration.js';
import 'mathjax-full/js/input/tex/configmacros/ConfigMacrosConfiguration.js';
import 'mathjax-full/js/input/tex/mhchem/MhchemConfiguration.js';
import 'mathjax-full/js/input/tex/boldsymbol/BoldsymbolConfiguration.js';

RegisterHTMLHandler(browserAdaptor());
function vector(tex, { display, macros, size, ink, paper, transparent, padding }) {
  const custom = Object.fromEntries(
    Object.entries(macros).map(([name, body]) => {
      const count = Math.max(0, ...Array.from(body.matchAll(/#([1-9])/g), (m) => Number(m[1])));
      return [name.slice(1), count ? [body, count] : body];
    }),
  );
  const input = new TeX({
    packages: ['base', 'ams', 'color', 'newcommand', 'configmacros', 'mhchem', 'boldsymbol'],
    macros: custom,
    formatError: (_, error) => {
      throw Error(error.message);
    },
  });
  const doc = mathjax.document(document, { InputJax: input, OutputJax: new SVG({ fontCache: 'none' }) });
  const svg = doc.convert(tex, { display, em: size, ex: size / 2 }).querySelector('svg');
  if (!svg || svg.querySelector('[data-mml-node="merror"]'))
    throw Error('This formula cannot be exported by MathJax.');
  const [x, y, w, h] = svg.getAttribute('viewBox').split(/\s+/).map(Number);
  const pad = (padding * 1000) / size;
  const width = Math.ceil((w * size) / 1000 + padding * 2),
    height = Math.ceil((h * size) / 1000 + padding * 2);
  svg.setAttribute('viewBox', [x - pad, y - pad, w + 2 * pad, h + 2 * pad].join(' '));
  svg.setAttribute('width', width);
  svg.setAttribute('height', height);
  svg.style.color = ink;
  if (!transparent) {
    const rect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    for (const [name, v] of Object.entries({
      x: x - pad,
      y: y - pad,
      width: w + 2 * pad,
      height: h + 2 * pad,
      fill: paper,
    }))
      rect.setAttribute(name, v);
    svg.prepend(rect);
  }
  return {
    blob: new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }),
    width,
    height,
  };
}

export async function exportImage(tex, options, format) {
  const { blob, width, height } = vector(tex, options);
  if (format === 'svg') return blob;
  const scale = options.scale;
  if (width * height * scale ** 2 > 24000000 || Math.max(width, height) * scale > 16000)
    throw Error('Reduce the font size or resolution.');
  const url = URL.createObjectURL(blob);
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  } finally {
    URL.revokeObjectURL(url);
  }
  const png = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!png) throw Error('Could not create PNG.');
  if (format !== 'pdf') return png;
  const { PDFDocument } = await import('pdf-lib');
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([width, height]);
  page.drawImage(await pdf.embedPng(await png.arrayBuffer()), { x: 0, y: 0, width, height });
  return new Blob([await pdf.save()], { type: 'application/pdf' });
}
