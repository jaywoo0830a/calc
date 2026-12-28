import katex from 'katex';

// Exact, case-sensitive spellings for common classroom formulas. Do not
// reorder atoms or infer a particular isomer from elemental counts.
const names = {
  H2: 'hydrogen', N2: 'nitrogen', O2: 'oxygen', O3: 'ozone',
  F2: 'fluorine', Cl2: 'chlorine', Br2: 'bromine', I2: 'iodine',
  H2O: 'water', 'H-O-H': 'water', D2O: 'heavy water', H2O2: 'hydrogen peroxide',
  CO: 'carbon monoxide', CO2: 'carbon dioxide', NH3: 'ammonia', N2H4: 'hydrazine',
  NO: 'nitric oxide', NO2: 'nitrogen dioxide', N2O: 'nitrous oxide',
  N2O4: 'dinitrogen tetroxide', N2O5: 'dinitrogen pentoxide',
  SO2: 'sulfur dioxide', SO3: 'sulfur trioxide', H2S: 'hydrogen sulfide',
  SiO2: 'silicon dioxide', CS2: 'carbon disulfide', SF6: 'sulfur hexafluoride',
  PCl3: 'phosphorus trichloride', PCl5: 'phosphorus pentachloride',
  HF: 'hydrogen fluoride', HCl: 'hydrogen chloride', HBr: 'hydrogen bromide',
  HI: 'hydrogen iodide', HCN: 'hydrogen cyanide',
  H2SO4: 'sulfuric acid', H2SO3: 'sulfurous acid', HNO3: 'nitric acid',
  HNO2: 'nitrous acid', H3PO4: 'phosphoric acid', H2CO3: 'carbonic acid',
  HClO: 'hypochlorous acid', HOCl: 'hypochlorous acid', HClO4: 'perchloric acid',
  NaOH: 'sodium hydroxide', KOH: 'potassium hydroxide', LiOH: 'lithium hydroxide',
  'Ca(OH)2': 'calcium hydroxide', 'Mg(OH)2': 'magnesium hydroxide',
  'Ba(OH)2': 'barium hydroxide', 'Al(OH)3': 'aluminum hydroxide',
  NaCl: 'sodium chloride', KCl: 'potassium chloride', LiCl: 'lithium chloride',
  CaCl2: 'calcium chloride', MgCl2: 'magnesium chloride', BaCl2: 'barium chloride',
  AgCl: 'silver chloride', NH4Cl: 'ammonium chloride', NaF: 'sodium fluoride',
  NaBr: 'sodium bromide', KI: 'potassium iodide', AgBr: 'silver bromide',
  NaHCO3: 'sodium bicarbonate', Na2CO3: 'sodium carbonate', CaCO3: 'calcium carbonate',
  MgCO3: 'magnesium carbonate', K2CO3: 'potassium carbonate',
  NaNO3: 'sodium nitrate', KNO3: 'potassium nitrate', AgNO3: 'silver nitrate',
  NH4NO3: 'ammonium nitrate', 'Ca(NO3)2': 'calcium nitrate',
  Na2SO4: 'sodium sulfate', K2SO4: 'potassium sulfate', MgSO4: 'magnesium sulfate',
  CaSO4: 'calcium sulfate', BaSO4: 'barium sulfate', '(NH4)2SO4': 'ammonium sulfate',
  CuSO4: 'copper two sulfate', 'CuSO4·5H2O': 'copper two sulfate pentahydrate',
  NaClO: 'sodium hypochlorite', KMnO4: 'potassium permanganate',
  CaO: 'calcium oxide', MgO: 'magnesium oxide', ZnO: 'zinc oxide',
  Al2O3: 'aluminum oxide', FeO: 'iron two oxide', Fe2O3: 'iron three oxide',
  FeCl2: 'iron two chloride', FeCl3: 'iron three chloride', CuO: 'copper two oxide',
  CH4: 'methane', C2H6: 'ethane', C3H8: 'propane', C2H4: 'ethylene', C2H2: 'acetylene',
  CH3OH: 'methanol', C2H5OH: 'ethanol', CH3CH2OH: 'ethanol', CH3OCH3: 'dimethyl ether',
  CH3COOH: 'acetic acid', CH3CO2H: 'acetic acid', HCOOH: 'formic acid',
  HCHO: 'formaldehyde', CH3CHO: 'acetaldehyde', CH3COCH3: 'acetone',
  'CO(NH2)2': 'urea', CHCl3: 'chloroform', CCl4: 'carbon tetrachloride',
  'H+': 'hydrogen ion', 'H3O+': 'hydronium ion', 'OH-': 'hydroxide ion',
  'NH4+': 'ammonium ion', 'Na+': 'sodium ion', 'K+': 'potassium ion',
  'Ca^2+': 'calcium ion', 'Mg^2+': 'magnesium ion', 'Al^3+': 'aluminum ion',
  'Zn^2+': 'zinc ion', 'Ag+': 'silver ion', 'Cu+': 'copper one ion',
  'Fe^2+': 'iron two ion', 'Fe^3+': 'iron three ion', 'Cu^2+': 'copper two ion',
  'F-': 'fluoride ion', 'Cl-': 'chloride ion', 'Br-': 'bromide ion', 'I-': 'iodide ion',
  'NO3-': 'nitrate ion', 'NO2-': 'nitrite ion', 'CO3^2-': 'carbonate ion',
  'HCO3-': 'bicarbonate ion', 'SO4^2-': 'sulfate ion', 'SO3^2-': 'sulfite ion',
  'PO4^3-': 'phosphate ion', 'CH3COO-': 'acetate ion', 'MnO4-': 'permanganate ion',
  'e-': 'electron',
};

