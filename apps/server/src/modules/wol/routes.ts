/**
 * REST routes for Wake-on-LAN, under `/api/v1/wol`:
 * a small server-side device list (name + MAC) and a wake action that
 * emits the magic packet. MACs are validated and normalised here, so
 * the store only ever holds canonical `AA:BB:CC:DD:EE:FF` values.
 */
import type { FastifyInstance } from 'fastify';
import { wolDeviceInputSchema, type WolDevices, type WolWakeResult } from '@techshan/contracts/dashboard';
import { formatMac, parseMac } from './magic-packet.js';
import { buildWolDevice, wolStore } from './store.js';
import { defaultBroadcastTargets, sendWakeBestPath } from './service.js';

const errorResponse = {
  type: 'object',
  properties: { error: { type: 'string' } },
  required: ['error'],
} as const;

const deviceObject = {
  type: 'object',
  properties: {
    id: { type: 'string' },
    name: { type: 'string' },
    mac: { type: 'string' },
    broadcast: { anyOf: [{ type: 'string' }, { type: 'null' }] },
  },
  required: ['id', 'name', 'mac', 'broadcast'],
} as const;

const devicesResponse = {
  type: 'object',
  properties: { devices: { type: 'array', items: deviceObject } },
  required: ['devices'],
} as const;

const wakeResponse = {
  type: 'object',
  properties: {
    sent: { type: 'boolean' },
    deviceId: { type: 'string' },
    targets: { type: 'array', items: { type: 'string' } },
    sentAt: { type: 'string' },
  },
  required: ['sent', 'deviceId', 'targets', 'sentAt'],
} as const;

function isIpv4(value: string): boolean {
  const parts = value.split('.');
  return parts.length === 4 && parts.every((part) => /^\d{1,3}$/.test(part) && Number(part) <= 255);
}

export async function registerWolRoutes(server: FastifyInstance): Promise<void> {
  server.get(
    '/api/v1/wol/devices',
    {
      schema: {
        tags: ['Wake-on-LAN'],
        summary: 'List the devices the dashboard can wake.',
        response: { 200: devicesResponse },
      },
    },
    async (): Promise<WolDevices> => wolStore.load(),
  );

  server.post(
    '/api/v1/wol/devices',
    {
      schema: {
        tags: ['Wake-on-LAN'],
        summary: 'Add a wakeable device (name + MAC, optional broadcast override).',
        response: { 201: devicesResponse, 400: errorResponse },
      },
    },
    async (request, reply): Promise<WolDevices | { error: string }> => {
      const parsed = wolDeviceInputSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'A device needs a name (max 60 chars) and a MAC address.' });
      }
      const macBytes = parseMac(parsed.data.mac);
      if (!macBytes) {
        return reply.code(400).send({ error: 'That does not look like a MAC address (expected AA:BB:CC:DD:EE:FF).' });
      }
      const broadcast = parsed.data.broadcast?.trim() || null;
      if (broadcast !== null && !isIpv4(broadcast)) {
        return reply.code(400).send({ error: 'Broadcast override must be an IPv4 address such as 192.168.0.255.' });
      }
      const device = buildWolDevice({
        name: parsed.data.name,
        mac: formatMac(macBytes),
        broadcast,
      });
      const state = await wolStore.add(device);
      return reply.code(201).send(state);
    },
  );

  server.delete(
    '/api/v1/wol/devices/:id',
    {
      schema: {
        tags: ['Wake-on-LAN'],
        summary: 'Remove a wakeable device.',
        response: { 200: devicesResponse, 404: errorResponse },
      },
    },
    async (request, reply): Promise<WolDevices | { error: string }> => {
      const { id } = request.params as { id: string };
      const state = await wolStore.remove(id);
      if (!state) return reply.code(404).send({ error: 'Unknown device.' });
      return state;
    },
  );

  server.post(
    '/api/v1/wol/devices/:id/wake',
    {
      schema: {
        tags: ['Wake-on-LAN'],
        summary: 'Send the Wake-on-LAN magic packet for a device.',
        response: { 200: wakeResponse, 404: errorResponse, 502: errorResponse },
      },
    },
    async (request, reply): Promise<WolWakeResult | { error: string }> => {
      const { id } = request.params as { id: string };
      const state = await wolStore.load();
      const device = state.devices.find((entry) => entry.id === id);
      if (!device) return reply.code(404).send({ error: 'Unknown device.' });
      const targets = device.broadcast ? [device.broadcast] : defaultBroadcastTargets();
      try {
        const outcome = await sendWakeBestPath(device.mac, targets);
        request.log.info({ device: device.name, via: outcome.via, targets: outcome.targets }, 'Wake-on-LAN packet sent');
        return { sent: true, deviceId: device.id, targets: outcome.targets, sentAt: new Date().toISOString() };
      } catch (error) {
        return reply.code(502).send({
          error: error instanceof Error ? error.message : 'Wake-on-LAN send failed.',
        });
      }
    },
  );
}
