/**
 * Wake-on-LAN device list persistence: one small JSON document in the
 * app `data/` directory, same pattern as the planner store. Devices
 * are household machines the dashboard may wake (name + MAC, with an
 * optional per-device broadcast address override).
 *
 * File: wol-devices.json — WolDevices (see contracts)
 */
import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { wolDevicesSchema, type WolDevice, type WolDevices } from '@techshan/contracts/dashboard';

const dataDirectory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../../..', 'data');

let deviceCounter = 0;

/** Build a stored device from validated input. Pure. */
export function buildWolDevice(
  input: { name: string; mac: string; broadcast: string | null },
  at: Date = new Date(),
): WolDevice {
  return {
    id: `wol-${at.getTime()}-${(deviceCounter += 1)}`,
    name: input.name.trim(),
    mac: input.mac,
    broadcast: input.broadcast,
  };
}

export class WolStore {
  private readonly file: string;
  private readonly directory: string;
  private cache: WolDevices | undefined;

  constructor(directory: string = dataDirectory) {
    this.directory = directory;
    this.file = path.join(directory, 'wol-devices.json');
  }

  async load(): Promise<WolDevices> {
    if (this.cache) return this.cache;
    try {
      const raw = await readFile(this.file, 'utf8');
      const parsed = wolDevicesSchema.safeParse(JSON.parse(raw));
      this.cache = parsed.success ? parsed.data : { devices: [] };
    } catch {
      this.cache = { devices: [] };
    }
    return this.cache;
  }

  async add(device: WolDevice): Promise<WolDevices> {
    const state = await this.load();
    const next = { devices: [...state.devices, device] };
    await this.save(next);
    return next;
  }

  /** Returns the updated list, or null when the id is unknown. */
  async remove(id: string): Promise<WolDevices | null> {
    const state = await this.load();
    if (!state.devices.some((device) => device.id === id)) return null;
    const next = { devices: state.devices.filter((device) => device.id !== id) };
    await this.save(next);
    return next;
  }

  private async save(state: WolDevices): Promise<void> {
    await mkdir(this.directory, { recursive: true });
    const temporary = `${this.file}.tmp`;
    await writeFile(temporary, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
    await rename(temporary, this.file);
    this.cache = state;
  }
}

export const wolStore = new WolStore();
