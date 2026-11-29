/**
 * Device settings: the variables the inverter itself exposes as writable
 * through NUT (`upsrw inverter@localhost`), as opposed to the dashboard's
 * own settings (store.ts), which never leave this app.
 *
 * Only the variables listed in DEVICE_SETTING_SPECS can be written, and
 * only with an integer inside the range `upsrw` advertises — the route
 * never forwards an arbitrary SET VAR. Writes go through the dashboard
 * upsd user (which holds SET permission) and are verified by re-reading
 * the variable from upsd: the result reports what the device actually
 * holds afterwards, never just what was requested.
 *
 * Deliberately NOT exposed: `driver.flag.allow_killpower` (also listed by
 * upsrw) is the safety interlock for the `driver.killpower` command.
 * Flipping it is a host-administration decision, not a dashboard setting,
 * so it stays gated behind the supervised driver step.
 */
import type { UpsDeviceSetting, UpsDeviceSettingUpdate } from '@techshan/contracts/dashboard';
import { listVars, setVariable } from './nut-client.js';
import { getActiveNutConfig } from './connection.js';
import { UpsControlError } from './controls.js';
import type { NutVars } from './types.js';

export type DeviceSettingSpec = {
  name: string;
  label: string;
  description: string;
  unit: string | null;
  min: number;
  max: number;
};

/** Writable device variables, mirroring `upsrw inverter@localhost`. */
export const DEVICE_SETTING_SPECS: DeviceSettingSpec[] = [
  {
    name: 'ups.delay.shutdown',
    label: 'Shutdown delay (offdelay)',
    description: 'Seconds the UPS waits after a shutdown command before cutting the output.',
    unit: 'seconds',
    min: 12,
    max: 540,
  },
  {
    name: 'ups.delay.start',
    label: 'Restart delay (ondelay)',
    description: 'Seconds the UPS waits before restoring the output once mains returns.',
    unit: 'seconds',
    min: 60,
    max: 599940,
  },
  {
    name: 'driver.debug',
    label: 'Driver debug level',
    description: 'Debug verbosity of the running NUT driver (0 = off). Useful when diagnosing USB problems.',
    unit: null,
    min: 0,
    max: 10,
  },
];

function parseValue(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

/** Build the API view of the device settings from a raw variable map. Pure. */
export function buildDeviceSettings(vars: NutVars): UpsDeviceSetting[] {
  return DEVICE_SETTING_SPECS.map((spec) => ({ ...spec, value: parseValue(vars[spec.name]) }));
}

/** Validate a requested write against the whitelist. Throws UpsControlError (400). Pure. */
export function validateDeviceSettingValue(name: string, value: unknown): { spec: DeviceSettingSpec; value: number } {
  const spec = DEVICE_SETTING_SPECS.find((candidate) => candidate.name === name);
  if (!spec) {
    throw new UpsControlError(`Unknown device setting: ${name}`);
  }
  if (typeof value !== 'number' || !Number.isInteger(value)) {
    throw new UpsControlError(`Device setting ${name} needs an integer value.`);
  }
  if (value < spec.min || value > spec.max) {
    throw new UpsControlError(`Device setting ${name} must be between ${spec.min} and ${spec.max}.`);
  }
  return { spec, value };
}

/** Read the current device settings straight from upsd. */
export async function getDeviceSettings(): Promise<UpsDeviceSetting[]> {
  return buildDeviceSettings(await listVars(getActiveNutConfig()));
}

/**
 * Write one device setting via SET VAR, then re-read it from upsd.
 * `verified` is true only when the device reports back the requested
 * value; the returned `value` is always what the device actually holds.
 */
export async function updateDeviceSetting(name: string, value: unknown): Promise<UpsDeviceSettingUpdate> {
  const validated = validateDeviceSettingValue(name, value);
  await setVariable(validated.spec.name, String(validated.value), getActiveNutConfig());
  const actual = parseValue((await listVars(getActiveNutConfig()))[validated.spec.name]);
  return {
    name: validated.spec.name,
    requestedValue: validated.value,
    value: actual,
    verified: actual === validated.value,
  };
}
