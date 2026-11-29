import { describe, expect, it } from 'vitest';
import { detectUpsEvents, type UpsSnapshot } from '../src/modules/ups/event-detector';

const flags = (overrides: Partial<UpsSnapshot['flags']> = {}): UpsSnapshot['flags'] => ({
  bypassActive: false,
  avrMode: null,
  testInProgress: false,
  shutdownPending: false,
  replaceBattery: false,
  ...overrides,
});

const snapshot = (overrides: Partial<UpsSnapshot> = {}): UpsSnapshot => ({
  state: 'online',
  flags: flags(),
  alarm: null,
  inputVoltage: 230,
  inputFaultVoltage: 230,
  ...overrides,
});

describe('detectUpsEvents', () => {
  it('emits nothing for the first observation (baseline only)', () => {
    const result = detectUpsEvents(null, snapshot({ inputFaultVoltage: 120 }), true);
    expect(result.events).toEqual([]);
    expect(result.sagArmed).toBe(true);
  });

  it('fires one sag event per latch episode and re-arms when the latch resets', () => {
    const start = snapshot();
    const sagged = snapshot({ inputFaultVoltage: 149 });
    const first = detectUpsEvents(start, sagged, true);
    expect(first.events).toHaveLength(1);
    expect(first.events[0].type).toBe('voltage-sag');
    expect(first.events[0].message).toContain('149.0 V');
    expect(first.sagArmed).toBe(false);

    // The latch stays low across further polls: no repeat events.
    const stillSagged = detectUpsEvents(sagged, sagged, first.sagArmed);
    expect(stillSagged.events).toEqual([]);
    expect(stillSagged.sagArmed).toBe(false);

    // The latch resets to the live input voltage: re-arm, still no event.
    const reset = detectUpsEvents(sagged, start, stillSagged.sagArmed);
    expect(reset.events).toEqual([]);
    expect(reset.sagArmed).toBe(true);

    // A fresh dip fires again.
    const second = detectUpsEvents(start, sagged, reset.sagArmed);
    expect(second.events).toHaveLength(1);
    expect(second.events[0].type).toBe('voltage-sag');
  });

  it('does not call the on-battery input reading a sag', () => {
    const prev = snapshot({ state: 'on-battery', inputVoltage: 3.9, inputFaultVoltage: 3.9 });
    const next = snapshot({ state: 'on-battery', inputVoltage: 3.9, inputFaultVoltage: 3.9 });
    expect(detectUpsEvents(prev, next, true).events).toEqual([]);
  });

  it('detects AVR/bypass entry and clearing', () => {
    const normal = snapshot();
    const boost = snapshot({ flags: flags({ avrMode: 'boost' }) });
    expect(detectUpsEvents(normal, boost, true).events).toEqual([
      { type: 'bypass', message: expect.stringContaining('boost') },
    ]);
    expect(detectUpsEvents(boost, normal, true).events).toEqual([
      { type: 'bypass', message: expect.stringContaining('cleared') },
    ]);
    const bypass = snapshot({ flags: flags({ bypassActive: true }) });
    expect(detectUpsEvents(normal, bypass, true).events[0].message).toContain('bypass');
  });

  it('detects battery test start and finish (CAL)', () => {
    const idle = snapshot();
    const testing = snapshot({ flags: flags({ testInProgress: true }) });
    expect(detectUpsEvents(idle, testing, true).events).toEqual([
      { type: 'self-test', message: expect.stringContaining('started') },
    ]);
    expect(detectUpsEvents(testing, idle, true).events).toEqual([
      { type: 'self-test', message: expect.stringContaining('finished') },
    ]);
  });

  it('detects shutdown-pending set and clear (FSD)', () => {
    const idle = snapshot();
    const pending = snapshot({ flags: flags({ shutdownPending: true }) });
    expect(detectUpsEvents(idle, pending, true).events[0].type).toBe('shutdown-pending');
    expect(detectUpsEvents(pending, idle, true).events[0].message).toContain('cleared');
  });

  it('detects alarm raise and clear, including the alarm text', () => {
    const ok = snapshot();
    const alarmed = snapshot({ alarm: 'UPS selftest failed!' });
    const raised = detectUpsEvents(ok, alarmed, true);
    expect(raised.events).toEqual([{ type: 'alarm', message: expect.stringContaining('UPS selftest failed!') }]);
    expect(detectUpsEvents(alarmed, ok, true).events).toEqual([
      { type: 'alarm', message: expect.stringContaining('cleared') },
    ]);
  });
});
