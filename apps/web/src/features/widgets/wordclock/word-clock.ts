/**
 * Fuzzy text time in five-minute buckets, e.g. "It's ten past three"
 * or "It's quarter to four". Pure: the card passes the current date.
 */

const HOUR_WORDS = [
  'twelve', 'one', 'two', 'three', 'four', 'five',
  'six', 'seven', 'eight', 'nine', 'ten', 'eleven',
];

const PAST: Record<number, string> = {
  5: 'five past',
  10: 'ten past',
  15: 'quarter past',
  20: 'twenty past',
  25: 'twenty-five past',
  30: 'half past',
};

const TO: Record<number, string> = {
  35: 'twenty-five to',
  40: 'twenty to',
  45: 'quarter to',
  50: 'ten to',
  55: 'five to',
};

function hourWord(hour24: number): string {
  return HOUR_WORDS[hour24 % 12] ?? 'twelve';
}

/** The fuzzy sentence for a local date, capitalised, no trailing period. */
export function fuzzyTime(at: Date): string {
  const bucket = Math.round(at.getMinutes() / 5) * 5;
  if (bucket === 0) return `It's ${hourWord(at.getHours())} o'clock`;
  if (bucket === 60) return `It's ${hourWord(at.getHours() + 1)} o'clock`;
  if (bucket <= 30) return `It's ${PAST[bucket]} ${hourWord(at.getHours())}`;
  return `It's ${TO[bucket]} ${hourWord(at.getHours() + 1)}`;
}
