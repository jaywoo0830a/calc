import test from 'node:test';
import assert from 'node:assert/strict';
import { createFrameQueue, createParameters } from '../studio/sceneState.js';

test('hiding a scene and manual pause remain independent, including pending frames', () => {
  const queue = [];
  const frames = createFrameQueue((cb) => queue.push(cb));
  const calls = [];
  frames.request((t) => calls.push(t));
  const id = frames.request((t) => calls.push(t + 100));
  frames.cancel(id);
  assert.equal(queue.length, 1);
  frames.show(false);
  queue.shift()(0);
  frames.pause(true);
  frames.show(true);
  assert.equal(queue.length, 0);
  frames.pause(false);
  queue.shift()(10);
  assert.deepEqual(calls, [10]);
});

test('recursive frame callbacks wait until the next tick and stop after cleanup', () => {
  const queue = [];
  const frames = createFrameQueue((cb) => queue.push(cb));
  let calls = 0;
  function draw() {
    calls++;
    frames.request(draw);
  }
  frames.request(draw);
  queue.shift()(10);
  assert.equal(calls, 1);
  frames.clear();
  queue.shift()(20);
  assert.equal(calls, 1);
  assert.equal(queue.length, 0);
});

test('parameter changes and reset update the scene without mutating the initial snapshot', () => {
  const params = { scale: 1, color: '#123456', wire: false };
  const controls = createParameters();
  const calls = [];
  controls.gui
    .add(params, 'scale', 0, 2)
    .step(0.1)
    .name('Size')
    .onChange((n) => calls.push(n));
  controls.gui.addColor(params, 'color');
  controls.gui.add(params, 'wire');
  const snapshot = controls.snapshot();
  assert.equal(snapshot[0].label, 'Size');
  controls.change(0, 1.3);
  controls.change(1, '#eeeeee');
  controls.change(2, true);
  assert.deepEqual(params, { scale: 1.3, color: '#eeeeee', wire: true });
  assert.equal(snapshot[0].value, 1);
  controls.reset();
  assert.deepEqual(controls.snapshot(), snapshot);
  assert.deepEqual(calls, [1.3, 1]);
});
