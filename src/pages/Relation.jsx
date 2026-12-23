import { useMemo, useState } from 'react';
import { Link, useOutlet } from 'react-router-dom';
import AppLayout from '../components/AppLayout.jsx';
import { createModel, bindModel, compensate } from '../lib/relationModel.js';
import { analyzePoint, analyzeRange, validateVarName } from '../lib/relation.js';
import {
  parseUnitExpr,
  formatDim,
  quotientDim,
  substituteDim,
  formatSubstitution,
  activeAliases,
  formatValue,
} from '../lib/units.js';

// ── Relation Analyzer — B(A)의 부호·탄력성·곡률 해석 ────────────
// · 한 지점: dB/dA 부호, 무차원 탄력성 ε = (A/B)(dB/dA), 곡률
// · 구간: 단조 구간 / 극대·극소 / 변곡점 프로파일
// · 단위: dB/dA의 단위 [b/a]를 Units 엔진으로 분해 + 별칭 치환

function loadAliases() {
  try {
    const raw = JSON.parse(localStorage.getItem('units_aliases') || '[]');
    return Array.isArray(raw) ? raw.map((a) => ({ ...a, enabled: !!a.enabled })) : [];
  } catch {
    return [];
  }
}

const fmt = (n) => (Number.isFinite(n) ? formatValue(n) : '—');

// ── 미니 SVG 곡선 차트 ─────────────────────────────────────────
function CurveChart({ label, f, a, b, aCur, color }) {
  const W = 360,
    H = 130,
    PX = 10,
    PY = 10;
  const pts = useMemo(() => {
    const out = [];
    let min = Infinity,
      max = -Infinity;
    const n = 120;
    for (let i = 0; i <= n; i++) {
      const x = a + ((b - a) * i) / n;
      const y = f(x);
      if (!Number.isFinite(y)) {
        out.push(null);
        continue;
      }
      out.push([x, y]);
      if (y < min) min = y;
      if (y > max) max = y;
    }
    if (!Number.isFinite(min)) {
      min = -1;
      max = 1;
    }
    if (max - min < 1e-9) {
      max = min + 1;
      min = min - 1;
    }
    return { pts: out, min, max };
  }, [f, a, b]);
  const px = (x) => PX + ((x - a) / (b - a)) * (W - 2 * PX);
  const py = (y) => PY + (1 - (y - pts.min) / (pts.max - pts.min)) * (H - 2 * PY);
  const poly = pts.pts
    .map((pt, i) =>
      pt ? `${pts.pts[i - 1] ? 'L' : 'M'}${px(pt[0]).toFixed(1)},${py(pt[1]).toFixed(1)}` : '',
    )
    .join(' ');
  const cy = Number.isFinite(f(aCur)) ? py(f(aCur)) : null;
  return (
    <svg className="relation__chart" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
      <line x1={PX} y1={py(0)} x2={W - PX} y2={py(0)} className="relation__axis" />
      <line
        x1={px(aCur)}
        x2={px(aCur)}
        y1={PY}
        y2={H - PY}
        stroke={color}
        opacity="0.35"
        strokeDasharray="4 3"
      />
      <path d={poly} className="relation__curve" style={{ stroke: color }} />
      {cy != null && <circle cx={px(aCur)} cy={cy} r={3.5} className="relation__dot" />}
    </svg>
  );
}

