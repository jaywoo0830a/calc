import 'katex/dist/katex.min.css';
import { useState } from 'react';
import { Link } from 'react-router-dom';
import AppLayout from '../components/AppLayout.jsx';
import { diagnose, render } from '../lib/texTools.js';

const lessons = [
  [
    'Getting started',
    'Use ^ for a superscript and _ for a subscript. Braces keep several characters together.',
    'Write x with subscript 1 and exponent 12.',
    'x_1^{12}',
  ],
  [
    'Fractions & powers',
    'Use \\frac{numerator}{denominator}. In Source, type \\fr, choose \\frac and press Tab to move through the fields.',
    'Divide the square root of x by 2.',
    '\\frac{\\sqrt{x}}{2}',
  ],
  [
    'Symbols & operators',
    'Search Symbols by name or command. Select a star to keep a symbol in Favorites.',
    'Write “alpha is less than or equal to pi”.',
    '\\alpha \\leq \\pi',
  ],
  [
    'Calculus',
    'Attach limits with _ and ^. Use \\, to add a thin space before the differential.',
    'Write the integral of x squared from 0 to 1.',
    '\\int_0^1 x^2\\,dx',
  ],
  [
    'Matrices & arrays',
    'Use & to separate cells and \\\\ to start another row. Builder can generate the environment for you.',
    'Create a 2 × 2 identity matrix in square brackets.',
    '\\begin{bmatrix}1&0\\\\0&1\\end{bmatrix}',
  ],
  [
    'Multiline equations',
    'In aligned, place & before the equals sign on each row.',
    'Align two lines showing y = 2 + 3 and y = 5.',
    '\\begin{aligned}y&=2+3\\\\y&=5\\end{aligned}',
  ],
  [
    'Chemistry',
    'In Source, wrap chemical notation in \\ce{…}. Digits after an element become subscripts.',
    'Write the formula for carbon dioxide.',
    '\\ce{CO2}',
  ],
  [
    'Styling',
    'Use \\textcolor{color}{content} for color and \\mathbf for bold letters.',
    'Make a bold blue A.',
    '\\textcolor{blue}{\\mathbf{A}}',
  ],
  [
    'Common errors',
    'If the preview stops updating, check the indicated line and column. Look for missing braces and repeated scripts.',
    'Repair the missing brace in \\frac{1}{x.',
    '\\frac{1}{x}',
  ],
];

export default function TexTutorial() {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const [title, tip, task, example] = lessons[index];
  const text = answers[index] || '';
  const result = diagnose(text, true, {});
  const target = render(example);
  return (
    <AppLayout className="to-katex">
      <article className="tex-wrap" lang="en">
        <Link to="/to-katex">← Back to the editor</Link>
        <h1>KaTeX tutorial</h1>
        <nav className="tex-row" aria-label="Chapters">
          {lessons.map(([name], i) => (
            <button key={name} aria-pressed={index === i} onClick={() => setIndex(i)}>
              {i + 1}. {name}
            </button>
          ))}
        </nav>
        <section className="tex-tools" key={index}>
          <h2>{title}</h2>
          <p>{tip}</p>
          <strong>{task}</strong>
          <div className="tex-preview" dangerouslySetInnerHTML={{ __html: target }} />
          <textarea
            aria-label="Practice LaTeX"
            rows="3"
            placeholder="Try it here. Your editor draft stays unchanged."
            value={text}
            onChange={(e) => setAnswers({ ...answers, [index]: e.target.value })}
          />
          {text &&
            (result.message ? (
              <p role="alert">
                Line {result.line}, column {result.column} · {result.message}
              </p>
            ) : (
              <>
                <div className="tex-preview" dangerouslySetInnerHTML={{ __html: result.html }} />
                <small>
                  {text.trim() === example
                    ? '✓ Matches the example.'
                    : 'Valid syntax. Compare your result with the target above.'}
                </small>
              </>
            ))}
          <details>
            <summary>Show one solution</summary>
            <pre>{example}</pre>
          </details>
          {index + 1 < lessons.length && <button onClick={() => setIndex(index + 1)}>Next chapter →</button>}
        </section>
      </article>
    </AppLayout>
  );
}
