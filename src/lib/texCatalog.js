const CHEATSHEET = [
  {
    title: 'Polynomials',
    items: [
      { cmd: String.raw`x^2`, desc: 'superscript' },
      { cmd: String.raw`x_{n}`, desc: 'subscript' },
      { cmd: String.raw`x^{2n+1}`, desc: 'multi-digit exponent' },
      { cmd: String.raw`\frac{a}{b}`, desc: 'fraction' },
      { cmd: String.raw`\frac{ax^2+bx+c}{x-1}`, desc: 'polynomial fraction' },
      { cmd: String.raw`a_1 + a_2 + \cdots + a_n`, desc: 'sequence (cdots)' },
      { cmd: String.raw`\sqrt{x}`, desc: 'square root' },
      { cmd: String.raw`\sqrt[n]{x}`, desc: 'nth root' },
    ],
  },
  {
    title: 'Exponents',
    items: [
      { cmd: String.raw`e^{i\pi}`, desc: "Euler's identity" },
      { cmd: String.raw`10^{-3}`, desc: 'negative exponent' },
      { cmd: String.raw`x^{1/2}`, desc: 'fractional exponent' },
      { cmd: String.raw`a^{b^c}`, desc: 'nested exponent' },
      { cmd: String.raw`\exp(x)`, desc: 'exp function' },
      { cmd: String.raw`2^{10} = 1024`, desc: 'example' },
    ],
  },
  {
    title: 'Logarithms',
    items: [
      { cmd: String.raw`\log x`, desc: 'log' },
      { cmd: String.raw`\ln x`, desc: 'natural log' },
      { cmd: String.raw`\log_2 x`, desc: 'base-2 log' },
      { cmd: String.raw`\log_{10} x`, desc: 'base-10 log' },
      { cmd: String.raw`\log_a b^c`, desc: 'base + argument' },
      { cmd: String.raw`\ln(e) = 1`, desc: 'identity' },
    ],
  },
  {
    title: 'Parentheses',
    items: [
      { cmd: String.raw`(x+1)`, desc: 'parentheses' },
      { cmd: String.raw`\left( \frac{a}{b} \right)`, desc: 'auto-size' },
      { cmd: String.raw`[0, 1]`, desc: 'brackets' },
      { cmd: String.raw`\{ x \mid x > 0 \}`, desc: 'set braces' },
      { cmd: String.raw`\left| x \right|`, desc: 'absolute value' },
      { cmd: String.raw`\langle x \rangle`, desc: 'angle brackets' },
      { cmd: String.raw`\lfloor x \rfloor`, desc: 'floor' },
      { cmd: String.raw`\lceil x \rceil`, desc: 'ceiling' },
    ],
  },
  {
    title: 'Trig',
    items: [
      { cmd: String.raw`\sin x`, desc: 'sine' },
      { cmd: String.raw`\cos^2 x + \sin^2 x = 1`, desc: 'Pythagorean' },
      { cmd: String.raw`\tan \theta`, desc: 'tangent' },
      { cmd: String.raw`\sec x \quad \csc x \quad \cot x`, desc: 'reciprocals' },
      { cmd: String.raw`\arcsin x`, desc: 'inverse sine' },
      { cmd: String.raw`\sin^{-1} x`, desc: 'inverse (alt.)' },
      { cmd: String.raw`\sin(2x) = 2\sin x \cos x`, desc: 'double angle' },
    ],
  },
  {
    title: 'Derivatives',
    items: [
      { cmd: "f'(x)", desc: 'first derivative' },
      { cmd: "f''(x)", desc: 'second derivative' },
      { cmd: String.raw`\frac{dy}{dx}`, desc: 'Leibniz notation' },
      { cmd: String.raw`\frac{d}{dx} x^2 = 2x`, desc: 'power rule' },
      { cmd: String.raw`\frac{\partial f}{\partial x}`, desc: 'partial derivative' },
      { cmd: String.raw`\lim_{x \to 0} \frac{\sin x}{x}`, desc: 'limit' },
      { cmd: String.raw`\nabla f`, desc: 'gradient' },
    ],
  },
  {
    title: 'Integrals',
    items: [
      { cmd: String.raw`\int f(x) \, dx`, desc: 'indefinite' },
      { cmd: String.raw`\int_{a}^{b} f(x) \, dx`, desc: 'definite' },
      { cmd: String.raw`\int_0^{\infty} e^{-x} \, dx`, desc: 'improper' },
      { cmd: String.raw`\iint_R f \, dA`, desc: 'double integral' },
      { cmd: String.raw`\oint_C f \, dz`, desc: 'contour integral' },
      { cmd: String.raw`\sum_{n=1}^{\infty} \frac{1}{n^2}`, desc: 'series sum' },
    ],
  },
];