export default function Relation() {
  const tutorial = useOutlet();
  const [expr, setExpr] = useState('');
  const [varA, setVarA] = useState('A');
  const [varB, setVarB] = useState('B');
  const [nameA, setNameA] = useState('');
  const [nameB, setNameB] = useState('');
  const [aMin, setAMin] = useState(-2);
  const [aMax, setAMax] = useState(2);
  const [aCur, setACur] = useState(0.5);
  const [unitA, setUnitA] = useState('');
  const [unitB, setUnitB] = useState('');
  const [aliases] = useState(loadAliases);

  const lo = Math.min(aMin, aMax),
    hi = Math.max(aMin, aMax);
  const cur = Math.min(hi, Math.max(lo, aCur));

  const nameError = useMemo(() => {
    if (!validateVarName(varA))
      return `Variable name '${varA}' is invalid — use letters, digits, _ (starting with a letter or _).`;
    if (!validateVarName(varB))
      return `Variable name '${varB}' is invalid — use letters, digits, _ (starting with a letter or _).`;
    if (varA === varB) return 'Variable names must differ.';
    return null;
  }, [varA, varB]);

  const [values, setValues] = useState({});
  const [change, setChange] = useState('10');
  const model = useMemo(() => {
    if (nameError || !expr.trim()) return {};
    try {
      return createModel(expr, varA, varB);
    } catch (e) {
      return { error: e.message };
    }
  }, [expr, varA, varB, nameError]);
  const compiled = useMemo(() => (model.code ? bindModel(model, values) : null), [model, values]);
  const validDomain = Number.isFinite(hi - lo) && hi > lo;
  const percent = change === '' ? NaN : Number(change);
  const scenario = compiled && validDomain && compiled.scenario(cur, percent);

  const point = useMemo(() => {
    if (!compiled || !validDomain) return null;
    const { f, fp, fpp } = compiled;
    const b = f(cur);
    const slope = fp(cur);
    const curvature = fpp(cur);
    if (!Number.isFinite(b) || !Number.isFinite(slope) || !Number.isFinite(curvature)) return null;
    return analyzePoint({ a: cur, b, slope, curvature }, { varA, varB, nameA, nameB });
  }, [compiled, validDomain, cur, varA, varB, nameA, nameB]);

  const range = useMemo(() => {
    try {
      if (!compiled || !validDomain) return null;
      // Do not label a sampled gap in the real domain as a flat interval.
      for (let i = 0; i <= 300; i++) {
        if (!Number.isFinite(compiled.f(lo + ((hi - lo) * i) / 300))) return null;
      }
      return analyzeRange(compiled.f, compiled.fp, compiled.fpp, lo, hi, 300);
    } catch {
      return null;
    }
  }, [compiled, validDomain, lo, hi]);

  // dB/dA의 단위 [b/a]
  const unitInfo = useMemo(() => {
    try {
      const a = unitA.trim() ? parseUnitExpr(unitA) : { dim: {}, factor: 1 };
      const b = unitB.trim() ? parseUnitExpr(unitB) : { dim: {}, factor: 1 };
      if (a.factor !== b.factor) {
        // The slope is calculated in the original units, without SI conversion.
        return { base: (unitB || '1') + ' / (' + (unitA || '1') + ')' };
      }
      const q = quotientDim(b.dim, a.dim);
      const base = formatDim(q);
      const { terms, remainder } = substituteDim(q, activeAliases(aliases));
      const alias = terms.length ? formatSubstitution(terms, remainder) : '';
      return { base, alias, error: null };
    } catch (e) {
      return { base: '', alias: '', error: e.message };
    }
  }, [unitA, unitB, aliases]);

  // The parent route keeps the current analysis while its tutorial is open.
  if (tutorial) return tutorial;

  const SIGN_ICON = { positive: '↗', negative: '↘', zero: '→' };

  return (
    <AppLayout className="relation">
      <div className="relation__workspace">
        <header>
          <h1 className="relation__title">Relation Analyzer</h1>
          <Link className="relation__help" to="/relation/tutorial">
            Tutorial
          </Link>
        </header>
        <div className="relation__layout">
          <section className="relation__panel relation__settings">
            <h2>Model</h2>
            <div className="relation__form">
              <label className="relation__field">
                <span>
                  {varB}({varA}) =
                </span>
                <input
                  className="relation__input"
                  type="text"
                  spellCheck={false}
                  placeholder="Enter the right-hand side"
                  value={expr}
                  onChange={(e) => setExpr(e.target.value)}
                />
              </label>
              <small>
                Vary {varA || 'one input'}. Other symbols become fixed inputs. Use * for multiplication.
              </small>
              <div className="relation__field">
                <span>Variables</span>
                <span className="relation__domain">
                  <input
                    aria-label="Input variable"
                    className="relation__unit"
                    type="text"
                    value={varA}
                    onChange={(e) => setVarA(e.target.value)}
                    title={`Input variable — appears in the expression as ${varA || '?'}`}
                  />
                  <em>→</em>
                  <input
                    aria-label="Output variable"
                    className="relation__unit"
                    type="text"
                    value={varB}
                    onChange={(e) => setVarB(e.target.value)}
                    title="Output variable"
                  />
                </span>
              </div>
              <div className="relation__field">
                <span>Domain</span>
                <span className="relation__domain">
                  <input
                    aria-label="First domain endpoint"
                    className="relation__num"
                    type="number"
                    value={Number.isFinite(aMin) ? aMin : ''}
                    onChange={(e) => setAMin(parseFloat(e.target.value))}
                  />
                  <em>…</em>
                  <input
                    aria-label="Second domain endpoint"
                    className="relation__num"
                    type="number"
                    value={Number.isFinite(aMax) ? aMax : ''}
                    onChange={(e) => setAMax(parseFloat(e.target.value))}
                  />
                </span>
              </div>
              <details>
                <summary>Names &amp; units</summary>
                <div className="relation__field">
                  <span>Names</span>
                  <span className="relation__domain">
                    <input
                      aria-label="Input name"
                      className="relation__unit"
                      type="text"
                      placeholder="Input name"
                      value={nameA}
                      onChange={(e) => setNameA(e.target.value)}
                      title="Natural-language name for the input variable"
                    />
                    <em>→</em>
                    <input
                      aria-label="Output name"
                      className="relation__unit"
                      type="text"
                      placeholder="Output name"
                      value={nameB}
                      onChange={(e) => setNameB(e.target.value)}
                      title="Natural-language name for the output variable"
                    />
                  </span>
                </div>
                <div className="relation__field">
                  <span>Units</span>
                  <span className="relation__domain">
                    <input
                      aria-label="Input unit"
                      className="relation__unit"
                      type="text"
                      placeholder={`${varA} unit`}
                      value={unitA}
                      onChange={(e) => setUnitA(e.target.value)}
                    />
                    <em>→</em>
                    <input
                      aria-label="Output unit"
                      className="relation__unit"
                      type="text"
                      placeholder={`${varB} unit`}
                      value={unitB}
                      onChange={(e) => setUnitB(e.target.value)}
                    />
                  </span>
                </div>
              </details>
            </div>
            {model.variables?.length > 1 && (
              <>
                <p className="relation__section">Fixed inputs · default 1</p>
                <div className="relation__grid">
                  {model.variables.slice(1).map(({ name }) => (
                    <label className="relation__field" key={name}>
                      {name}
                      <input
                        type="number"
                        step="any"
                        className="relation__num"
                        value={Object.hasOwn(values, name) ? values[name] : 1}
                        onChange={(e) => setValues({ ...values, [name]: e.target.value })}
                      />
                    </label>
                  ))}
                </div>
              </>
            )}
            {!validDomain && <p className="relation__error">Enter two distinct domain endpoints.</p>}
            {nameError && <p className="relation__error">{nameError}</p>}
            {model.error && <p className="relation__error">Expression error — {model.error}</p>}
            {unitInfo.error && <p className="relation__error">Unit error — {unitInfo.error}</p>}
            {scenario && !point && (
              <p className="relation__error">
                No result — check that the expression uses “{varA}” and the domain is valid.
              </p>
            )}
          </section>
          <div className="relation__results">
            {!scenario && (
              <section className="relation__panel relation__guide">
                <h2>{expr.trim() ? 'Check your model' : 'Explore a relationship'}</h2>
                <p>
                  Enter a formula for {varB || 'the output'} using {varA || 'the input'}. Move the slider to
                  see how the output and slope change together.
                </p>
                <dl>
                  <dt>Expression</dt>
                  <dd>
                    Enter only the right-hand side. Use <code>^</code> for powers and parentheses to group
                    terms.
                  </dd>
                  <dt>Domain</dt>
                  <dd>Set the two endpoints of the interval you want to explore.</dd>
                  <dt>What if</dt>
                  <dd>Compare a percentage change in the input with the prediction from the local slope.</dd>
                </dl>
              </section>
            )}
            {scenario && (
              <div className="relation__panel">
                <div className="relation__slider-row">
                  <h2>At a point</h2>
                  <span className="relation__slider-label">
                    {varA} = {fmt(cur)} {unitA}
                  </span>
                  <input
                    className="relation__slider"
                    aria-label={varA}
                    type="range"
                    min={lo}
                    max={hi}
                    step={(hi - lo) / 200}
                    value={cur}
                    onChange={(e) => setACur(parseFloat(e.target.value))}
                  />
                </div>

                {point && (
                  <>
                    <div className="relation__grid relation__metrics">
                      <div className="relation__card">
                        <span className="relation__card-label">
                          {varB}({varA})
                        </span>
                        <span className="relation__card-value">{fmt(compiled.f(cur))}</span>
                        {unitB && <span className="relation__card-unit">{unitB}</span>}
                      </div>
                      <div className="relation__card">
                        <span className="relation__card-label">
                          d{varB}/d{varA} {SIGN_ICON[point.sign]}
                        </span>
                        <span className="relation__card-value">{fmt(compiled.fp(cur))}</span>
                        {unitInfo.base && (
                          <span className="relation__card-unit">
                            [{unitInfo.base}]
                            {unitInfo.alias && <em className="relation__via"> = {unitInfo.alias}</em>}
                          </span>
                        )}
                      </div>
                      <div className="relation__card">
                        <span className="relation__card-label">Elasticity ε</span>
                        <span className="relation__card-value">
                          {point.elasticity == null ? '—' : fmt(point.elasticity)}
                        </span>
                        <span className="relation__card-unit">
                          {point.elasticityClass?.includes('proportional')
                            ? 'locally near ±1'
                            : (point.elasticityClass ?? 'undefined')}
                        </span>
                      </div>
                      <div className="relation__card">
                        <span className="relation__card-label">Curvature</span>
                        <span className="relation__card-value">{fmt(compiled.fpp(cur))}</span>
                        <span className="relation__card-unit">{point.curvatureClass}</span>
                      </div>
                    </div>

                    <p className="relation__sentence">{point.sentence}</p>
                  </>
                )}
                <div className="relation__charts">
                  <div className="relation__chart-cell">
                    <p className="relation__section">
                      Output · {varB}({varA})
                    </p>
                    <CurveChart
                      label={`Output of ${varB} from ${lo} to ${hi}`}
                      f={compiled.f}
                      a={lo}
                      b={hi}
                      aCur={cur}
                      color="#5c3d2e"
                    />
                  </div>
                  <div className="relation__chart-cell">
                    <p className="relation__section">
                      Slope · d{varB}/d{varA}
                    </p>
                    <CurveChart
                      label={`Slope from ${lo} to ${hi}`}
                      f={compiled.fp}
                      a={lo}
                      b={hi}
                      aCur={cur}
                      color="#3d5a80"
                    />
                  </div>
                </div>
              </div>
            )}

            {scenario && <Scenario data={scenario} output={varB} change={change} setChange={setChange} />}

            {range && (
              <div className="relation__panel">
                <h2>Monotonic intervals</h2>
                <div className="relation__chips">
                  {range.intervals.map((iv, i) => (
                    <span key={i} className={'relation__chip relation__chip--' + iv.sign}>
                      {iv.sign === 'positive' ? '↗' : iv.sign === 'negative' ? '↘' : '→'} [{fmt(iv.from)},{' '}
                      {fmt(iv.to)}]
                    </span>
                  ))}
                </div>
                {(range.critical.length > 0 || range.inflections.length > 0) && (
                  <div className="relation__landmarks">
                    {range.critical.slice(0, 12).map((c, i) => (
                      <span key={'c' + i} className="relation__chip">
                        {c.kind === 'min' ? '▼ min' : c.kind === 'max' ? '▲ max' : '— flat'} at {varA} ={' '}
                        {fmt(c.x)}
                      </span>
                    ))}
                    {range.inflections.slice(0, 12).map((x, i) => (
                      <span key={'i' + i} className="relation__chip">
                        ∿ inflection at {varA} = {fmt(x)}
                      </span>
                    ))}
                    {range.critical.length > 12 && (
                      <span className="relation__chip">…{range.critical.length - 12} more</span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}

function Scenario({ data, output, change, setChange }) {
  const { rows, base, next, actual, estimate } = data;
  const [axis, ...others] = rows;
  const factor = change === '' ? NaN : 1 + Number(change) / 100;
  const powerLaw = rows.every((row) => Number.isFinite(row.power)) && rows.some((row) => row.power);
  const relative = (value) => {
    const pct = ((value - base) / base) * 100;
    return base && Number.isFinite(pct) ? (pct > 0 ? '+' : '') + fmt(pct) + '%' : '—';
  };
  return (
    <section className="relation__panel">
      <h2 className="relation__section">
        What if · {axis.name} = {fmt(axis.value)} → {fmt(next)}
      </h2>
      <div className="relation__chips">
        {[-90, -50, -10, 1, 5, 10, 100, 200, 900].map((n) => (
          <button key={n} aria-pressed={change !== '' && +change === n} onClick={() => setChange(String(n))}>
            {n >= 100 ? '×' + (1 + n / 100) : (n > 0 ? '+' : '') + n + '%'}
          </button>
        ))}
        <label className="relation__domain">
          Δ {axis.name}{' '}
          <input
            className="relation__num"
            type="number"
            step="any"
            value={change}
            onChange={(e) => setChange(e.target.value)}
          />{' '}
          %
        </label>
      </div>
      <div className="relation__grid" aria-live="polite">
        {[
          [output + ' · actual', actual],
          ['Linear estimate', estimate],
        ].map(([label, value]) => (
          <div className="relation__card" key={label}>
            <span className="relation__card-label">{label}</span>
            <strong className="relation__card-value">{fmt(value)}</strong>
            <span className="relation__card-unit">
              {relative(value)} vs. {fmt(base)}
            </span>
            <span className="relation__card-unit">
              Δ{output} = {fmt(value - base)}
            </span>
          </div>
        ))}
      </div>
      {axis.value === 0 && <p>Scaling zero leaves it unchanged. Move the slider to compare changes.</p>}
      {!Number.isFinite(actual) && <p className="relation__error">No real, finite result at this input.</p>}
      <h2 className="relation__section">Sensitivity · one input at a time</h2>
      <div className="relation__scroll">
        <table>
          <thead>
            <tr>
              <th>Input</th>
              <th>Value</th>
              <th>Partial ∂{output}/∂x</th>
              <th>Local ε</th>
              <th>Δ{output} if doubled</th>
              <th>{output} ratio if doubled</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.name}>
                <th>{row.name}</th>
                <td>{fmt(row.value)}</td>
                <td>{fmt(row.rate)}</td>
                <td>{fmt(row.elasticity)}</td>
                <td>{fmt(row.doubled - base)}</td>
                <td>{fmt(row.ratio)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {powerLaw && Number.isFinite(base) && base !== 0 && (
        <>
          <h2 className="relation__section">Scaling law · positive inputs</h2>
          <div className="relation__sentence">
            {output} ∝{' '}
            {rows
              .filter((row) => row.power)
              .map((row) => (
                <span key={row.name}>
                  {' '}
                  {row.name}
                  {row.power !== 1 && <sup>{fmt(row.power)}</sup>}{' '}
                </span>
              ))}
          </div>
          {axis.power !== 0 &&
            others.map((row) => {
              const target = compensate(axis, row, factor);
              return Number.isFinite(target) && target > 0 && factor !== 1 && Number.isFinite(actual) ? (
                <div key={row.name}>
                  To keep {output} at {fmt(base)} when {axis.name} → {fmt(next)}, set {row.name} →{' '}
                  <strong>{fmt(target)}</strong> (other inputs fixed).
                </div>
              ) : null;
            })}
        </>
      )}
    </section>
  );
}
