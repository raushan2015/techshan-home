import { describe, expect, it } from 'vitest';
import { parseListUps } from '../src/modules/ups/nut-client';
import {
  ConnectionValidationError,
  connectionSettingsFromEnv,
  resolveNutConfig,
  validateConnectionUpdate,
  type UpsConnectionSettings,
} from '../src/modules/ups/connection-settings';
import { describeEndpoint } from '../src/modules/ups/connection';
import { buildConnectionTestResult } from '../src/modules/ups/nut-probe';

const savedNetwork: UpsConnectionSettings = {
  mode: 'network',
  host: '100.90.12.44',
  port: 3493,
  upsName: 'inverter',
  username: 'dashboard',
  password: 'stored-secret',
};

describe('parseListUps', () => {
  it('parses UPS lines from a LIST UPS response', () => {
    const found = parseListUps([
      'BEGIN LIST UPS',
      'UPS inverter "Inverter (Voltronic-QS USB)"',
      'UPS apc "APC Back-UPS"',
      'END LIST UPS',
    ]);
    expect(found).toEqual([
      { name: 'inverter', description: 'Inverter (Voltronic-QS USB)' },
      { name: 'apc', description: 'APC Back-UPS' },
    ]);
  });

  it('ignores framing and malformed lines', () => {
    expect(parseListUps(['BEGIN LIST UPS', 'END LIST UPS'])).toEqual([]);
    expect(parseListUps(['UPS broken-no-quotes'])).toEqual([]);
  });
});

describe('resolveNutConfig', () => {
  it('uses the environment in local mode', () => {
    const settings = connectionSettingsFromEnv({});
    expect(settings.mode).toBe('local');
    expect(resolveNutConfig(settings, {})).toEqual({
      host: '127.0.0.1',
      port: 3493,
      ups: 'inverter',
      username: null,
      password: null,
    });
  });

  it('uses the saved fields in network mode', () => {
    expect(resolveNutConfig(savedNetwork, {})).toEqual({
      host: '100.90.12.44',
      port: 3493,
      ups: 'inverter',
      username: 'dashboard',
      password: 'stored-secret',
    });
  });
});

describe('validateConnectionUpdate', () => {
  it('accepts a complete network update and keeps the stored password when omitted', () => {
    const result = validateConnectionUpdate(
      { mode: 'network', host: ' 100.90.12.44 ', port: 3493, upsName: ' inverter ', username: ' dashboard ' },
      savedNetwork,
      {},
    );
    expect(result).toEqual(savedNetwork);
  });

  it('replaces the password only when a new one is provided', () => {
    const replaced = validateConnectionUpdate(
      { mode: 'network', host: '100.90.12.44', port: 3493, upsName: 'inverter', username: 'dashboard', password: 'new-secret' },
      savedNetwork,
      {},
    );
    expect(replaced.password).toBe('new-secret');
    const kept = validateConnectionUpdate(
      { mode: 'network', host: '100.90.12.44', port: 3493, upsName: 'inverter', username: 'dashboard', password: '' },
      savedNetwork,
      {},
    );
    expect(kept.password).toBe('stored-secret');
  });

  it('requires host and username in network mode', () => {
    expect(() => validateConnectionUpdate(
      { mode: 'network', host: ' ', port: 3493, upsName: 'inverter', username: 'dashboard' }, savedNetwork, {},
    )).toThrow(ConnectionValidationError);
    expect(() => validateConnectionUpdate(
      { mode: 'network', host: '100.90.12.44', port: 3493, upsName: 'inverter', username: '' }, savedNetwork, {},
    )).toThrow(ConnectionValidationError);
  });

  it('rejects bad ports and a missing UPS name', () => {
    for (const port of [0, 65536, 3.5]) {
      expect(() => validateConnectionUpdate(
        { mode: 'network', host: 'h', port, upsName: 'inverter', username: 'u' }, savedNetwork, {},
      )).toThrow(ConnectionValidationError);
    }
    expect(() => validateConnectionUpdate(
      { mode: 'network', host: 'h', port: 3493, upsName: '  ', username: 'u' }, savedNetwork, {},
    )).toThrow(ConnectionValidationError);
  });

  it('falls back to environment values for empty fields in local mode', () => {
    const result = validateConnectionUpdate(
      { mode: 'local', host: '', port: 3493, upsName: 'inverter', username: '' },
      savedNetwork,
      {},
    );
    expect(result.mode).toBe('local');
    expect(result.host).toBe('127.0.0.1');
    expect(result.username).toBeNull();
  });
});

describe('buildConnectionTestResult', () => {
  it('summarizes a live on-battery UPS', () => {
    const result = buildConnectionTestResult('inverter', {
      'ups.status': 'OB',
      'battery.charge': '86',
      'battery.voltage': '50.5',
    });
    expect(result.ok).toBe(true);
    expect(result.upsName).toBe('inverter');
    expect(result.state).toBe('on-battery');
    expect(result.statusText).toContain('On Battery');
    expect(result.batteryChargePercent).toBe(86);
    expect(result.error).toBeNull();
  });

  it('summarizes an online UPS', () => {
    const result = buildConnectionTestResult('inverter', { 'ups.status': 'OL', 'battery.charge': '100' });
    expect(result.state).toBe('online');
    expect(result.batteryChargePercent).toBe(100);
  });
});

describe('describeEndpoint', () => {
  it('describes local and network endpoints', () => {
    expect(describeEndpoint(connectionSettingsFromEnv({}), resolveNutConfig(connectionSettingsFromEnv({}), {})))
      .toBe('inverter @ 127.0.0.1:3493 (this server)');
    expect(describeEndpoint(savedNetwork)).toBe('inverter @ 100.90.12.44:3493 (network)');
  });
});
