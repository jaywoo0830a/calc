import { useEffect, useRef, useState } from 'react';
import { Note } from './Common.jsx';
import { matches, relations, sourceOf, suggestPair } from './model.js';

function Field({ name, title, initial = '', hint, required = false, limit = 2000, short = false }) {
  const Tag = short ? 'input' : 'textarea';
  return (
    <label>
      {title}
      <Tag name={name} defaultValue={initial} placeholder={hint} required={required} maxLength={limit} />
    </label>
  );
}
function Relation({ value }) {
  return (
    <>
      <label>
        Relationship
        <input
          name="relation"
          list="kn-relations"
          placeholder="Choose or write a verb"
          defaultValue={value}
          maxLength={64}
          required
        />
      </label>
      <datalist id="kn-relations">
        {relations.map((r) => (
          <option key={r}>{r}</option>
        ))}
      </datalist>
    </>
  );
}
function Editor({ item, from }) {
  return (
    <>
      {sourceOf(item) && (
        <aside>
          {item.filePath}
          {!item.ref && ' · p. ' + item.pageNumber}
          <blockquote>{item.quote}</blockquote>
        </aside>
      )}
      <Field
        short
        name="label"
        title="Concept name"
        initial={item.label || (!item.id && item.quote?.length <= 80 ? item.quote : '')}
        required
        limit={200}
      />
      <Field
        name="summary"
        title="In your own words"
        initial={item.summary}
        hint="How would you explain this to a friend? Use $…$ for math."
      />
      <Field
        short
        name="tags"
        title="Collections"
        initial={item.tags?.join(', ')}
        hint="Separate names with commas"
      />
      {from && (
        <>
          <small>Connect from {from.label}</small>
          <Relation />
          <Field name="reason" title="Why are they connected?" />
        </>
      )}
      <details open={!!(item.intuition || item.formula || item.example || item.boundary)}>
        <summary>Intuition, formula, example & limits</summary>
        <Field name="intuition" title="Intuition" initial={item.intuition} />
        <Field short name="formula" title="Formula · LaTeX" limit={1000} initial={item.formula} />
        <Field name="example" title="Example" initial={item.example} />
        <Field name="boundary" title="When does it stop working?" initial={item.boundary} />
      </details>
    </>
  );
}
function LinkEditor({ m, type, item, from }) {
  const [first, second] = suggestPair(m, from);
  const [a, setA] = useState(item.source || first.id);
  const [b, setB] = useState(item.target || second?.id || '');
  const contrast = type === 'contrast';
  const [query, search] = useState('');
  if (item.id)
    return (
      <>
        <h3>{m.items.get('e:' + item.id).label}</h3>
        <Field name="reason" title="Why are they connected?" initial={item.reason} />
      </>
    );
  function picker(name, value, set) {
    return (
      <label>
        {name === 'source' ? 'From' : 'To'}
        <select name={name} value={value} required onChange={(e) => set(e.target.value)}>
          <option value="">Choose concept</option>
          {m.nodes
            .filter((n) => name === 'source' || n.id === value || matches(n, query))
            .map((n) => (
              <option key={n.id} value={n.id} disabled={name === 'target' && n.id === a}>
                {n.label} {n.tags?.length ? ' · ' + n.tags.join(', ') : ''}
              </option>
            ))}
        </select>
      </label>
    );
  }
  return (
    <>
      {type === 'bridge' && (
        <p>What shared principle connects these ideas? Choose another pair if the link feels forced.</p>
      )}
      {m.nodes.length > 8 && (
        <label>
          Find target
          <input
            type="search"
            onChange={(e) => {
              search(e.target.value);
              setB('');
            }}
          />
        </label>
      )}
      <div className="kn-pair">
        {picker('source', a, (id) => {
          setA(id);
          if (id === b) setB(a);
        })}
        <button
          type="button"
          disabled={!b}
          aria-label="Reverse direction"
          onClick={() => {
            setA(b);
            setB(a);
          }}
        >
          ⇄
        </button>
        {picker('target', b, setB)}
      </div>
      {contrast ? (
        <>
          <input type="hidden" name="relation" value="contrasts with" />
          <div className="kn-split">
            {[a, b].map(
              (k) =>
                k && (
                  <aside key={k}>
                    <strong>{m.byId.get(k).label}</strong>
                    <Note item={m.byId.get(k)} />
                  </aside>
                ),
            )}
          </div>
        </>
      ) : (
        <Relation />
      )}
      <Field
        name="reason"
        title={contrast ? 'What distinguishes them?' : 'Why are they connected?'}
        required={type !== 'link'}
        hint={
          contrast ? 'When would you use one instead of the other?' : 'Explain the relationship in one sentence.'
        }
      />
    </>
  );
}
function Attachment({ m, form, edit }) {
  const [q, search] = useState('');
  const fixed = form.problem;
  const options = fixed
    ? [...m.items]
        .filter(([, n]) => matches(n, q))
        .map(([key, n]) => [key, (n.source ? 'Connection · ' : 'Concept · ') + n.label])
    : m.problems
        .filter((p) => p.text.toLowerCase().includes(q.toLowerCase()))
        .map((p) => [p.id, p.status + ' · ' + p.doc_path + (p.page ? ' p. ' + p.page : '') + ' · ' + p.text]);
  return (
    <>
      <aside>{fixed ? m.problems.find((p) => p.id === fixed)?.text : m.items.get(form.subject)?.label}</aside>
      {fixed && (
        <button type="button" onClick={() => edit('concept', { problem: fixed })}>
          ＋ Create and link a new concept
        </button>
      )}
      <label>
        Search
        <input type="search" value={q} onChange={(e) => search(e.target.value)} />
      </label>
      {options.length ? (
        <label>
          {fixed ? 'Concept or connection' : 'Problem'}
          <select name={fixed ? 'subject' : 'problem'} required size={Math.min(6, options.length + 1)}>
            {options.map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
      ) : (
        <p>{q ? 'No results.' : fixed ? 'Create a concept first.' : 'Mark a problem in the viewer first.'}</p>
      )}
    </>
  );
}
export default function Forms({ m, form, edit, close, save, open, busy, error }) {
  const dialog = useRef();
  const { type, item = {}, from } = form;
  useEffect(() => {
    const el = dialog.current;
    el.showModal();
    el.querySelector('input:not([type=hidden]),textarea,select')?.focus();
    return () => el.close();
  }, []);
  async function submit(e) {
    e.preventDefault();
    if (type === 'attach' && !e.currentTarget.querySelector('select')) return;
    const values = Object.fromEntries(new FormData(e.currentTarget));
    const action = type === 'concept' || type === 'attach' ? type : 'link';
    const payload =
      action === 'concept'
        ? { ...item, ...values, problem: form.problem, connectFrom: from?.id, tags: values.tags.split(',') }
        : action === 'attach'
          ? { subject: form.subject, problem: form.problem, ...values }
          : { ...item, ...values };
    const result = await save(action, payload);
    if (!result) return;
    close();
    if (action === 'concept') open(result.id);
    if (action === 'link') open(from?.id || payload.source, result.id);
    if (action === 'attach' && form.problem)
      open(
        payload.subject.startsWith('n:') ? payload.subject.slice(2) : m.items.get(payload.subject).source,
        payload.subject.startsWith('e:') ? payload.subject.slice(2) : '',
      );
  }
  return (
    <dialog
      ref={dialog}
      aria-labelledby="kn-title"
      className="kn-dialog"
      onCancel={(e) => {
        e.preventDefault();
        if (!busy) close();
      }}
    >
      <form onSubmit={submit}>
        <header>
          <h2 id="kn-title">
            {
              {
                concept: item.id ? 'Edit concept' : 'New concept',
                link: item.id ? 'Edit explanation' : 'New connection',
                bridge: 'Bridge two ideas',
                contrast: 'Compare & contrast',
                attach: 'Link a problem',
              }[type]
            }
          </h2>
          <button type="button" aria-label="Close" disabled={busy} onClick={close}>
            ×
          </button>
        </header>
        <div className="kn-fields">
          {type === 'concept' && form.problem && (
            <aside>Link to · {m.problems.find((p) => p.id === form.problem)?.text}</aside>
          )}
          {type === 'concept' ? (
            <Editor {...{ item, from }} />
          ) : type === 'attach' ? (
            <Attachment {...{ m, form, edit }} />
          ) : (
            <LinkEditor {...{ m, type, item, from }} />
          )}
        </div>
        <footer>
          {error && <div role="alert">{error}</div>}
          <button type="button" disabled={busy} onClick={close}>
            Cancel
          </button>
          <button
            className="primary"
            disabled={busy || (type === 'attach' && (!m.nodes.length || !m.problems.length))}
          >
            {busy
              ? 'Saving…'
              : type === 'attach'
                ? 'Link problem'
                : type === 'concept'
                  ? 'Save concept'
                  : 'Save connection'}
          </button>
        </footer>
      </form>
    </dialog>
  );
}
