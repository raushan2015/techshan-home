/**
 * REST routes for the UPS dashboard. Registered under `/api/v1/ups/*`.
 * Handlers stay thin: validation here, work in service/controls/automation.
 */
import type { FastifyInstance, FastifyReply } from 'fastify';
import {
  upsAutomationSchema,
  upsConnectionSchema,
  upsConnectionTestRequestSchema,
  upsConnectionTestResultSchema,
  upsConnectionUpdateSchema,
  upsDetectRequestSchema,
  upsDetectResponseSchema,
  upsDeviceSettingUpdateSchema,
  upsDeviceSettingsResponseSchema,
  upsEventsResponseSchema,
  upsHistorySchema,
  upsSettingsSchema,
  upsStatusSchema,
  type UpsHistoryRange,
} from '@techshan/contracts/dashboard';
import { getUpsEvents, getUpsHistory, getUpsStatus, pollUpsOnce } from './service.js';
import { getDeviceSettings, updateDeviceSetting } from './device-settings.js';
import { runUpsControl, UpsControlError } from './controls.js';
import { NutError } from './nut-client.js';
import { cancelUpsTimer, getUpsAutomation, saveUpsSelfTest, startUpsTimer } from './automation.js';
import { loadUpsStore, saveUpsStore } from './store.js';
import { getConnectionView, initUpsConnection, saveAndApplyConnection } from './connection.js';
import { ConnectionValidationError } from './connection-settings.js';
import { detectUpsServers, testUpsConnection } from './nut-probe.js';

const errorResponse = {
  type: 'object',
  properties: { error: { type: 'string' } },
  required: ['error'],
} as const;

const nullableNumber = { anyOf: [{ type: 'number' }, { type: 'null' }] } as const;
const nullableString = { anyOf: [{ type: 'string' }, { type: 'null' }] } as const;

const upsStatusResponse = {
  type: 'object',
  properties: {
    state: { type: 'string', enum: ['online', 'on-battery', 'low-battery', 'unavailable'] },
    statusFlags: { type: 'array', items: { type: 'string' } },
    statusText: { type: 'string' },
    flags: {
      type: 'object',
      properties: {
        bypassActive: { type: 'boolean' },
        avrMode: { anyOf: [{ type: 'string', enum: ['trim', 'boost'] }, { type: 'null' }] },
        testInProgress: { type: 'boolean' },
        shutdownPending: { type: 'boolean' },
        replaceBattery: { type: 'boolean' },
      },
      required: ['bypassActive', 'avrMode', 'testInProgress', 'shutdownPending', 'replaceBattery'],
    },
    alarm: nullableString,
    inputVoltage: nullableNumber,
    inputFaultVoltage: nullableNumber,
    outputVoltage: nullableNumber,
    outputFrequency: nullableNumber,
    loadPercent: nullableNumber,
    loadWatts: nullableNumber,
    vaRating: nullableNumber,
    batteryVoltage: nullableNumber,
    batteryChargePercent: nullableNumber,
    batteryVoltageNominal: nullableNumber,
    beeperStatus: nullableString,
    estimatedRuntimeMinutes: nullableNumber,
    autoShutdownArmed: { type: 'boolean' },
    updatedAt: nullableString,
  },
  required: [
    'state', 'statusFlags', 'statusText', 'flags', 'alarm', 'inputVoltage', 'inputFaultVoltage',
    'outputVoltage', 'outputFrequency', 'loadPercent', 'loadWatts', 'vaRating', 'batteryVoltage',
    'batteryChargePercent', 'batteryVoltageNominal', 'beeperStatus', 'estimatedRuntimeMinutes',
    'autoShutdownArmed', 'updatedAt',
  ],
} as const;

const historyResponse = {
  type: 'object',
  properties: {
    range: { type: 'string', enum: ['24h', '7d', '30d'] },
    points: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          time: { type: 'string' },
          inputVoltage: nullableNumber,
          outputVoltage: nullableNumber,
          loadPercent: nullableNumber,
          batteryVoltage: nullableNumber,
          batteryChargePercent: nullableNumber,
        },
        required: ['time', 'inputVoltage', 'outputVoltage', 'loadPercent', 'batteryVoltage', 'batteryChargePercent'],
      },
    },
  },
  required: ['range', 'points'],
} as const;

