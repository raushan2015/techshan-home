/**
 * One-off NUT connection probes for the connection settings UI: `detect`
 * (which UPSs does a upsd serve?) and `test` (do these candidate settings
 * actually reach a UPS?). Both use short-lived connections with short
 * timeouts and never touch the live polling connection or saved settings.
 */
import type {
  UpsConnectionTestRequest,
  UpsConnectionTestResult,
  UpsDetectedUps,
} from '@techshan/contracts/dashboard';
import { listUps, listVarsAuthenticated, type NutConfig } from './nut-client.js';
import { buildUpsStatus } from './service.js';
import { defaultUpsSettings, type NutVars } from './types.js';
import { getActiveConnectionSettings } from './connection.js';

export const UPS_DETECT_TIMEOUT_MS = 4_000;
export const UPS_TEST_TIMEOUT_MS = 6_000;

/** Shape a successful probe's variable dump into the API test result. Pure. */
export function buildConnectionTestResult(upsName: string, vars: NutVars): UpsConnectionTestResult {
  const status = buildUpsStatus(vars, { ...defaultUpsSettings }, new Date().toISOString());
  return {
    ok: true,
    upsName,
    state: status.state,
    statusText: status.statusText,
    batteryChargePercent: status.batteryChargePercent,
    error: null,
  };
}

/** `LIST UPS` against a candidate host/port. Throws NutError when unreachable. */
export async function detectUpsServers(host: string, port: number): Promise<UpsDetectedUps[]> {
  const config: NutConfig = { host, port, ups: '', username: null, password: null };
  return listUps(config, UPS_DETECT_TIMEOUT_MS);
}

/**
 * Try a candidate connection end to end (TCP + auth + variable read) and
 * report the outcome as data — a failed test is a result, not an exception.
 * When the candidate omits the password but matches the saved connection's
 * host/port/UPS/username, the saved password is reused so the form's
 * "leave blank to keep it" behaviour works for tests too.
 */
export async function testUpsConnection(request: UpsConnectionTestRequest): Promise<UpsConnectionTestResult> {
  const saved = getActiveConnectionSettings();
  const username = request.username?.trim() ? request.username.trim() : null;
  let password = request.password ? request.password : null;
  if (
    !password
    && saved.password
    && request.host === saved.host
    && request.port === saved.port
    && request.upsName === saved.upsName
    && username === saved.username
  ) {
    password = saved.password;
  }
  const config: NutConfig = {
    host: request.host,
    port: request.port,
    ups: request.upsName,
    username,
    password,
  };
  try {
    const vars = await listVarsAuthenticated(config, UPS_TEST_TIMEOUT_MS);
    return buildConnectionTestResult(request.upsName, vars);
  } catch (error) {
    return {
      ok: false,
      upsName: request.upsName,
      state: null,
      statusText: null,
      batteryChargePercent: null,
      error: error instanceof Error ? error.message : 'Connection test failed.',
    };
  }
}
