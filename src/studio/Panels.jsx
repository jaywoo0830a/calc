export function Parameters({ params, change }) {
  if (!params.length)
    return (
      <p>
        Run a scene with <code>gui.add(params, 'speed', 0, 2)</code> to adjust values here.
      </p>
    );
  return (
    <div className="studio__fields">
      {params.map(({ id, label, value, kind, min, max, step }) => (
        <label key={id}>
          <span>{label}</span>
          {kind === 'number' ? (
            <>
              <input
                type="range"
                min={min}
                max={max}
                step={step}
                value={value}
                onChange={(e) => change(id, e.target.valueAsNumber)}
              />
              <output>{value}</output>
            </>
          ) : kind === 'color' ? (
            <input type="color" value={value} onChange={(e) => change(id, e.target.value)} />
          ) : (
            <input type="checkbox" checked={value} onChange={(e) => change(id, e.target.checked)} />
          )}
        </label>
      ))}
      <button onClick={() => change()}>Reset values</button>
    </div>
  );
}

export function ConsolePanel({ logs, clear, jump }) {
  return (
    <div className="studio__logs">
      {logs.length ? (
        <button className="studio__clear" onClick={clear}>
          Clear
        </button>
      ) : (
        <p>No output yet.</p>
      )}
      {logs.map(({ message, level, line, column }, i) => (
        <div key={i} className={'studio__log is-' + level}>
          {line > 0 && (
            <button onClick={() => jump(line, column)}>
              Line {line}
              {column ? ' · ' + column : ''}
            </button>
          )}
          {message}
        </div>
      ))}
    </div>
  );
}

export function Preview({ scene }) {
  const { job, frame, camera, settings, control, status } = scene;
  return (
    <section className="studio__preview" aria-label="Scene preview">
      <div className="studio__tools">
        <select
          aria-label="Camera view"
          value={camera === 'orthographic' ? 'orthographic' : settings.projection}
          disabled={!camera}
          onChange={(e) => control('view', e.target.value)}
        >
          <option value="perspective" disabled={camera === 'orthographic'}>
            Perspective
          </option>
          <option value="orthographic">Orthographic</option>
          <option value="top">Top</option>
          <option value="front">Front</option>
          <option value="side">Side</option>
        </select>
        <button disabled={!camera} aria-pressed={settings.grid} onClick={() => control('grid', !settings.grid)}>
          Grid
        </button>
        <button disabled={!camera} aria-pressed={settings.axes} onClick={() => control('axes', !settings.axes)}>
          Axes
        </button>
        <button
          disabled={!camera}
          aria-label="Reset camera"
          title="Reset camera"
          onClick={() => control('view', 'reset')}
        >
          ↺
        </button>
        <button
          disabled={status !== 'Ready'}
          aria-pressed={settings.paused}
          onClick={() => control('paused', !settings.paused)}
        >
          {settings.paused ? 'Resume' : 'Pause'}
        </button>
      </div>
      <div className="studio__stage">
        {job && <iframe key={job.id} ref={frame} title="Three.js scene" sandbox="allow-scripts" />}
        {status !== 'Ready' && (
          <div className="studio__notice">
            {status === 'Loading'
              ? 'Loading scene…'
              : status === 'Error'
                ? 'Check the console for details.'
                : 'Run your saved code to preview it.'}
          </div>
        )}
      </div>
    </section>
  );
}

export function Divider({ ratio, resize }) {
  const update = (value) => resize(Math.min(72, Math.max(28, value)));
  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label="Resize editor"
      tabIndex={0}
      aria-valuenow={ratio}
      aria-valuemin={28}
      aria-valuemax={72}
      className="studio__divider"
      onPointerDown={(e) => e.currentTarget.setPointerCapture(e.pointerId)}
      onPointerMove={(e) => {
        if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
        const bounds = e.currentTarget.parentElement.getBoundingClientRect();
        update(Math.round((100 * (e.clientX - bounds.left)) / bounds.width));
      }}
      onDoubleClick={() => update(45)}
      onKeyDown={(e) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          update(ratio + (e.key === 'ArrowLeft' ? -2 : 2));
        }
      }}
    />
  );
}