const settingsResponse = {
  type: 'object',
  properties: {
    lowBatteryThresholdPct: { type: 'number' },
    autoShutdown: { type: 'boolean' },
    batteryVoltageLow: { type: 'number' },
    batteryVoltageHigh: { type: 'number' },
  },
  required: ['lowBatteryThresholdPct', 'autoShutdown', 'batteryVoltageLow', 'batteryVoltageHigh'],
} as const;

const deviceSettingsResponse = {
  type: 'object',
  properties: {
    settings: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          label: { type: 'string' },
          description: { type: 'string' },
          unit: nullableString,
          min: { type: 'number' },
          max: { type: 'number' },
          value: nullableNumber,
        },
        required: ['name', 'label', 'description', 'unit', 'min', 'max', 'value'],
      },
    },
  },
  required: ['settings'],
} as const;

const deviceSettingUpdateResponse = {
  type: 'object',
  properties: {
    name: { type: 'string' },
    requestedValue: { type: 'number' },
    value: nullableNumber,
    verified: { type: 'boolean' },
  },
  required: ['name', 'requestedValue', 'value', 'verified'],
} as const;

const connectionResponse = {
  type: 'object',
  properties: {
    mode: { type: 'string', enum: ['local', 'network'] },
    host: { type: 'string' },
    port: { type: 'number' },
    upsName: { type: 'string' },
    username: nullableString,
    passwordSet: { type: 'boolean' },
    state: { type: 'string', enum: ['connected', 'connecting', 'disconnected'] },
    activeEndpoint: { type: 'string' },
    lastError: nullableString,
  },
  required: ['mode', 'host', 'port', 'upsName', 'username', 'passwordSet', 'state', 'activeEndpoint', 'lastError'],
} as const;

const connectionTestResponse = {
  type: 'object',
  properties: {
    ok: { type: 'boolean' },
    upsName: nullableString,
    state: { anyOf: [{ type: 'string', enum: ['online', 'on-battery', 'low-battery', 'unavailable'] }, { type: 'null' }] },
    statusText: nullableString,
    batteryChargePercent: nullableNumber,
    error: nullableString,
  },
  required: ['ok', 'upsName', 'state', 'statusText', 'batteryChargePercent', 'error'],
} as const;

const detectResponse = {
  type: 'object',
  properties: {
    ups: {
      type: 'array',
      items: {
        type: 'object',
        properties: { name: { type: 'string' }, description: { type: 'string' } },
        required: ['name', 'description'],
      },
    },
  },
  required: ['ups'],
} as const;

const automationResponse = {
  type: 'object',
  properties: {
    selfTest: {
      type: 'object',
      properties: {
        enabled: { type: 'boolean' },
        weekday: { type: 'number' },
        time: { type: 'string' },
      },
      required: ['enabled', 'weekday', 'time'],
    },
    activeTimer: {
      anyOf: [
        {
          type: 'object',
          properties: {
            kind: { type: 'string', enum: ['shutdown', 'restart'] },
            command: { type: 'string', enum: ['shutdown.stayoff', 'shutdown.return'] },
            expiresAt: { type: 'string' },
          },
          required: ['kind', 'command', 'expiresAt'],
        },
        { type: 'null' },
      ],
    },
  },
  required: ['selfTest', 'activeTimer'],
} as const;

function sendError(reply: FastifyReply, error: unknown) {
  if (error instanceof UpsControlError) return reply.code(error.statusCode).send({ error: error.message });
  if (error instanceof ConnectionValidationError) return reply.code(error.statusCode).send({ error: error.message });
  if (error instanceof NutError) return reply.code(502).send({ error: error.message });
  return reply.code(500).send({ error: 'UPS request failed unexpectedly.' });
}

