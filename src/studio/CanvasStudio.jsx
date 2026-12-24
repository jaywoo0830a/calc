import { useState, useCallback, useRef, useEffect, useLayoutEffect } from 'react';
import { EditorView, keymap, lineNumbers } from '@codemirror/view';
import { defaultKeymap, history, historyKeymap, indentWithTab } from '@codemirror/commands';
import { javascript } from '@codemirror/lang-javascript';
import {
  bracketMatching,
  syntaxHighlighting,
  defaultHighlightStyle,
  ensureSyntaxTree,
} from '@codemirror/language';
import { Parameters, ConsolePanel, Preview, Divider } from './Panels.jsx';
import { useScene } from './useScene.js';
import { starter } from './starter.js';

const key = 'calc.three.draft';
const media = '(max-width: 760px) and (orientation: portrait), (max-width: 580px)';
function read(name, fallback) {
  try {
    return localStorage.getItem(name) ?? fallback;
  } catch {
    return fallback;
  }
}
function save(name, value) {
  try {
    localStorage.setItem(name, value);
    return true;
  } catch {
    return false;
  }
}
export default function CanvasStudio({ active, theme }) {
  const [draft] = useState(() => read(key, starter));
  const [saved, setSaved] = useState(draft === starter ? 'Starter' : 'Restored locally');
  const [mobile, setMobile] = useState(() => matchMedia(media).matches);
  const [layout, setLayout] = useState('Split');
  const [tab, setTab] = useState(draft === starter ? 'Preview' : 'Code');
  const [ratio, setRatio] = useState(() => Math.max(28, Math.min(72, Number(read(key + '.split', 45)) || 45)));
  const [panel, setPanel] = useState('');
  const editor = useRef(null),
    mount = useRef(null);
  const mode = mobile ? tab : layout;
  const fail = useCallback((error, code) => {
    setPanel('Console');
    setTab('Code');
    setLayout((l) => (l === 'Preview' ? 'Split' : l));
    const state = editor.current?.state;
    if (!state || state.doc.toString() !== code) return null;
    if (error.syntax) {
      let line = null;
      ensureSyntaxTree(state, state.doc.length, 80)?.iterate({
        enter(node) {
          if (!line && node.type.isError) {
            line = state.doc.lineAt(node.from).number;
            return false;
          }
        },
      });
      return line;
    }
    return error.line;
  }, []);
  const scene = useScene(draft === starter, active && mode !== 'Code', fail);
  const run = () => {
    scene.run(editor.current.state.doc.toString());
    setLayout((l) => (l === 'Code' ? 'Split' : l));
    setTab('Preview');
    setPanel('');
  };
  const commands = useRef({});
  commands.current = {
    run,
    save: () => {
      const value = editor.current.state.doc.toString();
      setSaved(save(key, value) ? 'Saved locally' : 'Save unavailable');
    },
  };

  useEffect(() => {
    const query = matchMedia(media);
    const update = () => setMobile(query.matches);
    query.addEventListener('change', update);
    return () => query.removeEventListener('change', update);
  }, []);
  useEffect(() => {
    let timer,
      dirty = false;
    const flush = () => {
      if (dirty) {
        commands.current.save();
        dirty = false;
      }
    };
    editor.current = new EditorView({
      parent: mount.current,
      doc: draft,
      extensions: [
        lineNumbers(),
        history(),
        javascript(),
        bracketMatching(),
        syntaxHighlighting(defaultHighlightStyle, { fallback: true }),
        keymap.of([...defaultKeymap, ...historyKeymap, indentWithTab]),
        theme,
        EditorView.updateListener.of((update) => {
          if (!update.docChanged) return;
          setSaved('Editing');
          dirty = true;
          clearTimeout(timer);
          timer = setTimeout(flush, 350);
        }),
      ],
    });
    window.addEventListener('pagehide', flush);
    return () => {
      window.removeEventListener('pagehide', flush);
      clearTimeout(timer);
      if (dirty) save(key, editor.current.state.doc.toString());
      editor.current.destroy();
    };
  }, [draft, theme]);
  useEffect(() => {
    if (!active) return;
    const keydown = (e) => {
      if (!(e.metaKey || e.ctrlKey)) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        commands.current.run();
      }
      if (e.key.toLowerCase() === 's') {
        e.preventDefault();
        commands.current.save();
      }
    };
    window.addEventListener('keydown', keydown, true);
    return () => window.removeEventListener('keydown', keydown, true);
  }, [active]);
  useLayoutEffect(() => {
    if (active && mode !== 'Preview') editor.current?.requestMeasure();
  }, [mode, active]);
  function jump(line, column = 1) {
    setLayout((l) => (l === 'Preview' ? 'Split' : l));
    setTab('Code');
    const view = editor.current;
    const row = view.state.doc.line(Math.min(line, view.state.doc.lines));
    const pos = Math.min(row.to, row.from + Math.max(0, column - 1));
    requestAnimationFrame(() => {
      view.dispatch({ selection: { anchor: pos }, effects: EditorView.scrollIntoView(pos, { y: 'center' }) });
      view.focus();
    });
  }
  const errors = scene.logs.filter((e) => e.level === 'error').length;
  const drawer = mode === 'Controls' ? 'Parameters' : panel;
  return (
    <section className="studio" hidden={!active}>
      <div className="studio__bar">
        <div className="studio__tabs">
          {(mobile ? ['Code', 'Preview', 'Controls'] : ['Code', 'Split', 'Preview']).map((name) => (
            <button
              key={name}
              aria-pressed={mode === name}
              onClick={() => {
                if (mobile) {
                  setTab(name);
                  setPanel('');
                } else setLayout(name);
              }}
            >
              {name}
            </button>
          ))}
        </div>
        <span className="studio__save" role="status">
          {saved}
        </span>
        <button className="studio__run" title="Run (Ctrl / ⌘ + Enter)" onClick={run}>
          ▶ Run
        </button>
      </div>
      <div className={'studio__work is-' + mode} style={{ '--split': ratio + '%' }}>
        <section className="studio__code">
          <div className="studio__tools">
            <strong>JavaScript</strong>
            <span>Three.js</span>
          </div>
          <div ref={mount} className="studio__editor" />
        </section>
        {mode === 'Split' && (
          <Divider
            ratio={ratio}
            resize={(r) => {
              setRatio(r);
              save(key + '.split', String(r));
            }}
          />
        )}
        <Preview scene={scene} />
      </div>
      <div className="studio__dock">
        {['Parameters', 'Console'].map((name) => (
          <button
            key={name}
            aria-expanded={drawer === name}
            onClick={() => {
              if (mode === 'Controls') setTab('Preview');
              setPanel(drawer === name ? '' : name);
            }}
          >
            {drawer === name ? '▾' : '▸'} {name}
            {name === 'Console' && errors > 0 ? ' (' + errors + ')' : ''}
          </button>
        ))}
        <span role="status" className={'studio__status is-' + scene.status}>
          {scene.settings.paused ? 'Paused' : scene.status}
        </span>
      </div>
      {drawer && (
        <div className="studio__drawer">
          {drawer === 'Parameters' ? <Parameters {...scene} /> : <ConsolePanel {...scene} jump={jump} />}
        </div>
      )}
    </section>
  );
}
