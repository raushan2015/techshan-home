import { describe, expect, it } from 'vitest';
import { fuzzyTime } from '../src/features/widgets/wordclock/word-clock';

function at(hours: number, minutes: number): Date {
  return new Date(2026, 10, 29, hours, minutes);
}

describe('fuzzyTime', () => {
  it('says o’clock on the hour and just after', () => {
    expect(fuzzyTime(at(15, 0))).toBe("It's three o'clock");
    expect(fuzzyTime(at(15, 2))).toBe("It's three o'clock");
    expect(fuzzyTime(at(0, 0))).toBe("It's twelve o'clock");
  });

  it('rounds to the nearest five-minute bucket', () => {
    expect(fuzzyTime(at(15, 3))).toBe("It's five past three");
    expect(fuzzyTime(at(15, 58))).toBe("It's four o'clock");
  });

  it('uses past phrases through half past', () => {
    expect(fuzzyTime(at(15, 10))).toBe("It's ten past three");
    expect(fuzzyTime(at(15, 15))).toBe("It's quarter past three");
    expect(fuzzyTime(at(15, 20))).toBe("It's twenty past three");
    expect(fuzzyTime(at(15, 25))).toBe("It's twenty-five past three");
    expect(fuzzyTime(at(15, 30))).toBe("It's half past three");
    expect(fuzzyTime(at(12, 30))).toBe("It's half past twelve");
  });

  it('uses to phrases against the next hour', () => {
    expect(fuzzyTime(at(15, 35))).toBe("It's twenty-five to four");
    expect(fuzzyTime(at(15, 40))).toBe("It's twenty to four");
    expect(fuzzyTime(at(15, 45))).toBe("It's quarter to four");
    expect(fuzzyTime(at(15, 50))).toBe("It's ten to four");
    expect(fuzzyTime(at(15, 55))).toBe("It's five to four");
    expect(fuzzyTime(at(23, 45))).toBe("It's quarter to twelve");
    expect(fuzzyTime(at(11, 50))).toBe("It's ten to twelve");
  });
});