export async function registerUpsRoutes(server: FastifyInstance) {
  server.get('/api/v1/ups/status', {
    schema: {
      tags: ['UPS'],
      summary: 'Get live UPS status',
      description: 'Returns the latest polled state of the NUT-monitored inverter: voltages, load, battery, beeper and status flags.',
      response: { 200: { description: 'Current UPS status.', ...upsStatusResponse } },
    },
  }, async () => upsStatusSchema.parse(await getUpsStatus()));

  server.get('/api/v1/ups/history', {
    schema: {
      tags: ['UPS'],
      summary: 'Get stored UPS history',
      description: 'Returns downsampled history samples recorded once a minute and kept for 30 days.',
      querystring: {
        type: 'object',
        properties: { range: { type: 'string', enum: ['24h', '7d', '30d'] } },
      },
      response: {
        200: { description: 'History points for the requested range.', ...historyResponse },
        400: { description: 'Invalid range.', ...errorResponse },
      },
    },
  }, async (request, reply) => {
    const range = ((request.query as { range?: string }).range ?? '24h') as UpsHistoryRange;
    if (!['24h', '7d', '30d'].includes(range)) return reply.code(400).send({ error: 'Range must be 24h, 7d or 30d.' });
    return upsHistorySchema.parse(await getUpsHistory(range));
  });

  server.get('/api/v1/ups/events', {
    schema: {
      tags: ['UPS'],
      summary: 'Get UPS events and outage statistics',
      description: 'Returns the UPS event log, outage records, and summary statistics (total outages, outages this month, total backup time).',
      response: { 200: { description: 'Events, outages and stats.' } },
    },
  }, async () => upsEventsResponseSchema.parse(await getUpsEvents()));

  server.post('/api/v1/ups/controls/:command', {
    schema: {
      tags: ['UPS'],
      summary: 'Send a control command to the UPS',
      description: 'Issues a NUT instant command (beeper.toggle, test.battery.start.quick, load.on, load.off, shutdown.return, shutdown.stayoff, shutdown.stop). Power-cutting commands require { "confirm": true }.',
      params: {
        type: 'object',
        properties: { command: { type: 'string' } },
        required: ['command'],
      },
      body: {
        type: 'object',
        properties: { confirm: { type: 'boolean' } },
      },
      response: {
        200: { description: 'Command accepted.', type: 'object', properties: { ok: { type: 'boolean' }, command: { type: 'string' } }, required: ['ok', 'command'] },
        400: { description: 'Unknown command or missing confirmation.', ...errorResponse },
        502: { description: 'upsd did not accept the command.', ...errorResponse },
      },
    },
  }, async (request, reply) => {
    const { command } = request.params as { command: string };
    const confirm = (request.body as { confirm?: unknown } | null)?.confirm === true;
    try {
      const result = await runUpsControl(command, confirm);
      void pollUpsOnce();
      return { ok: true, command: result.command };
    } catch (error) {
      return sendError(reply, error);
    }
  });

  server.get('/api/v1/ups/settings', {
    schema: {
      tags: ['UPS'],
      summary: 'Get UPS dashboard settings',
      description: 'Returns the low-battery threshold, auto-shutdown flag, and battery voltages used for charge/runtime estimation.',
      response: { 200: { description: 'Current UPS settings.', ...settingsResponse } },
    },
  }, async () => {
    const doc = await loadUpsStore();
    return upsSettingsSchema.parse(doc.settings);
  });

  server.put('/api/v1/ups/settings', {
    schema: {
      tags: ['UPS'],
      summary: 'Save UPS dashboard settings',
      description: 'Saves estimation/shutdown settings used by the UPS dashboard service.',
      body: settingsResponse,
      response: {
        200: { description: 'Saved settings.', ...settingsResponse },
        400: { description: 'Invalid settings.', ...errorResponse },
      },
    },
  }, async (request, reply) => {
    const parsed = upsSettingsSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid UPS settings.' });
    const doc = await loadUpsStore();
    doc.settings = parsed.data;
    await saveUpsStore(doc);
    void pollUpsOnce();
    return parsed.data;
  });

  server.get('/api/v1/ups/device-settings', {
    schema: {
      tags: ['UPS'],
      summary: 'Get UPS device settings',
      description: 'Returns the variables the inverter itself exposes as writable through NUT (upsrw), with their current values read live from upsd.',
      response: {
        200: { description: 'Current device settings.', ...deviceSettingsResponse },
        502: { description: 'upsd could not be read.', ...errorResponse },
      },
    },
  }, async (_request, reply) => {
    try {
      return upsDeviceSettingsResponseSchema.parse({ settings: await getDeviceSettings() });
    } catch (error) {
      return sendError(reply, error);
    }
  });

  server.put('/api/v1/ups/device-settings', {
    schema: {
      tags: ['UPS'],
      summary: 'Write one UPS device setting',
      description: 'Writes one whitelisted device variable via NUT SET VAR (ups.delay.shutdown, ups.delay.start, driver.debug) and verifies it by re-reading the variable from upsd; the response reports the value the device actually holds.',
      body: {
        type: 'object',
        properties: {
          name: { type: 'string' },
          value: { type: 'number' },
        },
        required: ['name', 'value'],
      },
      response: {
        200: { description: 'The setting after the write, as re-read from the device.', ...deviceSettingUpdateResponse },
        400: { description: 'Unknown setting or value out of range.', ...errorResponse },
        502: { description: 'upsd did not accept or verify the write.', ...errorResponse },
      },
    },
  }, async (request, reply) => {
    const body = request.body as { name?: unknown; value?: unknown };
    try {
      const result = await updateDeviceSetting(String(body.name ?? ''), body.value);
      return upsDeviceSettingUpdateSchema.parse(result);
    } catch (error) {
      return sendError(reply, error);
    }
  });

  server.get('/api/v1/ups/automation', {
    schema: {
      tags: ['UPS'],
      summary: 'Get UPS automation state',
      description: 'Returns the weekly self-test schedule and any pending shutdown/restart timer.',
      response: { 200: { description: 'Automation state.', ...automationResponse } },
    },
  }, async () => {
    const { automation, activeTimer } = await getUpsAutomation();
    return { ...automation, activeTimer };
  });

  server.put('/api/v1/ups/automation', {
    schema: {
      tags: ['UPS'],
      summary: 'Save the UPS self-test schedule',
      description: 'Saves the weekly battery self-test schedule (weekday + local time + enabled).',
      body: {
        type: 'object',
        properties: {
          selfTest: {
            type: 'object',
            properties: {
              enabled: { type: 'boolean' },
              weekday: { type: 'number', minimum: 0, maximum: 6 },
              time: { type: 'string', pattern: '^\\d{2}:\\d{2}$' },
            },
            required: ['enabled', 'weekday', 'time'],
          },
        },
        required: ['selfTest'],
      },
      response: {
        200: { description: 'Saved automation state.', ...automationResponse },
        400: { description: 'Invalid automation settings.', ...errorResponse },
      },
    },
  }, async (request, reply) => {
    const parsed = upsAutomationSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid automation settings.' });
    const automation = await saveUpsSelfTest(parsed.data.selfTest);
    const { activeTimer } = await getUpsAutomation();
    return { ...automation, activeTimer };
  });

  server.post('/api/v1/ups/timers', {
    schema: {
      tags: ['UPS'],
      summary: 'Start or cancel a UPS timer',
      description: 'Starts a shutdown timer (shutdown.stayoff on expiry) or restart timer (shutdown.return on expiry), or cancels the pending timer.',
      body: {
        type: 'object',
        properties: {
          action: { type: 'string', enum: ['start', 'cancel'] },
          kind: { type: 'string', enum: ['shutdown', 'restart'] },
          minutes: { type: 'number', minimum: 1, maximum: 1440 },
        },
        required: ['action'],
      },
      response: {
        200: { description: 'Timer state after the change.', ...automationResponse },
        400: { description: 'Invalid timer request.', ...errorResponse },
        502: { description: 'upsd did not accept the command.', ...errorResponse },
      },
    },
  }, async (request, reply) => {
    const body = request.body as { action?: string; kind?: string; minutes?: number };
    try {
      if (body.action === 'cancel') {
        await cancelUpsTimer();
      } else if (body.action === 'start' && (body.kind === 'shutdown' || body.kind === 'restart') && typeof body.minutes === 'number') {
        await startUpsTimer(body.kind, body.minutes);
      } else {
        return reply.code(400).send({ error: 'Provide action "start" with kind and minutes, or action "cancel".' });
      }
      const { automation, activeTimer } = await getUpsAutomation();
      return { ...automation, activeTimer };
    } catch (error) {
      return sendError(reply, error);
    }
  });

  server.delete('/api/v1/ups/timers', {
    schema: {
      tags: ['UPS'],
      summary: 'Cancel the pending UPS timer',
      description: 'Cancels a pending shutdown/restart timer, if any.',
      response: { 200: { description: 'Timer state after cancelling.', ...automationResponse } },
    },
  }, async () => {
    await cancelUpsTimer();
    const { automation, activeTimer } = await getUpsAutomation();
    return { ...automation, activeTimer };
  });

  server.get('/api/v1/ups/connection', {
    schema: {
      tags: ['UPS'],
      summary: 'Get the UPS connection settings',
      description: 'Returns how the dashboard reaches its NUT server (local upsd on this machine, or a network/remote upsd), plus the live connection state. The password is never returned — only whether one is set.',
      response: { 200: { description: 'Connection settings and state.', ...connectionResponse } },
    },
  }, async () => {
    await initUpsConnection();
    return upsConnectionSchema.parse(getConnectionView());
  });

  server.put('/api/v1/ups/connection', {
    schema: {
      tags: ['UPS'],
      summary: 'Save and apply the UPS connection settings',
      description: 'Validates, encrypts and stores the connection settings, then reconnects the dashboard live (no app restart). An omitted/empty password keeps the stored one.',
      body: {
        type: 'object',
        properties: {
          mode: { type: 'string', enum: ['local', 'network'] },
          host: { type: 'string', maxLength: 255 },
          port: { type: 'number', minimum: 1, maximum: 65535 },
          upsName: { type: 'string', minLength: 1, maxLength: 64 },
          username: { type: 'string', maxLength: 64 },
          password: { type: 'string', maxLength: 300 },
        },
        required: ['mode', 'host', 'port', 'upsName', 'username'],
      },
      response: {
        200: { description: 'The connection after applying.', ...connectionResponse },
        400: { description: 'Invalid connection settings.', ...errorResponse },
      },
    },
  }, async (request, reply) => {
    const parsed = upsConnectionUpdateSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid UPS connection settings.' });
    try {
      await saveAndApplyConnection(parsed.data);
      await pollUpsOnce();
      return upsConnectionSchema.parse(getConnectionView());
    } catch (error) {
      return sendError(reply, error);
    }
  });

  server.post('/api/v1/ups/connection/test', {
    schema: {
      tags: ['UPS'],
      summary: 'Test candidate UPS connection settings',
      description: 'Opens a short-lived NUT connection with the candidate settings (authenticating when credentials are given) and reports the live UPS summary. Nothing is saved and the live connection is untouched. An omitted password reuses the saved one when the candidate matches the saved connection.',
      body: {
        type: 'object',
        properties: {
          host: { type: 'string', minLength: 1, maxLength: 255 },
          port: { type: 'number', minimum: 1, maximum: 65535 },
          upsName: { type: 'string', minLength: 1, maxLength: 64 },
          username: { anyOf: [{ type: 'string', maxLength: 64 }, { type: 'null' }] },
          password: { type: 'string', maxLength: 300 },
        },
        required: ['host', 'port', 'upsName'],
      },
      response: {
        200: { description: 'The test outcome (ok flag plus summary or error).', ...connectionTestResponse },
        400: { description: 'Invalid test request.', ...errorResponse },
      },
    },
  }, async (request, reply) => {
    const parsed = upsConnectionTestRequestSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid UPS connection test request.' });
    await initUpsConnection();
    return upsConnectionTestResultSchema.parse(await testUpsConnection(parsed.data));
  });

  server.post('/api/v1/ups/connection/detect', {
    schema: {
      tags: ['UPS'],
      summary: 'Detect the UPSs a NUT server offers',
      description: 'Runs NUT LIST UPS against a candidate host/port (no authentication) and returns the UPS names it serves.',
      body: {
        type: 'object',
        properties: {
          host: { type: 'string', minLength: 1, maxLength: 255 },
          port: { type: 'number', minimum: 1, maximum: 65535 },
        },
        required: ['host', 'port'],
      },
      response: {
        200: { description: 'The UPSs the server offers.', ...detectResponse },
        400: { description: 'Invalid detect request.', ...errorResponse },
        502: { description: 'The NUT server could not be reached.', ...errorResponse },
      },
    },
  }, async (request, reply) => {
    const parsed = upsDetectRequestSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid UPS detect request.' });
    try {
      return upsDetectResponseSchema.parse({ ups: await detectUpsServers(parsed.data.host, parsed.data.port) });
    } catch (error) {
      return sendError(reply, error);
    }
  });
}
