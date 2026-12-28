import test from 'node:test';
import assert from 'node:assert/strict';
import { chemicalSpeech, mixedMathMarkup } from '../viewer/chemicalSpeech.js';

test('unmarked expressions always follow math rules, even exact dictionary matches', () => {
  for (const tex of [
    'CO', 'C O', 'C\\,O', 'C', 'H', 'NaCl', 'H2O', 'H_2O', 'H_{2}O', 'H₂O', 'CO_2', 'Ca(OH)_2',
    '\\mathrm{H_2O}', '\\text{H}_{2}\\text{O}', 'SO₄²⁻', 'C_6H_{12}O_6', '2H_2 + O_2 \\rightarrow 2H_2O',
    'P_1V_1', 'x^2 + y^2 = z^2', '\\frac{H}{O}', '\\ceiling{CO}', '\\\\ce{CO}', '\\verb|\\ce{CO}|', '',
  ]) {
    assert.equal(chemicalSpeech(tex), null, tex);
    assert.equal(mixedMathMarkup(tex), null, tex);
  }
});

test('only explicit mhchem arguments get English names', () => {
  for (const formula of ['H2O', 'H_2O', 'H_{2}O', 'H₂O']) {
    assert.equal(chemicalSpeech('\\ce{' + formula + '}'), 'water');
  }
  assert.equal(chemicalSpeech('  \\ce {CO2}  '), 'carbon dioxide');
  assert.equal(chemicalSpeech('\\ce{CO}'), 'carbon monoxide');
  assert.equal(chemicalSpeech('\\ce{Co}'), 'cobalt');
  assert.equal(chemicalSpeech('\\ce{Ca(OH)2}'), 'calcium hydroxide');
  assert.equal(chemicalSpeech('\\ce{CuSO4 * 5H2O}'), 'copper two sulfate pentahydrate');
  assert.equal(chemicalSpeech('\\ce{Xx2}'), null);
  assert.equal(chemicalSpeech('\\ce{CO'), null);
});

test('distinguishes ionic charges, phase labels and reaction operators', () => {
  const examples = [
    ['\\ce{Na+ + Cl- -> NaCl}', 'sodium ion plus chloride ion yields sodium chloride'],
    ['\\ce{SO4^2-}', 'sulfate ion'],
    ['\\ce{SO4^{2-}}', 'sulfate ion'],
    ['\\ce{Fe3+}', 'iron three ion'],
    ['\\ce{HCl(g)}', 'gaseous hydrogen chloride'],
    ['\\ce{HCl(aq)}', 'hydrochloric acid'],
    ['\\ce{2 H2(g) + O2(g) -> 2 H2O(l)}', '2 gaseous hydrogen plus gaseous oxygen yields 2 liquid water'],
    ['\\ce{CO2} + \\ce{H2O} \\rightleftharpoons \\ce{H2CO3}', 'carbon dioxide plus water is in equilibrium with carbonic acid'],
  ];
  for (const [tex, spoken] of examples) assert.equal(chemicalSpeech(tex), spoken, tex);
});

test('does not guess a specific isomer from a molecular formula', () => {
  assert.equal(chemicalSpeech('\\ce{C2H6O}'), 'C 2 H 6 O');
  assert.equal(chemicalSpeech('\\ce{C6H12O6}'), 'C 6 H 12 O 6');
  assert.equal(chemicalSpeech('\\ce{CH3CH2OH}'), 'ethanol');
  assert.equal(chemicalSpeech('\\ce{CH3OCH3}'), 'dimethyl ether');
});

test('mixed expressions preserve math structure and never merge adjacent symbols into a name', () => {
  for (const tex of ['CO + \\ce{CO}', '\\ce{CO} + CO', '\\ce{C}O', '\\ce{C}\\ce{O}', '\\ce{H2O} + x']) {
    assert.equal(chemicalSpeech(tex), null, tex);
  }
  assert.match(mixedMathMarkup('\\ce{CO} + CO'), /<mi>carbon\smonoxide<\/mi><mo>\+<\/mo><mi>C<\/mi><mi>O<\/mi>/);
  assert.match(mixedMathMarkup('\\frac{\\ce{H2O}}{x^2}'), /<mfrac><mi>water<\/mi><msup>/);
  assert.doesNotMatch(mixedMathMarkup('\\ce{C}O'), /monoxide/);
  assert.equal(mixedMathMarkup('x + \\ce{Xx2}'), null);
});
