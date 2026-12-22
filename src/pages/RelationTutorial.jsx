import { Link, useParams } from 'react-router-dom';
import AppLayout from '../components/AppLayout.jsx';

const home = '/relation/tutorial';
const lessons = [
  {
    slug: 'basics', title: 'Basics',
    question: 'How do you enter a formula and read the graphs?',
    formula: '3*A + 2', input: 'A', output: 'B', domain: '−2 to 2', start: '1', change: '+10%',
    content: <Basics />,
  },
  {
    slug: 'math', title: 'Math',
    question: 'Why does a straight-line estimate miss the value of a curve?',
    formula: 'k*A^2', input: 'A', output: 'B', domain: '−2 to 2', start: '1', change: '+10%',
    extra: 'Under Fixed inputs, set k to 2.',
    content: <MathExample />,
  },
  {
    slug: 'economics', title: 'Economics',
    question: 'Can revenue rise even when fewer units sell?',
    formula: '120 - 4*P', input: 'P', output: 'Q', domain: '0 to 25', start: '10', change: '+10%',
    extra: 'P is the price in dollars per unit. Q is the number of units sold per day in this simplified demand model.',
    content: <Economics />,
  },
  {
    slug: 'physics', title: 'Physics',
    question: 'Which changes kinetic energy more, doubling mass or doubling speed?',
    formula: '0.5*m*v^2', input: 'v', output: 'E', domain: '0 to 20', start: '10', change: '×2',
    extra: 'Set mass m to 2 under Fixed inputs. Use kilograms for mass and enter m/s and J in the two Units fields.',
    content: <Physics />,
  },
  {
    slug: 'chemistry', title: 'Chemistry',
    question: 'What happens to pH when hydrogen ion activity increases tenfold?',
    formula: '-log10(aH)', input: 'aH', output: 'pH', domain: '0.001 to 0.101', start: '0.001', change: '×10',
    extra: 'Read the difference ΔpH in the Actual card. Leave both Units fields blank. The activity aH is dimensionless and must be positive.',
    content: <Chemistry />,
  },
];

export default function RelationTutorial() {
  const { topic } = useParams();
  const index = lessons.findIndex(item => item.slug === topic);
  const lesson = lessons[index];
  const next = lessons[index + 1];
  return (
    <AppLayout className="relation" key={topic || 'index'}>
      <article className="relation__tutorial" lang="en">
        <header>
          <Link className="relation__help" to="/relation">← Back to the analyzer</Link>
          <h1 className="relation__title">{lesson ? lesson.title : 'Relation Analyzer tutorials'}</h1>
          <p>{lesson ? lesson.question : 'Start with the basics or choose a question to explore. Your current formula stays in the analyzer while you read.'}</p>
        </header>
        {lesson ? <>
          <Link className="relation__help" to={home}>All tutorials</Link>
          <section className="relation__panel">
            <h2>Set up the analyzer</h2>
            <p>Under <strong>Variables</strong>, enter <code>{lesson.input}</code> on the left and <code>{lesson.output}</code> on the right. Type only the right-hand side in the formula field.</p>
            <pre><code>{lesson.formula}</code></pre>
            {lesson.extra && <p>{lesson.extra}</p>}
            <p>Set <strong>Domain</strong> to {lesson.domain}. Move the slider to <strong>{lesson.input} = {lesson.start}</strong> and select <strong>{lesson.change}</strong> under <strong>What if</strong>.</p>
          </section>
          {lesson.content}
          <nav className="relation__lesson-nav" aria-label="Tutorial navigation">
            <Link className="relation__help" to="/relation">Return to the analyzer</Link>
            {next ? <Link className="relation__help" to={home + '/' + next.slug}>Next · {next.title} →</Link>
              : <Link className="relation__help" to={home}>All tutorials →</Link>}
          </nav>
        </> : (
          <nav className="relation__lessons" aria-label="Tutorial topics">
            {lessons.map(({slug, title, question}, i) => (
              <Link className="relation__panel" key={slug} to={home + '/' + slug}>
                <span className="relation__section">0{i + 1}</span>
                <span><strong>{title}</strong><br />{question}</span>
                <span aria-hidden="true">→</span>
              </Link>
            ))}
          </nav>
        )}
      </article>
    </AppLayout>
  );
}

