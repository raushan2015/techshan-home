/**
 * How far the current day / week / month / year has progressed, as
 * fractions in [0, 1]. Weeks start on Monday. Pure date math over
 * local-time boundaries, so DST days (23/25 h) still span 0 → 1.
 */

export type TimeProgress = {
  day: number;
  week: number;
  month: number;
  year: number;
};

function fraction(start: Date, end: Date, at: Date): number {
  const span = end.getTime() - start.getTime();
  if (span <= 0) return 0;
  const value = (at.getTime() - start.getTime()) / span;
  return Math.min(1, Math.max(0, value));
}

export function timeProgress(at: Date): TimeProgress {
  const year = at.getFullYear();
  const month = at.getMonth();

  const dayStart = new Date(year, month, at.getDate());
  const dayEnd = new Date(year, month, at.getDate() + 1);

  // Monday-start week: JS getDay() is 0=Sunday..6=Saturday.
  const daysSinceMonday = (at.getDay() + 6) % 7;
  const weekStart = new Date(year, month, at.getDate() - daysSinceMonday);
  const weekEnd = new Date(year, month, at.getDate() - daysSinceMonday + 7);

  const monthStart = new Date(year, month, 1);
  const monthEnd = new Date(year, month + 1, 1);

  const yearStart = new Date(year, 0, 1);
  const yearEnd = new Date(year + 1, 0, 1);

  return {
    day: fraction(dayStart, dayEnd, at),
    week: fraction(weekStart, weekEnd, at),
    month: fraction(monthStart, monthEnd, at),
    year: fraction(yearStart, yearEnd, at),
  };
}