const aqueousAcids = {
  HCl: 'hydrochloric acid', HF: 'hydrofluoric acid', HBr: 'hydrobromic acid',
  HI: 'hydroiodic acid', HCN: 'hydrocyanic acid',
};

const elements = {
  H: 'hydrogen', He: 'helium', Li: 'lithium', Be: 'beryllium', B: 'boron',
  C: 'carbon', N: 'nitrogen', O: 'oxygen', F: 'fluorine', Ne: 'neon',
  Na: 'sodium', Mg: 'magnesium', Al: 'aluminum', Si: 'silicon', P: 'phosphorus',
  S: 'sulfur', Cl: 'chlorine', Ar: 'argon', K: 'potassium', Ca: 'calcium',
  Sc: 'scandium', Ti: 'titanium', V: 'vanadium', Cr: 'chromium', Mn: 'manganese',
  Fe: 'iron', Co: 'cobalt', Ni: 'nickel', Cu: 'copper', Zn: 'zinc',
  Ga: 'gallium', Ge: 'germanium', As: 'arsenic', Se: 'selenium', Br: 'bromine',
  Kr: 'krypton', Rb: 'rubidium', Sr: 'strontium', Y: 'yttrium', Zr: 'zirconium',
  Nb: 'niobium', Mo: 'molybdenum', Tc: 'technetium', Ru: 'ruthenium', Rh: 'rhodium',
  Pd: 'palladium', Ag: 'silver', Cd: 'cadmium', In: 'indium', Sn: 'tin',
  Sb: 'antimony', Te: 'tellurium', I: 'iodine', Xe: 'xenon', Cs: 'cesium',
  Ba: 'barium', La: 'lanthanum', Ce: 'cerium', Pr: 'praseodymium', Nd: 'neodymium',
  Pm: 'promethium', Sm: 'samarium', Eu: 'europium', Gd: 'gadolinium', Tb: 'terbium',
  Dy: 'dysprosium', Ho: 'holmium', Er: 'erbium', Tm: 'thulium', Yb: 'ytterbium',
  Lu: 'lutetium', Hf: 'hafnium', Ta: 'tantalum', W: 'tungsten', Re: 'rhenium',
  Os: 'osmium', Ir: 'iridium', Pt: 'platinum', Au: 'gold', Hg: 'mercury',
  Tl: 'thallium', Pb: 'lead', Bi: 'bismuth', Po: 'polonium', At: 'astatine',
  Rn: 'radon', Fr: 'francium', Ra: 'radium', Ac: 'actinium', Th: 'thorium',
  Pa: 'protactinium', U: 'uranium', Np: 'neptunium', Pu: 'plutonium', Am: 'americium',
  Cm: 'curium', Bk: 'berkelium', Cf: 'californium', Es: 'einsteinium', Fm: 'fermium',
  Md: 'mendelevium', No: 'nobelium', Lr: 'lawrencium', Rf: 'rutherfordium', Db: 'dubnium',
  Sg: 'seaborgium', Bh: 'bohrium', Hs: 'hassium', Mt: 'meitnerium', Ds: 'darmstadtium',
  Rg: 'roentgenium', Cn: 'copernicium', Nh: 'nihonium', Fl: 'flerovium',
  Mc: 'moscovium', Lv: 'livermorium', Ts: 'tennessine', Og: 'oganesson',
};

