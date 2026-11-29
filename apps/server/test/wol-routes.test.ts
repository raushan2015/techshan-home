import Fastify, { type FastifyInstance } from 'fastify';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { registerWolRoutes } from '../src/modules/wol/routes';

/**
 * Route-level flow over the real handlers (inject, no HTTP): the
 * device list starts wherever previous runs left it, additions are
 * validated and normalised, removals round-trip. The suite removes
 * everything it adds. (Wake itself is not exercised here — it emits
 * real UDP packets; the packet layout is unit-tested separately.)
 */
let app: FastifyInstance;
const addedIds: string[] = [];

beforeAll(async () => {
  app = Fastify();
  await registerWolRoutes(app);
  await app.ready();
});

afterAll(async () => {
  for (const id of addedIds) {
    await app.inject({ method: 'DELETE', url: `/api/v1/wol/devices/${id}` });
  }
  await app.close();
});

describe('wake-on-lan routes', () => {
  it('adds a device, normalising the MAC, and lists it', async () => {
    const created = await app.inject({
      method: 'POST',
      url: '/api/v1/wol/devices',
      payload: { name: 'Test box', mac: 'aa-bb-cc-dd-ee-ff' },
    });
    expect(created.statusCode).toBe(201);
    const devices = created.json().devices;
    const device = devices.find((entry: { name: string }) => entry.name === 'Test box');
    expect(device).toBeDefined();
    expect(device.mac).toBe('AA:BB:CC:DD:EE:FF');
    expect(device.broadcast).toBeNull();
    addedIds.push(device.id);

    const listed = await app.inject({ method: 'GET', url: '/api/v1/wol/devices' });
    expect(listed.statusCode).toBe(200);
    expect(listed.json().devices.some((entry: { id: string }) => entry.id === device.id)).toBe(true);
  });

  it('rejects a malformed MAC and a bad broadcast override', async () => {
    const badMac = await app.inject({
      method: 'POST',
      url: '/api/v1/wol/devices',
      payload: { name: 'Nope', mac: 'not-a-mac-address' },
    });
    expect(badMac.statusCode).toBe(400);
    const badBroadcast = await app.inject({
      method: 'POST',
      url: '/api/v1/wol/devices',
      payload: { name: 'Nope', mac: 'AA:BB:CC:DD:EE:FF', broadcast: '999.1.1.1' },
    });
    expect(badBroadcast.statusCode).toBe(400);
  });

  it('404s when waking or removing an unknown device', async () => {
    const wake = await app.inject({ method: 'POST', url: '/api/v1/wol/devices/wol-nope/wake' });
    expect(wake.statusCode).toBe(404);
    const remove = await app.inject({ method: 'DELETE', url: '/api/v1/wol/devices/wol-nope' });
    expect(remove.statusCode).toBe(404);
  });
});
