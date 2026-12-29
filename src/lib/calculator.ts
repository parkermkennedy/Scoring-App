export type CalcOp = '+' | '-' | '*' | '/';
export type CalcKey = CalcOp | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | '=' | 'clear' | 'back' | 'sign' | 'percent';

export type CalcState = {
  /** What is on the display: the number being typed, or the latest result. */
  display: string;
  /** The running total waiting for the next number. */
  stored: number | null;
  op: CalcOp | null;
  /** True when the next digit should start a new number rather than extend the display. */
  fresh: boolean;
  /** True once the display holds a number meant for the pending operator, typed or worked out with percent. */
  entered: boolean;
  /** Set after dividing by zero, until the next key press. */
  error: boolean;
};

export const CALC_START: CalcState = { display: '0', stored: null, op: null, fresh: true, entered: false, error: false };

const MAX_DIGITS = 12;

export const OP_SYMBOL: Record<CalcOp, string> = { '+': '+', '-': '−', '*': '×', '/': '÷' };

/** A number as the display shows it, with floating-point noise such as 0.1 + 0.2 trimmed off. */
export function formatNumber(value: number): string {
  if (!Number.isFinite(value)) return 'Error';
  const tidy = Number(value.toPrecision(MAX_DIGITS));
  return Object.is(tidy, -0) ? '0' : String(tidy);
}

function apply(a: number, op: CalcOp, b: number): number {
  switch (op) {
    case '+':
      return a + b;
    case '-':
      return a - b;
    case '*':
      return a * b;
    case '/':
      return a / b;
  }
}

/** The pending part of the sum, e.g. "12 +", shown above the display. */
export function pendingText(state: CalcState): string {
  return state.stored !== null && state.op ? `${formatNumber(state.stored)} ${OP_SYMBOL[state.op]}` : '';
}

/**
 * The calculator works like a pocket calculator: each operator is applied as soon as the
 * next one (or equals) is pressed, left to right, with no operator precedence.
 */
export function pressKey(state: CalcState, key: CalcKey): CalcState {
  // Any key after an error starts over; Clear always does.
  if (key === 'clear') return CALC_START;
  if (state.error) state = CALC_START;

  const current = Number(state.display);

  if (/^[0-9]$/.test(key)) {
    if (state.fresh) return { ...state, display: key, fresh: false, entered: true };
    if (state.display.replace(/[-.]/g, '').length >= MAX_DIGITS) return state;
    return { ...state, display: state.display === '0' ? key : state.display === '-0' ? `-${key}` : state.display + key };
  }

  switch (key) {
    case '.':
      if (state.fresh) return { ...state, display: '0.', fresh: false, entered: true };
      return state.display.includes('.') ? state : { ...state, display: `${state.display}.` };

    case 'back':
      if (state.fresh) return state;
      return { ...state, display: state.display.length > 1 && state.display !== '-0' ? state.display.slice(0, -1).replace(/^-$/, '0') : '0' };

    case 'sign':
      if (current === 0 && !state.display.includes('.')) return state;
      return { ...state, display: state.display.startsWith('-') ? state.display.slice(1) : `-${state.display}` };

    case 'percent':
      return { ...state, display: formatNumber(current / 100), fresh: true, entered: true };

    case '=': {
      if (state.stored === null || !state.op) return { ...state, fresh: true };
      const result = apply(state.stored, state.op, current);
      if (!Number.isFinite(result)) return { ...CALC_START, display: 'Error', error: true };
      return { display: formatNumber(result), stored: null, op: null, fresh: true, entered: false, error: false };
    }

    default: {
      const op = key as CalcOp;
      // Pressing a second operator before typing a number just swaps the operator.
      if (state.stored !== null && state.op && !state.entered) return { ...state, op };
      if (state.stored !== null && state.op) {
        const result = apply(state.stored, state.op, current);
        if (!Number.isFinite(result)) return { ...CALC_START, display: 'Error', error: true };
        return { display: formatNumber(result), stored: result, op, fresh: true, entered: false, error: false };
      }
      return { ...state, stored: current, op, fresh: true, entered: false };
    }
  }
}
