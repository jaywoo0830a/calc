const basic = [
  ['clear', 'AC', 'Clear calculation'],
  ['ce', 'CE', 'Clear entry'],
  ['backspace', '⌫', 'Backspace'],
  ['operator', '÷', 'Divide', 'div'],
  ['digit', '7'],
  ['digit', '8'],
  ['digit', '9'],
  ['operator', '×', 'Multiply', 'mul'],
  ['digit', '4'],
  ['digit', '5'],
  ['digit', '6'],
  ['operator', '−', 'Subtract', 'sub'],
  ['digit', '1'],
  ['digit', '2'],
  ['digit', '3'],
  ['operator', '+', 'Add', 'add'],
  ['negate', '±', 'Change sign'],
  ['digit', '0'],
  ['decimal', '.', 'Decimal point'],
  ['equals', '=', 'Calculate'],
];
const shortcuts = [
  ['percent', '%', 'Percent · relative to the first value for + and −'],
  ['ans', 'Ans', 'Recall last answer'],
  ['temp', '→T', 'Store temporary value', 'store'],
  ['temp', 'T', 'Recall temporary value', 'recall'],
];
const science = [
  ['sin', 'sin'],
  ['cos', 'cos'],
  ['tan', 'tan'],
  ['log', 'log'],
  ['ln', 'ln'],
  ['sqrt', '√'],
  ['square', 'x²'],
  ['cube', 'x³'],
  ['pow', 'xʸ'],
  ['10x', '10ˣ'],
  ['ex', 'eˣ'],
  ['factorial', 'n!'],
  ['inv', '1/x'],
  ['abs', '|x|'],
  ['pi', 'π'],
  ['e', 'e'],
  ['toggleInv', 'INV'],
  ['cbrt', '∛'],
  ['log2', 'log₂'],
  ['mod', 'mod'],
  ['clear', 'MC'],
  ['recall', 'MR'],
  ['add', 'M+'],
  ['sub', 'M−'],
];
const inverse = {
  sin: ['asin', 'sin⁻¹'],
  cos: ['acos', 'cos⁻¹'],
  tan: ['atan', 'tan⁻¹'],
  log: ['10x', '10ˣ'],
  ln: ['ex', 'eˣ'],
};
export default function Keypad({ onAction, sciMode, invMode, calc }) {
  return (
    <>
      <div className="calculator__shortcuts" role="group" aria-label="Percentage and saved values">
        {shortcuts.map(([action, label, title, value]) => (
          <button
            key={label}
            title={title}
            disabled={
              (action === 'ans' && calc.ans == null) ||
              (action === 'temp' && value === 'recall' && calc.temp == null)
            }
            onClick={() => onAction(action, value ?? label)}
          >
            {label}
          </button>
        ))}
      </div>
      <div className="calculator__keypad-area">
        {sciMode && (
          <div className="calculator__keypad calculator__keypad--eng">
            {science.map(([key, label], i) => {
              const [value, text] = (invMode && inverse[key]) || [key, label];
              const action =
                i >= 20
                  ? 'mem'
                  : key === 'toggleInv'
                    ? 'toggleInv'
                    : ['pow', 'mod'].includes(key)
                      ? 'operator'
                      : ['pi', 'e'].includes(key)
                        ? 'const'
                        : 'unary';
              return (
                <button
                  key={key}
                  className="calculator__btn calculator__btn--sci"
                  disabled={action === 'mem' && ['clear', 'recall'].includes(value) && calc.mem == null}
                  aria-pressed={action === 'toggleInv' ? invMode : undefined}
                  onClick={() => onAction(action, value)}
                >
                  {text}
                </button>
              );
            })}
          </div>
        )}
        <div className="calculator__keypad calculator__keypad--basic">
          {basic.map(([action, label, title, value]) => {
            const kind =
              action === 'operator'
                ? 'op'
                : action === 'equals'
                  ? 'eq'
                  : ['digit', 'decimal'].includes(action)
                    ? 'num'
                    : 'func';
            return (
              <button
                key={label}
                title={title}
                className={'calculator__btn calculator__btn--' + kind}
                onClick={() => onAction(action, value ?? label)}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
