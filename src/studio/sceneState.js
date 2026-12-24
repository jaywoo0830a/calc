// Pause the frame queue without throwing away the user's next animation step.
export function createFrameQueue(schedule) {
  let paused = false,
    hidden = false,
    scheduled = false,
    serial = 0;
  const pending = new Map();
  function tick() {
    if (scheduled || hidden || paused || !pending.size) return;
    scheduled = true;
    schedule((time) => {
      scheduled = false;
      if (hidden || paused) return;
      for (const [id, callback] of [...pending]) {
        if (pending.delete(id)) callback(time);
      }
      tick();
    });
  }
  return {
    request(callback) {
      pending.set(++serial, callback);
      tick();
      return serial;
    },
    cancel(id) {
      pending.delete(id);
    },
    pause(value) {
      paused = value;
      tick();
    },
    show(value) {
      hidden = !value;
      tick();
    },
    clear() {
      paused = true;
      pending.clear();
    },
  };
}

// Only send data across the frame boundary. User callbacks and objects stay local.
export function createParameters() {
  const bindings = [];
  function add(object, key, min, max, step = 0.01, color = false) {
    const value = object[key];
    const kind = color ? 'color' : typeof value;
    const spec = { id: bindings.length, label: String(key), kind, value };
    if (kind === 'number') {
      min ??= Math.min(0, value * 2);
      max ??= Math.max(1, value * 2);
      if (![value, min, max, step].every(Number.isFinite) || min >= max || step <= 0)
        throw new Error('Invalid slider range for ' + key);
      Object.assign(spec, { min, max, step });
    } else if (kind === 'color') {
      if (!/^#[0-9a-f]{6}$/i.test(value)) throw new Error('Use a #rrggbb color for ' + key);
    } else if (kind !== 'boolean') throw new Error('Expected a number or boolean for ' + key);
    const binding = {
      spec,
      initial: value,
      update(next) {
        object[key] = spec.value = next;
        binding.change?.(next);
      },
    };
    bindings.push(binding);
    return {
      name(label) {
        spec.label = String(label);
        return this;
      },
      onChange(fn) {
        binding.change = fn;
        return this;
      },
      step(n) {
        if (n > 0 && Number.isFinite(n)) spec.step = n;
        return this;
      },
    };
  }
  return {
    gui: { add, addColor: (object, key) => add(object, key, undefined, undefined, undefined, true) },
    snapshot: () => bindings.map((b) => ({ ...b.spec })),
    change(id, value) {
      bindings[id]?.update(value);
    },
    reset() {
      for (const item of bindings) item.update(item.initial);
    },
  };
}
