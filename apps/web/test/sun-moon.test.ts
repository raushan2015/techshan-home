import { describe, expect, it } from 'vitest';
import { moonPhase, sunTimesForDate } from '../src/features/widgets/sunmoon/sun-moon';

const TOKYO = { latitude: 35.6762, longitude: 139.6503 };

function minutesBetween(a: Date, b: Date): number {
  return Math.abs(a.getTime() - b.getTime()) / 60_000;
}

describe('sunTimesForDate', () => {
  it('matches Tokyo almanac times for 2025-01-01 within a few minutes', () => {
    // Almanac (JST): sunrise 06:50, sunset 16:38 on 2025-01-01.
    const { sunrise, sunset } = sunTimesForDate(TOKYO.latitude, TOKYO.longitude, 2025, 1, 1);
    expect(sunrise).not.toBeNull();
    expect(sunset).not.toBeNull();
    expect(minutesBetween(sunrise!, new Date('2024-12-31T21:50:00Z'))).toBeLessThanOrEqual(7);
    expect(minutesBetween(sunset!, new Date('2025-01-01T07:38:00Z'))).toBeLessThanOrEqual(7);
    expect(sunset!.getTime()).toBeGreaterThan(sunrise!.getTime());
  });

  it('puts equator equinox sunrise and sunset near 06:00 / 18:00 UTC', () => {
    const { sunrise, sunset } = sunTimesForDate(0, 0, 2025, 3, 20);
    expect(sunrise).not.toBeNull();
    expect(sunset).not.toBeNull();
    const riseMinutes = sunrise!.getUTCHours() * 60 + sunrise!.getUTCMinutes();
    const setMinutes = sunset!.getUTCHours() * 60 + sunset!.getUTCMinutes();
    expect(riseMinutes).toBeGreaterThanOrEqual(5 * 60 + 50);
    expect(riseMinutes).toBeLessThanOrEqual(6 * 60 + 25);
    expect(setMinutes).toBeGreaterThanOrEqual(17 * 60 + 55);
    expect(setMinutes).toBeLessThanOrEqual(18 * 60 + 30);
  });

  it('gives a longer day in summer than winter at Tokyo latitude', () => {
    const summer = sunTimesForDate(TOKYO.latitude, TOKYO.longitude, 2025, 6, 21);
    const winter = sunTimesForDate(TOKYO.latitude, TOKYO.longitude, 2025, 12, 21);
    const summerLength = summer.sunset!.getTime() - summer.sunrise!.getTime();
    const winterLength = winter.sunset!.getTime() - winter.sunrise!.getTime();
    expect(summerLength).toBeGreaterThan(winterLength + 3 * 3_600_000);
  });
});

describe('moonPhase', () => {
  it('is essentially fully lit at the January 2025 full moon', () => {
    // Full moon: 2025-01-13 22:27 UTC.
    const phase = moonPhase(new Date('2025-01-13T22:27:00Z'));
    expect(phase.illumination).toBeGreaterThan(0.97);
    expect(phase.name).toBe('Full Moon');
  });

  it('is essentially dark at the January 2025 new moon', () => {
    // New moon: 2025-01-29 12:36 UTC.
    const phase = moonPhase(new Date('2025-01-29T12:36:00Z'));
    expect(phase.illumination).toBeLessThan(0.04);
    expect(phase.name).toBe('New Moon');
  });

  it('names the first quarter and gives it roughly half light', () => {
    // First quarter: 2025-01-06 (evening UTC).
    const phase = moonPhase(new Date('2025-01-06T23:56:00Z'));
    expect(phase.name).toBe('First Quarter');
    expect(phase.illumination).toBeGreaterThan(0.4);
    expect(phase.illumination).toBeLessThan(0.65);
  });

  it('wraps ages into one synodic month', () => {
    const phase = moonPhase(new Date('2026-11-29T05:00:00Z'));
    expect(phase.ageDays).toBeGreaterThanOrEqual(0);
    expect(phase.ageDays).toBeLessThan(29.54);
    expect(phase.illumination).toBeGreaterThanOrEqual(0);
    expect(phase.illumination).toBeLessThanOrEqual(1);
  });
});