const groups = {
  'Greek letters':
    'alpha beta gamma delta epsilon varepsilon zeta eta theta vartheta iota kappa lambda mu nu xi pi rho sigma tau upsilon phi varphi chi psi omega Gamma Delta Theta Lambda Xi Pi Sigma Upsilon Phi Psi Omega',
  Operators:
    'pm mp times div cdot circ ast star bullet oplus otimes cap cup sum prod int partial nabla infty',
  Relations: 'leq geq neq equiv sim simeq approx cong propto ll gg perp parallel',
  Arrows:
    'to leftarrow rightarrow leftrightarrow Rightarrow Leftarrow Leftrightarrow mapsto uparrow downarrow',
  Sets: 'in notin ni subset subseteq supset supseteq emptyset setminus bigcup bigcap',
  Logic: 'forall exists nexists neg land lor implies iff therefore because top bot',
};
const extra = {
  Basic: [
    ['\\dfrac{a}{b}', 'display fraction'],
    ['\\tfrac{a}{b}', 'inline fraction'],
    ['\\binom{n}{k}', 'binomial'],
    ['\\infty', 'infinity'],
  ],
  'Linear algebra': [
    ['\\vec{v}', 'vector'],
    ['\\mathbf{A}', 'bold matrix'],
    ['\\det A', 'determinant'],
    ['\\lVert x\\rVert', 'norm'],
    ['A^{\\mathsf{T}}', 'transpose'],
  ],
  Statistics: [
    ['\\bar{x}', 'mean'],
    ['\\operatorname{Var}(X)', 'variance'],
    ['\\mathbb{E}[X]', 'expectation'],
    ['P(A\\mid B)', 'conditional probability'],
  ],
  Accents: ['hat', 'bar', 'tilde', 'vec', 'dot', 'ddot', 'overline', 'underline', 'widehat'].map((name) => [
    '\\' + name + '{x}',
    name,
  ]),
  Environments: [
    ['\\begin{bmatrix}a&b\\\\c&d\\end{bmatrix}', 'matrix'],
    ['\\begin{aligned}a&=b+c\\\\&=d\\end{aligned}', 'aligned equations'],
    ['\\begin{cases}x&x\\ge0\\\\-x&x<0\\end{cases}', 'piecewise function'],
  ],
  Chemistry: [
    ['\\ce{H2O}', 'water'],
    ['\\ce{CO2}', 'carbon dioxide'],
    ['\\ce{Na+ + Cl- -> NaCl}', 'reaction'],
    ['\\ce{SO4^2-}', 'ion'],
  ],
  Typography: [
    ['\\text{if }', 'text'],
    ['\\mathrm{abc}', 'roman'],
    ['\\mathbb{R}', 'real numbers'],
    ['\\mathcal{F}', 'calligraphic'],
    ['\\textcolor{blue}{x}', 'color'],
    ['\\Large x', 'size'],
    ['a\\quad b', 'spacing'],
  ],
};
export const catalog = [
  ...Object.entries(extra).map(([title, items]) => ({
    title,
    items: items.map(([cmd, desc]) => ({ cmd, desc })),
  })),
  ...Object.entries(groups).map(([title, names]) => ({
    title,
    items: names.split(' ').map((desc) => ({ cmd: '\\' + desc, desc })),
  })),
  ...CHEATSHEET,
].flatMap(({ title, items }) => items.map((item) => ({ ...item, group: title })));

export const templates = {
  '\\frac': '\\frac{#{a}}{#{b}}',
  '\\dfrac': '\\dfrac{#{a}}{#{b}}',
  '\\tfrac': '\\tfrac{#{a}}{#{b}}',
  '\\sqrt': '\\sqrt{#{x}}',
  '\\binom': '\\binom{#{n}}{#{k}}',
  '\\ce': '\\ce{#{H2O}}',
  '\\sum': '\\sum_{#{i=1}}^{#{n}} #{x}',
  '\\int': '\\int_{#{a}}^{#{b}} #{f(x)}\\,dx',
  '\\lim': '\\lim_{#{x}\\to #{0}} #{f(x)}',
  '\\text': '\\text{#{text}}',
};