function normalize(tex) {
  return tex
    .replace(/\\(?:mathrm|text|textrm)\s*(?=\{)/g, '')
    .replace(/\\(?:rightleftharpoons|leftrightarrow)\b|<=>|<->|↔/g, '⇌')
    .replace(/\\(?:longrightarrow|rightarrow|to)\b|->|⟶/g, '→')
    .replace(/\\cdot\b|[⋅*]/g, '·')
    .replace(/\\[,;! ]|[\s{}]/g, '')
    .replace(/_(?=\d)/g, '')
    .replace(/[₀-₉]/g, (digit) => String(digit.charCodeAt(0) - 0x2080))
    .replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]+/g, (digits) => '^' + Array.from(digits, (d) => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(d)).join(''))
    .replace(/⁺/g, '+')
    .replace(/[⁻−]/g, '-')
    .replace(/\^([+-])/g, '$1');
}

// Spell an unlisted chemical formula rather than guessing an isomer.
function spell(formula) {
  const symbols = formula.match(/[A-Z][a-z]?/g);
  if (!symbols?.every((symbol) => Object.hasOwn(elements, symbol))) return null;
  if (!/^(?:(?:[A-Z][a-z]?|\))\d*|\()+(?:(?:\^\d+)?[+-])?$/.test(formula)) return null;
  const words = { '(': 'open parenthesis', ')': 'close parenthesis', '+': 'plus', '-': 'minus', '^': 'charge' };
  return formula.match(/\d+|./g).map((part) => words[part] ?? part.toUpperCase()).join(' ');
}

function species(term) {
  const [, count, formula, phase] = term.match(/^(\d*)(.+?)(?:\((aq|g|l|s)\))?$/) ?? [];
  if (!formula) return null;
  let name = Object.hasOwn(names, formula) ? names[formula] : null;
  if (Object.hasOwn(elements, formula)) name = elements[formula];
  // mhchem also accepts monatomic charges without a caret, e.g. Fe3+.
  if (!name && /^[A-Z][a-z]?\d[+-]$/.test(formula)) {
    name = names[formula.replace(/\d/, '^$&')];
  }
  if (!name) name = spell(formula);
  if (!name) return null;
  if (phase === 'aq' && Object.hasOwn(aqueousAcids, formula)) name = aqueousAcids[formula];
  else if (phase) name = { aq: 'aqueous', g: 'gaseous', l: 'liquid', s: 'solid' }[phase] + ' ' + name;
  return count ? count + ' ' + name : name;
}

const operators = { '→': 'yields', '⇌': 'is in equilibrium with', '+': 'plus' };

// Called only with the argument of an explicit mhchem command.
function readChemicalBody(body) {
  const parts = normalize(body).split(/(→|⇌|\+(?=[A-Z0-9(])(?!\((?:aq|s|l|g)\)))/);
  const words = parts.map((part, i) => i % 2 ? operators[part] : species(part));
  return words.every(Boolean) ? words.join(' ') : null;
}

// Only complete, explicitly marked terms can bypass the math engine.
// Match their braces before normalizing anything, including whitespace.
export function chemicalSpeech(tex) {
  if (!tex.trimStart().startsWith('\\ce')) return null;
  const parts = tex.trim().split(/\s*(\+|→|⇌|\\(?:rightarrow|longrightarrow|to|rightleftharpoons|leftrightarrow))\s*(?=\\ce\s*\{)/);
  const words = [];
  for (const [i, part] of parts.entries()) {
    if (i % 2) {
      words.push(operators[normalize(part)]);
      continue;
    }
    const match = /^\\ce\s*\{((?:[^{}\\]|\\.|\{[^{}]*\})*)\}$/.exec(part);
    const name = match && readChemicalBody(match[1]);
    if (!name) return null;
    words.push(name);
  }
  return words.join(' ');
}

// In mixed math, let KaTeX delimit each argument. Replace only that macro
// in a speech-only rendering, preserving fractions, powers and variables.
export function mixedMathMarkup(tex, displayMode) {
  if (!/\\ce\s*\{/.test(tex)) return null;
  let replaced = false;
  try {
    const markup = katex.renderToString(tex, {
      displayMode,
      output: 'mathml',
      strict: false,
      macros: {
        '\\ce'(context) {
          if (context.future().text !== '{') throw new Error('Expected a braced formula');
          const body = context.consumeArgs(1)[0].reverse().map((token) => token.text).join('');
          const name = readChemicalBody(body);
          if (!name) throw new Error('Unsupported chemical notation');
          replaced = true;
          return '\\mathord{\\text{' + name + '}}';
        },
      },
    });
    // ClearSpeak treats plain mtext as a sentence boundary ("positive"
    // instead of "plus"). Give each named substance one identifier.
    return replaced ? markup.replace(/<mi><mtext>([^<]*)<\/mtext><\/mi>/g, '<mi>$1</mi>') : null;
  } catch {
    // Keep the original MathML when the speech-only conversion fails.
    return null;
  }
}
