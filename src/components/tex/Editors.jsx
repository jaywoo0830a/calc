import { useEffect, useRef } from 'react';
import { EditorView, keymap, lineNumbers, Decoration, ViewPlugin } from '@codemirror/view';
import { Prec } from '@codemirror/state';
import {
  StreamLanguage,
  syntaxHighlighting,
  defaultHighlightStyle,
  bracketMatching,
} from '@codemirror/language';
import { stexMath } from '@codemirror/legacy-modes/mode/stex';
import { history, historyKeymap, defaultKeymap } from '@codemirror/commands';
import {
  autocompletion,
  closeBrackets,
  closeBracketsKeymap,
  snippet,
  acceptCompletion,
  nextSnippetField,
  prevSnippetField,
  startCompletion,
} from '@codemirror/autocomplete';
import { catalog, templates } from '../../lib/texCatalog.js';
import { render } from '../../lib/texTools.js';

const commands = new Map();
for (const { cmd, desc } of catalog) {
  const name = cmd.match(/^\\[a-zA-Z]+/)?.[0];
  if (!name || commands.has(name)) continue;
  if (name === '\\begin') continue;
  const sample = templates[name]?.replace(/#\{([^}]+)\}/g, '$1') || cmd;
  const apply =
    templates[name] || (cmd.includes('{') ? cmd.replace(/\{([a-zA-Z])\}/g, '{#{$1}}') : name + ' ');
  commands.set(name, { label: name, detail: desc, apply: snippet(apply), sample });
}
for (const name of [
  'sin',
  'cos',
  'tan',
  'log',
  'ln',
  'exp',
  'arcsin',
  'arccos',
  'arctan',
  'det',
  'min',
  'max',
  'sec',
  'csc',
  'cot',
  'sinh',
  'cosh',
  'tanh',
]) {
  const label = '\\' + name;
  commands.set(label, { label, detail: 'function', apply: snippet(label + '(#{x})'), sample: label + '(x)' });
}
function complete(context) {
  const match = context.matchBefore(/\\[a-zA-Z]*/);
  if (!match) return null;
  return { from: match.from, options: [...commands.values()], validFor: /^\\[a-zA-Z]*$/ };
}
function preview(option) {
  const span = document.createElement('span');
  span.className = 'tex-completion';
  span.innerHTML = render(option.sample, false);
  return span;
}

function marks(view, error) {
  if (!error?.message || !view.state.doc.length) return Decoration.none;
  const from = Math.min(error.pos, view.state.doc.length - 1);
  return Decoration.set([
    Decoration.mark({ class: 'tex-error-mark' }).range(
      from,
      Math.min(view.state.doc.length, from + error.length),
    ),
  ]);
}

export function Source({ value, onChange, editor, error }) {
  const host = useRef(null);
  const latest = useRef({});
  latest.current = { error, onChange };
  useEffect(() => {
    const underline = ViewPlugin.fromClass(
      class {
        constructor(view) {
          this.decorations = marks(view, latest.current.error);
        }
        update(update) {
          this.decorations = marks(update.view, latest.current.error);
        }
      },
      { decorations: (v) => v.decorations },
    );
    const view = new EditorView({
      parent: host.current,
      doc: value,
      extensions: [
        EditorView.contentAttributes.of({ 'aria-label': 'LaTeX source', spellcheck: 'false' }),
        lineNumbers(),
        history(),
        StreamLanguage.define(stexMath),
        syntaxHighlighting(defaultHighlightStyle),
        bracketMatching(),
        closeBrackets(),
        EditorView.lineWrapping,
        underline,
        autocompletion({
          override: [complete],
          activateOnTypingDelay: 75,
          addToOptions: [{ render: preview, position: 30 }],
        }),
        Prec.highest(
          keymap.of([
            { key: 'Tab', run: (v) => acceptCompletion(v) || nextSnippetField(v) },
            { key: 'Shift-Tab', run: prevSnippetField },
            { key: 'Ctrl-Space', run: startCompletion },
          ]),
        ),
        keymap.of([...closeBracketsKeymap, ...defaultKeymap, ...historyKeymap]),
        EditorView.updateListener.of((update) => {
          if (update.docChanged) latest.current.onChange(update.state.doc.toString());
        }),
      ],
    });
    editor.current = {
      insert(cmd) {
        const { from, to } = view.state.selection.main;
        const template = templates[cmd.match(/^\\[a-zA-Z]+/)?.[0]];
        if (template && cmd === template.replace(/#\{([^}]+)\}/g, '$1'))
          snippet(template)(view, null, from, to);
        else view.dispatch(view.state.replaceSelection(cmd));
        view.focus();
      },
      sync(text) {
        if (view.state.doc.toString() !== text)
          view.dispatch({ changes: { from: 0, to: view.state.doc.length, insert: text } });
        else view.dispatch({});
      },
      locate(pos) {
        view.dispatch({ selection: { anchor: Math.min(pos, view.state.doc.length) }, scrollIntoView: true });
        view.focus();
      },
    };
    return () => {
      editor.current = null;
      view.destroy();
    };
  }, []);
  useEffect(() => {
    editor.current?.sync(value);
  }, [value, error?.message, error?.pos]);
  return <div className="tex-source" ref={host} />;
}