function Basics() {
  return <>
    <section className="relation__panel">
      <h2>Read the results</h2>
      <dl>
        <dt>B(A) = 5</dt><dd>Substitute 1 for A to get 3 × 1 + 2 = 5.</dd>
        <dt>dB/dA = 3</dt><dd>Each extra unit of A adds 3 to B. The function graph is a straight line and the slope graph is horizontal.</dd>
        <dt>Elasticity ε = 0.6</dt><dd>At A = 1, increasing A by 1% raises B by 0.6%.</dd>
        <dt>Curvature = 0</dt><dd>This card shows the second derivative. Here the slope never changes.</dd>
      </dl>
      <p>With +10% selected, A increases from 1 to 1.1 and B rises from 5 to 5.3. The difference ΔB is 0.3 and the relative change is 6%. The actual and estimated values agree because the slope is constant.</p>
    </section>
    <details className="relation__panel">
      <summary>Formula syntax and units</summary>
      <p>Names are case-sensitive. Use <code>*</code> for multiplication, <code>/</code> for division and <code>^</code> for powers. Group terms with parentheses, as in <code>1/(A+1)</code>.</p>
      <p>Use <code>sqrt(A)</code> for square roots, <code>log(A)</code> for natural logarithms and <code>log10(A)</code> for base-10 logarithms.</p>
      <p>Any extra variable, such as k in <code>k*A</code>, appears under Fixed inputs. Units are optional. Enter the input unit first, then the output unit. Changing units does not convert the numbers in your formula.</p>
    </details>
    <details className="relation__panel">
      <summary>Why is a result missing or shown as a dash?</summary>
      <p>Check variable names and parentheses. Logarithms require positive inputs and denominators cannot be zero. A gap in the domain may prevent the analyzer from showing monotonic intervals.</p>
      <p>Relative change and elasticity are undefined when the initial output is zero. Move the slider to a point where the output is nonzero.</p>
    </details>
  </>;
}

function MathExample() {
  return <section className="relation__panel">
    <h2>Compare a curve with its tangent</h2>
    <p>At A = 1, B = 2 and the slope is 4. A 10% increase moves A to 1.1.</p>
    <div className="relation__grid">
      <div className="relation__card"><strong>Actual</strong><span className="relation__card-value">2.42 (+21%)</span><span>2 × 1.1²</span></div>
      <div className="relation__card"><strong>Linear estimate</strong><span className="relation__card-value">2.4 (+20%)</span><span>2 + 4 × 0.1</span></div>
    </div>
    <p>The estimate uses the initial slope for the whole interval. The curve gets steeper, so the estimate falls short by 0.02.</p>
    <details>
      <summary>Where does the curve reach its minimum?</summary>
      <p>Move the slider through A = 0. The slope changes from negative to positive there, and B reaches its minimum of 0. The elasticity card shows a dash because B is zero.</p>
    </details>
  </section>;
}

function Economics() {
  return <section className="relation__panel">
    <h2>Compare demand and revenue</h2>
    <p>At $10, the model predicts 80 units sold per day. The slope is −4 units per dollar and the signed price elasticity is −0.5. A 10% price increase reduces quantity by 5% in this linear model.</p>
    <dl>
      <dt>Before</dt><dd>$10 × 80 units = $800 per day</dd>
      <dt>After</dt><dd>$11 × 76 units = $836 per day</dd>
    </dl>
    <p>Daily revenue rises by $36, or 4.5%. The higher price more than offsets the drop in sales.</p>
    <details>
      <summary>Which price maximizes revenue in this model?</summary>
      <p>Keep P as the input, change the output to R and enter <code>P*(120 - 4*P)</code>. Check the maximum under Monotonic intervals. At $15, the model predicts 60 units sold and $900 in daily revenue. Costs are outside this model.</p>
    </details>
  </section>;
}

function Physics() {
  return <section className="relation__panel">
    <h2>Compare mass and speed</h2>
    <p>A 2 kg object moving at 10 m/s has 100 J of kinetic energy. Read the last column of the <strong>Sensitivity</strong> table. Each row doubles one variable while holding the other constant.</p>
    <dl>
      <dt>Double the speed</dt><dd>At 20 m/s, the energy is 400 J, four times the original value.</dd>
      <dt>Double the mass</dt><dd>At 4 kg and the original 10 m/s, the energy is 200 J, twice the original value.</dd>
    </dl>
    <details>
      <summary>Can you double speed and keep energy constant?</summary>
      <p>Yes. The <strong>Scaling law</strong> shows that energy varies with m × v². Doubling speed multiplies v² by four, so divide the mass by four. At 0.5 kg and 20 m/s the energy is again 100 J.</p>
    </details>
  </section>;
}

function Chemistry() {
  return <section className="relation__panel">
    <h2>Read the change on a logarithmic scale</h2>
    <dl>
      <dt>Before</dt><dd>−log₁₀(0.001) = 3</dd>
      <dt>After</dt><dd>−log₁₀(0.01) = 2</dd>
    </dl>
    <p>The activity rises by a factor of ten, so its base-10 logarithm increases by one. The minus sign in the formula makes pH fall by one unit. The actual change is <strong>ΔpH = −1</strong>.</p>
    <details>
      <summary>What if the activity only doubles?</summary>
      <p>Select ×2 at the same starting point. The pH falls to about 2.699, a change of −log₁₀(2) ≈ −0.301. The same change applies whenever a positive activity doubles.</p>
    </details>
  </section>;
}
