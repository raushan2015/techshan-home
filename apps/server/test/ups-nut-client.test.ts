import { describe, expect, it } from 'vitest';
import { parseNutCommands, parseNutVars } from '../src/modules/ups/nut-client';
import {
  buildUpsStatus,
  detectTransition,
  downsampleSamples,
  estimateChargePercent,
  statusFlags,
} from '../src/modules/ups/service';
import { defaultUpsSettings, type UpsHistorySample } from '../src/modules/ups/types';

describe('parseNutVars', () => {
  it('parses LIST VAR lines into a map and ignores other lines', () => {
    const vars = parseNutVars([
      'BEGIN LIST VAR inverter',
      'VAR inverter ups.status "OL"',
      'VAR inverter input.voltage "221.5"',
      'VAR inverter battery.voltage "53.6"',
      'VAR inverter ups.beeper.status "enabled"',
      'VAR other ups.status "OB"',
    ], 'inverter');
    expect(vars).toEqual({
      'ups.status': 'OL',
      'input.voltage': '221.5',
      'battery.voltage': '53.6',
      'ups.beeper.status': 'enabled',
    });
  });
});

describe('parseNutCommands', () => {
  it('parses LIST CMD lines', () => {
    expect(parseNutCommands([
      'BEGIN LIST CMD inverter',
      'CMD inverter beeper.toggle',
      'CMD inverter load.on',
    ], 'inverter')).toEqual(['beeper.toggle', 'load.on']);
  });
});

describe('statusFlags / detectTransition', () => {
  it('splits combined status flags', () => {
    expect(statusFlags('OL BYPASS')).toEqual(['OL', 'BYPASS']);
    expect(statusFlags(undefined)).toEqual([]);
  });

  it('detects mains loss and restore', () => {
    expect(detectTransition(['OL'], ['OB'])).toEqual(['mains-lost']);
    expect(detectTransition(['OB'], ['OL'])).toEqual(['mains-restored']);
    expect(detectTransition(['OL'], ['OL'])).toEqual([]);
    expect(detectTransition(null, ['OB'])).toEqual([]);
  });

  it('detects low battery entry and recovery', () => {
    expect(detectTransition(['OB'], ['OB', 'LB'])).toEqual(['low-battery']);
    expect(detectTransition(['OB', 'LB'], ['OL'])).toEqual(['mains-restored', 'battery-ok']);
  });
});

describe('buildUpsStatus', () => {
  it('builds an online status with derived values', () => {
    const status = buildUpsStatus({
      'ups.status': 'OL',
      'input.voltage': '221.5',
      'output.voltage': '220.9',
      'output.frequency': '50.0',
      'ups.load': '25',
      'battery.voltage': '53.6',
      'battery.charge': '100',
      'battery.voltage.nominal': '48.0',
      'output.voltage.nominal': '230',
      'output.current.nominal': '13.0',
      'ups.beeper.status': 'enabled',
    }, defaultUpsSettings, '2026-11-29T00:00:00.000Z');
    expect(status.state).toBe('online');
    expect(status.statusText).toBe('Online — Mains Present');
    expect(status.vaRating).toBe(2990);
    expect(status.loadWatts).toBe(748);
    expect(status.batteryChargePercent).toBe(100);
    expect(status.beeperStatus).toBe('enabled');
    expect(status.estimatedRuntimeMinutes).not.toBeNull();
  });

  it('estimates charge from voltage when battery.charge is missing', () => {
    expect(estimateChargePercent(41.6, defaultUpsSettings)).toBe(0);
    expect(estimateChargePercent(52.0, defaultUpsSettings)).toBe(100);
    expect(estimateChargePercent(46.8, defaultUpsSettings)).toBe(50);
    expect(estimateChargePercent(null, defaultUpsSettings)).toBeNull();
  });

  it('reports on-battery and unavailable states', () => {
    const onBattery = buildUpsStatus({ 'ups.status': 'OB LB' }, defaultUpsSettings, null);
    expect(onBattery.state).toBe('low-battery');
    const unavailable = buildUpsStatus(null, defaultUpsSettings, null);
    expect(unavailable.state).toBe('unavailable');
    expect(unavailable.inputVoltage).toBeNull();
  });
});

describe('downsampleSamples', () => {
  const sample = (time: number, inputVoltage: number): UpsHistorySample => ({
    time,
    inputVoltage,
    outputVoltage: inputVoltage,
    loadPercent: 10,
    batteryVoltage: 53.6,
    batteryChargePercent: 100,
    onBattery: false,
  });

  it('averages samples into buckets', () => {
    const points = downsampleSamples([sample(0, 200), sample(60_000, 220), sample(300_000, 230)], 300_000);
    expect(points).toHaveLength(2);
    expect(points[0].inputVoltage).toBe(210);
    expect(points[1].inputVoltage).toBe(230);
  });
});
