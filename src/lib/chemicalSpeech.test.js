import test from 'node:test';
import assert from 'node:assert/strict';
import { chemicalSpeech } from '../viewer/chemicalSpeech.js';

test('common molecules use English names across KaTeX input styles', () => {
  for (const formula of ['\\ce{H2O}', 'H_2O', 'H_{2}O', 'H₂O', 'H2O', '\\mathrm{H_2O}', '\\text{H}_{2}\\text{O}']) {
    assert.equal(chemicalSpeech(formula), 'water', formula);
  }
  assert.equal(chemicalSpeech('\\ce{CO2}'), 'carbon dioxide');
  assert.equal(chemicalSpeech('\\ce{CO}'), 'carbon monoxide');
  assert.equal(chemicalSpeech('\\ce{Co}'), 'cobalt');
  assert.equal(chemicalSpeech('Ca(OH)_2'), 'calcium hydroxide');
  assert.equal(chemicalSpeech('\\ce{CuSO4 * 5H2O}'), 'copper two sulfate pentahydrate');
});

test('distinguishes ionic charges, phase labels and reaction operators', () => {
  const examples = [
    ['\\ce{Na+ + Cl- -> NaCl}', 'sodium ion plus chloride ion yields sodium chloride'],
    ['\\ce{SO4^2-}', 'sulfate ion'],
    ['\\mathrm{SO}_{4}^{2-}', 'sulfate ion'],
    ['SO₄²⁻', 'sulfate ion'],
    ['\\ce{Fe3+}', 'iron three ion'],
    ['\\ce{HCl(g)}', 'gaseous hydrogen chloride'],
    ['\\ce{HCl(aq)}', 'hydrochloric acid'],
    ['\\ce{2 H2(g) + O2(g) -> 2 H2O(l)}', '2 gaseous hydrogen plus gaseous oxygen yields 2 liquid water'],
    ['2H_2 + O_2 \\rightarrow 2H_2O', '2 hydrogen plus oxygen yields 2 water'],
    ['\\ce{CO2} + \\ce{H2O} \\rightleftharpoons \\ce{H2CO3}', 'carbon dioxide plus water is in equilibrium with carbonic acid'],
  ];
  for (const [tex, spoken] of examples) assert.equal(chemicalSpeech(tex), spoken, tex);
});

test('does not guess a specific isomer from a molecular formula', () => {
  assert.equal(chemicalSpeech('\\ce{C2H6O}'), 'C 2 H 6 O');
  assert.equal(chemicalSpeech('C_6H_{12}O_6'), 'C 6 H 12 O 6');
  assert.equal(chemicalSpeech('\\ce{CH3CH2OH}'), 'ethanol');
  assert.equal(chemicalSpeech('\\ce{CH3OCH3}'), 'dimethyl ether');
});

test('leaves variables, powers, unsupported notation and mixed math to ClearSpeak', () => {
  for (const tex of ['H', 'C', 'K', 'H^2', 'P_1V_1', 'x^2+y^2=z^2', 'H_2O + x', '\\frac{H}{O}', '\\ce{Xx2}', '']) {
    assert.equal(chemicalSpeech(tex), null, tex);
  }
});
