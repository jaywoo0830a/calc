import { useState, useMemo, memo } from 'react';
import { catalog } from '../../lib/texCatalog.js';
import { render, matrixTex, libraryItems } from '../../lib/texTools.js';

export function download(data, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(
    data instanceof Blob ? data : new Blob([data], { type: 'text/plain;charset=utf-8' }),
  );
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}

export const Symbols = memo(
  function Symbols({ store, patch, insert }) {
    const [query, setQuery] = useState('');
    const [group, setGroup] = useState('All');
    const items = useMemo(() => catalog.map((i) => ({ ...i, html: render(i.cmd, false) })), []);
    const { stars, recent } = store;
    const shown = (
      group === 'Recent' ? recent.map((cmd) => items.find((i) => i.cmd === cmd)).filter(Boolean) : items
    )
      .filter(
        (i) =>
          group === 'All' ||
          group === 'Recent' ||
          (group === 'Favorites' ? stars.includes(i.cmd) : group === i.group),
      )
      .filter((i) => (i.cmd + ' ' + i.desc + ' ' + i.group).toLowerCase().includes(query.toLowerCase()));
    return (
      <>
        <div className="tex-row">
          <input
            type="search"
            aria-label="Search symbols"
            placeholder="Search symbols"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <select aria-label="Symbol group" value={group} onChange={(e) => setGroup(e.target.value)}>
            {['All', 'Favorites', 'Recent', ...new Set(items.map((i) => i.group))].map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
          <small>{shown.length} matches</small>
        </div>
        <div className="tex-symbols">
          {shown.map(({ cmd, desc, html, group }) => (
            <div key={group + cmd}>
              <button
                title={cmd}
                onClick={() => {
                  insert(cmd);
                  patch({ recent: [cmd, ...recent.filter((s) => s !== cmd)].slice(0, 30) });
                }}
              >
                <span dangerouslySetInnerHTML={{ __html: html }} />
                <small>{desc}</small>
                <code>{cmd}</code>
              </button>
              <button
                aria-label={'Favorite ' + cmd}
                aria-pressed={stars.includes(cmd)}
                onClick={() =>
                  patch({ stars: stars.includes(cmd) ? stars.filter((s) => s !== cmd) : [cmd, ...stars] })
                }
              >
                {stars.includes(cmd) ? '★' : '☆'}
              </button>
            </div>
          ))}
        </div>
      </>
    );
  },
  (a, b) => a.store.stars === b.store.stars && a.store.recent === b.store.recent && a.insert === b.insert,
);

export function Builder({ insert }) {
  const [kind, setKind] = useState('bmatrix');
  const [rows, setRows] = useState(2),
    [cols, setCols] = useState(2);
  const [cells, setCells] = useState({});
  const fixed = ['aligned', 'cases', 'system'].includes(kind);
  const count = fixed ? 2 : cols;
  let source;
  let html;
  try {
    source = matrixTex(kind, rows, count, cells);
    html = render(source);
  } catch {
    html = null;
  }
  return (
    <>
      <div className="tex-row">
        <select aria-label="Structure" value={kind} onChange={(e) => setKind(e.target.value)}>
          {[
            'bmatrix',
            'pmatrix',
            'matrix',
            'vmatrix',
            'Vmatrix',
            'Bmatrix',
            'cases',
            'aligned',
            'system',
          ].map((k) => (
            <option key={k} value={k}>
              {{ cases: 'Piecewise function', aligned: 'Aligned derivation', system: 'System of equations' }[
                k
              ] || k}
            </option>
          ))}
        </select>
        {[
          ['Rows', rows, setRows],
          ['Columns', count, setCols],
        ].map(([name, n, set]) => (
          <label key={name}>
            {name}{' '}
            <select disabled={name === 'Columns' && fixed} value={n} onChange={(e) => set(+e.target.value)}>
              {Array.from({ length: 10 }, (_, i) => (
                <option key={i}>{i + 1}</option>
              ))}
            </select>
          </label>
        ))}
        <button onClick={() => setCells({})}>Clear cells</button>
      </div>
      {fixed && (
        <small>
          {kind === 'cases'
            ? 'Enter a value and its condition on each row.'
            : 'Enter the left and right sides on each row. The equals sign is added automatically.'}
        </small>
      )}
      <div className="tex-cells" style={{ gridTemplateColumns: 'repeat(' + count + ',minmax(5rem,1fr))' }}>
        {Array.from({ length: rows * count }, (_, i) => {
          const id = Math.floor(i / count) + ',' + (i % count);
          return (
            <input
              key={id}
              aria-label={'Cell ' + id}
              placeholder={fixed ? '…' : '0'}
              value={cells[id] || ''}
              onChange={(e) => setCells({ ...cells, [id]: e.target.value })}
            />
          );
        })}
      </div>
      {html ? (
        <div className="tex-scroll" dangerouslySetInnerHTML={{ __html: html }} />
      ) : (
        <small>Check each cell. Enter one expression per cell without row or column separators.</small>
      )}
      <button className="primary" disabled={!html} onClick={() => insert(source)}>
        Insert structure
      </button>
    </>
  );
}

export function Export({ tex, display, macros, notify, valid }) {
  const [settings, set] = useState({
    size: 28,
    scale: 2,
    padding: 16,
    transparent: true,
    ink: '#2c2416',
    paper: '#ffffff',
  });
  const [busy, setBusy] = useState(false);
  const change = (name, value) => set({ ...settings, [name]: value });
  async function save(format) {
    setBusy(true);
    try {
      if (format === 'clipboard' && (!navigator.clipboard?.write || !window.ClipboardItem))
        throw Error('Image copy unavailable. Download PNG instead.');
      const pending = import('../../lib/texExport.js').then((m) =>
        m.exportImage(tex, { ...settings, macros, display }, format),
      );
      if (format === 'clipboard') {
        await navigator.clipboard.write([new ClipboardItem({ 'image/png': pending })]);
        notify('Image copied.');
      } else download(await pending, 'formula.' + format);
    } catch (e) {
      notify('Export failed. ' + e.message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <div className="tex-row">
        {[
          ['size', 'Font size', [16, 20, 24, 28, 36, 48, 64]],
          ['padding', 'Padding', [0, 4, 8, 16, 24, 32, 48]],
          ['scale', 'Resolution', [1, 2, 3, 4]],
        ].map(([key, label, values]) => (
          <label key={key}>
            {label}{' '}
            <select value={settings[key]} onChange={(e) => change(key, +e.target.value)}>
              {values.map((v) => (
                <option value={v} key={v}>
                  {v}
                  {key === 'scale' ? '×' : ' px'}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label>
          Ink <input type="color" value={settings.ink} onChange={(e) => change('ink', e.target.value)} />
        </label>
        <label>
          Paper{' '}
          <input
            type="color"
            value={settings.paper}
            disabled={settings.transparent}
            onChange={(e) => change('paper', e.target.value)}
          />
        </label>
        <label>
          <input
            type="checkbox"
            checked={settings.transparent}
            onChange={(e) => change('transparent', e.target.checked)}
          />{' '}
          Transparent
        </label>
      </div>
      <small>
        MathJax renders vector SVG. PNG and PDF use the selected resolution. Some KaTeX commands and fonts may
        differ.
      </small>
      <div className="tex-row">
        {['svg', 'png', 'pdf', 'clipboard'].map((f) => (
          <button disabled={busy || !valid} key={f} onClick={() => save(f)}>
            {f === 'clipboard' ? 'Copy image' : f.toUpperCase()}
          </button>
        ))}
        {busy && 'Preparing image…'}
      </div>
    </>
  );
}

export function Library({ store, patch, tex, replace, notify, importItems }) {
  const [name, setName] = useState(''),
    [folder, setFolder] = useState(''),
    [tags, setTags] = useState('');
  const [query, setQuery] = useState(''),
    [filter, setFilter] = useState('');
  const { library, history, macroText } = store;
  const save = () => {
    const entry = { title: name.trim(), folder: folder.trim(), tags, tex, macros: macroText };
    patch({ library: [entry, ...library] });
    setName('');
    notify('Added to Library.');
  };
  const load = (item) => {
    patch({ macroText: item.macros || '' });
    replace(item.tex);
  };
  async function restore(file) {
    if (!file) return;
    try {
      if (file.size > 3000000) throw Error('Choose a file under 3 MB.');
      const items = libraryItems(JSON.parse(await file.text()));
      importItems(items);
      notify('Imported ' + items.length + ' formulas.');
    } catch (e) {
      notify(e.message);
    }
  }
  return (
    <>
      <div className="tex-row">
        <input
          placeholder="Formula name"
          aria-label="Formula name"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <input
          placeholder="Folder"
          aria-label="Folder"
          value={folder}
          onChange={(e) => setFolder(e.target.value)}
        />
        <input placeholder="Tags" aria-label="Tags" value={tags} onChange={(e) => setTags(e.target.value)} />
        <button
          className="primary"
          disabled={!tex.trim() || !name.trim() || library.length >= 500 || tex.length > 20000}
          onClick={save}
        >
          Save formula
        </button>
      </div>
      <div className="tex-row">
        <input
          type="search"
          aria-label="Search library"
          placeholder="Search library"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select aria-label="Filter library" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">All folders</option>
          <option value="*">Favorites</option>
          {[...new Set(library.map((i) => i.folder).filter(Boolean))].map((f) => (
            <option key={f} value={'/' + f}>
              {f}
            </option>
          ))}
        </select>
        <button onClick={() => download(JSON.stringify(library, null, 2), 'formulas.json')}>
          Export JSON
        </button>
        <label>
          Import JSON{' '}
          <input
            type="file"
            accept=".json"
            onChange={(e) => {
              restore(e.target.files[0]);
              e.target.value = '';
            }}
          />
        </label>
      </div>
      <div className="tex-list">
        {!library.length && (
          <small>No saved formulas yet. Your draft and library stay in this browser.</small>
        )}
        {library.map(
          (item, i) =>
            (!filter || (filter === '*' ? item.favorite : filter === '/' + item.folder)) &&
            [item.title, item.tags, item.folder, item.tex]
              .join(' ')
              .toLowerCase()
              .includes(query.toLowerCase()) && (
              <div className="tex-row" key={i}>
                <button
                  aria-label={'Favorite ' + item.title}
                  aria-pressed={!!item.favorite}
                  onClick={() =>
                    patch({ library: library.map((v, j) => (i === j ? { ...v, favorite: !v.favorite } : v)) })
                  }
                >
                  {item.favorite ? '★' : '☆'}
                </button>
                <button onClick={() => load(item)}>{item.title}</button>
                <small>
                  {item.folder} {item.tags}
                </small>
                <code>{item.tex}</code>
                <button
                  onClick={() => {
                    if (confirm('Remove this saved formula?'))
                      patch({ library: library.filter((_, j) => j !== i) });
                  }}
                >
                  Remove
                </button>
              </div>
            ),
        )}
      </div>
      <details>
        <summary>Recent drafts ({history.length})</summary>
        <div className="tex-list">
          {history.map((entry, i) => (
            <button key={i} onClick={() => load(entry)}>
              <code>{entry.tex}</code>
            </button>
          ))}
        </div>
      </details>
      <label>
        Custom macros · one per line
        <textarea
          rows="3"
          placeholder={'\\RR = \\mathbb{R}'}
          value={macroText}
          onChange={(e) => patch({ macroText: e.target.value })}
        />
      </label>
      <small>Macros apply to the KaTeX preview and are saved with each formula.</small>
    </>
  );
}
