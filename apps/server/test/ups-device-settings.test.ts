import { describe, expect, it } from 'vitest';
import {
  buildDeviceSettings,
  DEVICE_SETTING_SPECS,
  validateDeviceSettingValue,
} from '../src/modules/ups/device-settings';
import { UpsControlError } from '../src/modules/ups/controls';

describe('buildDeviceSettings', () => {
  it('reads current values from the upsd variable map', () => {
    const settings = buildDeviceSettings({
      'ups.delay.shutdown': '30',
      'ups.delay.start': '180',
      'driver.debug': '0',
    });
    expect(settings).toHaveLength(DEVICE_SETTING_SPECS.length);
    expect(settings.find((setting) => setting.name === 'ups.delay.shutdown')).toMatchObject({
      label: expect.any(String),
      min: 12,
      max: 540,
      value: 30,
    });
    expect(settings.find((setting) => setting.name === 'ups.delay.start')?.value).toBe(180);
    expect(settings.find((setting) => setting.name === 'driver.debug')?.value).toBe(0);
  });

  it('reports null for variables upsd does not publish', () => {
    const settings = buildDeviceSettings({});
    expect(settings.every((setting) => setting.value === null)).toBe(true);
  });

  it('never exposes the killpower interlock as a setting', () => {
    expect(DEVICE_SETTING_SPECS.map((spec) => spec.name)).not.toContain('driver.flag.allow_killpower');
  });
});

describe('validateDeviceSettingValue', () => {
  it('accepts integers inside the advertised range', () => {
    expect(validateDeviceSettingValue('ups.delay.shutdown', 30).value).toBe(30);
    expect(validateDeviceSettingValue('ups.delay.start', 599940).value).toBe(599940);
  });

  it('rejects unknown variables, non-integers and out-of-range values', () => {
    expect(() => validateDeviceSettingValue('driver.flag.allow_killpower', 1)).toThrow(UpsControlError);
    expect(() => validateDeviceSettingValue('ups.delay.shutdown', 11)).toThrow(UpsControlError);
    expect(() => validateDeviceSettingValue('ups.delay.shutdown', 541)).toThrow(UpsControlError);
    expect(() => validateDeviceSettingValue('ups.delay.shutdown', 30.5)).toThrow(UpsControlError);
    expect(() => validateDeviceSettingValue('ups.delay.shutdown', '30')).toThrow(UpsControlError);
  });
});
