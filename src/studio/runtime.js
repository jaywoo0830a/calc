// This entry is bundled separately and runs only in a fresh sandboxed document.
import { createFrameQueue, createParameters } from './sceneState.js';
import * as Three from 'three';
import { OrbitControls as Orbit } from '../lib/OrbitControls.js';
import { create, all } from 'mathjs';

const container = document.getElementById('scene');
const send = (type, data = {}) => parent.postMessage({ type, ...data }, '*');
const nativeFrame = window.requestAnimationFrame.bind(window);
const frames = createFrameQueue((callback) =>
  nativeFrame((time) => {
    try {
      callback(time);
    } catch (error) {
      report(error);
    }
  }),
);
window.requestAnimationFrame = frames.request;
window.cancelAnimationFrame = frames.cancel;

let failed = false;
function report(error) {
  if (failed) return;
  failed = true;
  frames.clear();
  const match = /calc-scene\.js:(\d+):(\d+)/.exec(error?.stack || '');
  send('failure', {
    message: String(error?.message ?? error).slice(0, 2000),
    line: match ? Number(match[1]) - 3 : null,
    column: match ? Number(match[2]) : null,
    syntax: error instanceof SyntaxError,
  });
}
addEventListener('error', (e) => report(e.error || e.message));
addEventListener('unhandledrejection', (e) => report(e.reason));

let batch = [],
  flushing = false;
function describe(value) {
  if (typeof value === 'string') return value;
  try {
    return JSON.stringify(value) ?? String(value);
  } catch {
    return String(value);
  }
}
for (const level of ['log', 'info', 'warn', 'error', 'debug']) {
  console[level] = (...args) => {
    if (batch.length >= 50) return;
    batch.push({ level, message: args.map(describe).join(' ').slice(0, 2000) });
    if (!flushing) {
      flushing = true;
      setTimeout(() => {
        send('logs', { batch });
        batch = [];
        flushing = false;
      }, 100);
    }
  };
}

const parameters = createParameters();
const { gui } = parameters;

const renderers = new Set(),
  controls = new Map();
const grid = new Three.GridHelper(12, 24, 0x998b77, 0xbab0a2);
grid.material.transparent = true;
grid.material.opacity = 0.42;
const axes = new Three.AxesHelper(3);
const ortho = new Three.OrthographicCamera();
let main,
  scene,
  camera,
  initial,
  cleanup,
  projection = 'perspective';
let gridOn = false,
  axesOn = false;
const center = () => controls.get(camera)?.target ?? new Three.Vector3();
function resize(renderer, cam) {
  const w = container.clientWidth,
    h = container.clientHeight;
  if (!w || !h) return;
  renderer.setSize(w, h);
  if (cam?.isPerspectiveCamera) {
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  }
}
function viewCamera(cam) {
  if (projection !== 'orthographic' || !cam.isPerspectiveCamera) return cam;
  const size = cam.position.distanceTo(center()) * Math.tan(Three.MathUtils.degToRad(cam.getEffectiveFOV() / 2));
  ortho.position.copy(cam.position);
  ortho.quaternion.copy(cam.quaternion);
  Object.assign(ortho, {
    left: -size * cam.aspect,
    right: size * cam.aspect,
    top: size,
    bottom: -size,
    near: cam.near,
    far: cam.far,
  });
  ortho.updateProjectionMatrix();
  return ortho;
}
function redraw() {
  if (main && camera && scene) main.render(scene, camera);
}
class OrbitControls extends Orbit {
  constructor(cam, element) {
    super(cam, element);
    controls.set(cam, this);
    this.addEventListener('change', redraw);
  }
}
class WebGLRenderer extends Three.WebGLRenderer {
  constructor(options) {
    super(options);
    renderers.add(this);
    const render = this.render.bind(this);
    this.render = (world, cam) => {
      if (world.isScene && cam.isCamera && !this.getRenderTarget() && container.contains(this.domElement)) {
        if (main !== this || scene !== world || camera !== cam) {
          main = this;
          scene = world;
          camera = cam;
          initial = cam.clone();
          resize(this, cam);
          controls.get(cam)?.saveState();
          if (gridOn) scene.add(grid);
          if (axesOn) scene.add(axes);
          send('camera', { perspective: !!cam.isPerspectiveCamera });
        }
        return render(world, viewCamera(cam));
      }
      return render(world, cam);
    };
    this.domElement.addEventListener('webglcontextlost', () =>
      report('WebGL context lost. Run again to restore.'),
    );
  }
}
new ResizeObserver(() => {
  if (main) {
    resize(main, camera);
    redraw();
  }
}).observe(container);

function changeView(value) {
  if (!camera) return;
  const orbit = controls.get(camera);
  if (value === 'reset') {
    projection = 'perspective';
    camera.copy(initial);
    orbit?.reset();
    resize(main, camera);
  } else if (['front', 'top', 'side'].includes(value)) {
    const dir = { front: [0, 0, 1], top: [0, 1, 0], side: [1, 0, 0] }[value];
    const target = center();
    const distance = camera.position.distanceTo(target) || 5;
    camera.position
      .set(...dir)
      .multiplyScalar(distance)
      .add(target);
    camera.lookAt(target);
    orbit?.update();
  } else projection = value;
  redraw();
}
function execute(code) {
  const run = new Function(
    'THREE',
    'OrbitControls',
    'container',
    'math',
    'gui',
    '"use strict";\n' + code + '\n//# sourceURL=calc-scene.js',
  );
  cleanup = run(
    { ...Three, WebGLRenderer },
    OrbitControls,
    container,
    create(all, { number: 'number', precision: 15 }),
    gui,
  );
  if (!failed) send('ready', { params: parameters.snapshot() });
}
let started = false;
addEventListener('message', ({ source, data }) => {
  if (source !== parent || !data) return;
  const { type, value } = data;
  try {
    if (type === 'run' && !started) {
      started = true;
      execute(value);
    }
    if (type === 'visibility') {
      frames.show(value);
    }
    if (type === 'pause') {
      frames.pause(value);
    }
    if (type === 'view') changeView(value);
    if (type === 'axes' || type === 'grid') {
      const helper = type === 'grid' ? grid : axes;
      if (type === 'grid') gridOn = value;
      else axesOn = value;
      if (value) scene?.add(helper);
      else helper.removeFromParent();
      redraw();
    }
    if (type === 'param' || type === 'reset') {
      if (type === 'param') parameters.change(data.id, value);
      else parameters.reset();
      redraw();
    }
  } catch (error) {
    report(error);
  }
});
addEventListener(
  'pagehide',
  () => {
    frames.clear();
    try {
      if (typeof cleanup === 'function') cleanup();
    } finally {
      for (const control of controls.values()) control.dispose();
      for (const renderer of renderers) {
        renderer.setAnimationLoop(null);
        renderer.dispose();
        renderer.forceContextLoss();
      }
    }
  },
  { once: true },
);
send('boot');
