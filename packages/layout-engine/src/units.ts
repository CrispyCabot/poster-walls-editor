export type LengthMode = 'inches' | 'feet-inches';

/** Rounds to 2dp and strips trailing zeros, so 62.0 renders as "62". */
function trim(value: number): string {
  return String(Math.round(value * 100) / 100);
}

export function formatLength(inches: number, mode: LengthMode): string {
  if (mode === 'inches') return `${trim(inches)}"`;

  // Round to display precision BEFORE splitting feet from inches. Splitting
  // first lets a remainder that rounds up to 12 render as "1' 12"" — e.g.
  // 23.999 gives feet=1 and a remainder that rounds to 12, instead of "2'".
  const rounded = Math.round(inches * 100) / 100;
  const feet = Math.floor(rounded / 12);
  const remainder = Math.round((rounded - feet * 12) * 100) / 100;

  if (feet === 0) return `${trim(remainder)}"`;
  if (remainder === 0) return `${feet}'`;
  return `${feet}' ${trim(remainder)}"`;
}

/** Inch fractions a printout can round to: 16 is the nearest 1/16", 1 the nearest whole inch. */
export type InchRounding = 1 | 2 | 4 | 8 | 16;

function gcd(a: number, b: number): number {
  return b === 0 ? a : gcd(b, a % b);
}

function fractionInches(sixteenths: number, rounding: InchRounding): string {
  const whole = Math.floor(sixteenths / rounding);
  const part = sixteenths % rounding;
  if (part === 0) return `${whole}"`;
  const divisor = gcd(part, rounding);
  const fraction = `${part / divisor}/${rounding / divisor}`;
  return whole === 0 ? `${fraction}"` : `${whole} ${fraction}"`;
}

/** Like formatLength, but rounded to the nearest 1/rounding inch and written as a fraction, e.g. 52 7/8". */
export function formatFractionLength(inches: number, mode: LengthMode, rounding: InchRounding = 16): string {
  const steps = Math.round(inches * rounding);
  if (mode === 'inches') return fractionInches(steps, rounding);
  const feet = Math.floor(steps / (12 * rounding));
  const rest = steps - feet * 12 * rounding;
  if (feet === 0) return fractionInches(rest, rounding);
  if (rest === 0) return `${feet}'`;
  return `${feet}' ${fractionInches(rest, rounding)}`;
}

const FEET_INCHES = /^(\d+(?:\.\d+)?)'\s*(\d+(?:\.\d+)?)?"?$/;
const INCHES_ONLY = /^(\d+(?:\.\d+)?)"?$/;

/** Returns inches, or null when the input is not a non-negative length. */
export function parseLength(input: string): number | null {
  const text = input.trim();
  if (text === '') return null;

  const feetMatch = FEET_INCHES.exec(text);
  if (feetMatch) {
    const feet = Number(feetMatch[1]);
    const inches = feetMatch[2] === undefined ? 0 : Number(feetMatch[2]);
    return feet * 12 + inches;
  }

  const inchMatch = INCHES_ONLY.exec(text);
  if (inchMatch) return Number(inchMatch[1]);

  return null;
}
