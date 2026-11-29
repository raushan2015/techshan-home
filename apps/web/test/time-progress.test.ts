import { describe, expect, it } from 'vitest';
import { timeProgress } from '../src/features/widgets/timeprogress/progress';

describe('timeProgress', () => {
  it('is halfway through the day at local noon', () => {
    const progress = timeProgress(new Date(2026, 10, 29, 12, 0, 0));
    expect(progress.day).toBeCloseTo(0.5, 3);
  });

  it('starts the day, month and year at zero at New Year midnight', () => {
    const progress = timeProgress(new Date(2026, 0, 1, 0, 0, 0));
    expect(progress.day).toBe(0);
    expect(progress.month).toBe(0);
    expect(progress.year).toBe(0);
    // 2026-01-01 is a Thursday: three full days of the Monday-start
    // week have elapsed.
    expect(progress.week).toBeCloseTo(3 / 7, 3);
  });

  it('computes week progress from Monday', () => {
    // 2026-11-29 is a Sunday: 6.5 of 7 days from Monday 2026-11-23.
    const progress = timeProgress(new Date(2026, 10, 29, 12, 0, 0));
    expect(progress.week).toBeCloseTo(6.5 / 7, 3);
    // Monday midnight starts a fresh week.
    expect(timeProgress(new Date(2026, 10, 23, 0, 0, 0)).week).toBe(0);
  });

  it('computes month and year fractions', () => {
    const progress = timeProgress(new Date(2026, 10, 29, 12, 0, 0));
    // November has 30 days; 28.5 have elapsed.
    expect(progress.month).toBeCloseTo(28.5 / 30, 3);
    // 2026 is not a leap year; Nov 29 is its 333rd day.
    expect(progress.year).toBeCloseTo(332.5 / 365, 2);
  });

  it('stays within [0, 1] at the end of the day', () => {
    const progress = timeProgress(new Date(2026, 10, 29, 23, 59, 59));
    expect(progress.day).toBeGreaterThan(0.99);
    expect(progress.day).toBeLessThanOrEqual(1);
  });
});
