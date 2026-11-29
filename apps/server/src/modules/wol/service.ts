/**
 * Wake-on-LAN sending: hand the magic packet to the kernel as UDP
 * datagrams on ports 9 (discard, the WoL standard) and 7 (echo, the
 * other port many NICs listen on).
 *
 * Broadcast targets, in order:
 *  1. A per-device broadcast override, when one is stored.
 *  2. Otherwise the module default list: the `WOL_BROADCAST`
 *     environment variable (comma-separated) when set — the deployed
 *     compose file sets it to the home LAN's directed broadcast
 *     (192.168.0.255), because from inside the app's Docker bridge
 *     network that address is routed by the host onto the LAN, while
 *     the interface-derived broadcasts below only cover the
 *     container's own bridge subnet.
 *  3. Otherwise 255.255.255.255 plus the directed broadcast of every
 *     local IPv4 interface, derived from address + netmask.
 *
 * Sending proves the datagram was handed to the socket; whether it
 * egresses onto the physical LAN is a host-network property. That
 * distinction turned out to matter: tcpdump on the host showed a
 * direct send from the container never leaves on the LAN interface
 * (the host consumes its own subnet's directed broadcast locally),
 * so wakes prefer the host-network helper container (helper.ts) and
 * use this direct send only as a fallback.
 */
import { createSocket } from 'node:dgram';
import { networkInterfaces } from 'node:os';
import { buildMagicPacket, parseMac } from './magic-packet.js';

export const WOL_PORTS: readonly number[] = [9, 7];

/** Directed broadcast address for an IPv4 address + netmask. Pure. */
export function directedBroadcast(address: string, netmask: string): string | null {
  const addr = address.split('.').map(Number);
  const mask = netmask.split('.').map(Number);
  if (addr.length !== 4 || mask.length !== 4) return null;
  if ([...addr, ...mask].some((part) => !Number.isInteger(part) || part < 0 || part > 255)) return null;
  return addr.map((part, index) => (part | (~mask[index] & 0xff)) & 0xff).join('.');
}

/** The default broadcast target list (see the module comment). Pure apart from env/interfaces. */
export function defaultBroadcastTargets(
  env: NodeJS.ProcessEnv = process.env,
  interfaces: ReturnType<typeof networkInterfaces> = networkInterfaces(),
): string[] {
  const configured = (env.WOL_BROADCAST ?? '')
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean);
  if (configured.length > 0) return [...new Set(configured)];

  const targets = new Set<string>(['255.255.255.255']);
  for (const entries of Object.values(interfaces)) {
    for (const entry of entries ?? []) {
      if (entry.family !== 'IPv4' || entry.internal) continue;
      const broadcast = directedBroadcast(entry.address, entry.netmask);
      if (broadcast) targets.add(broadcast);
    }
  }
  return [...targets];
}

function sendOnce(packet: Buffer, address: string, port: number): Promise<void> {
  return new Promise((resolve, reject) => {
    const socket = createSocket('udp4');
    socket.once('error', (error) => {
      socket.close();
      reject(error);
    });
    socket.bind(() => {
      socket.setBroadcast(true);
      socket.send(packet, port, address, (error) => {
        socket.close();
        if (error) reject(error);
        else resolve();
      });
    });
  });
}

/**
 * Send the magic packet for `mac` to every target on both WoL ports.
 * Resolves with the "address:port" list that accepted the datagram;
 * rejects only when every send failed.
 */
export async function sendWake(mac: string, targets: string[]): Promise<string[]> {
  const bytes = parseMac(mac);
  if (!bytes) throw new Error(`Invalid MAC address: ${mac}`);
  const packet = buildMagicPacket(bytes);
  const sent: string[] = [];
  const errors: string[] = [];
  for (const address of targets) {
    for (const port of WOL_PORTS) {
      try {
        await sendOnce(packet, address, port);
        sent.push(`${address}:${port}`);
      } catch (error) {
        errors.push(`${address}:${port}: ${error instanceof Error ? error.message : String(error)}`);
      }
    }
  }
  if (sent.length === 0) {
    throw new Error(`Wake-on-LAN send failed (${errors.join('; ')})`);
  }
  return sent;
}

export interface WakeOutcome {
  targets: string[];
  via: 'host-helper' | 'direct';
}

/**
 * Wake via the host-network helper (provably egresses on the LAN),
 * falling back to a direct socket send when Docker is unreachable.
 * Rejects only when both paths fail.
 */
export async function sendWakeBestPath(mac: string, targets: string[]): Promise<WakeOutcome> {
  const { sendWakeViaHelper } = await import('./helper.js');
  try {
    const sent = await sendWakeViaHelper(mac, targets);
    return { targets: sent, via: 'host-helper' };
  } catch (helperError) {
    try {
      const sent = await sendWake(mac, targets);
      return { targets: sent, via: 'direct' };
    } catch (directError) {
      throw new Error(
        `Wake failed via helper (${helperError instanceof Error ? helperError.message : String(helperError)}) ` +
          `and directly (${directError instanceof Error ? directError.message : String(directError)})`,
      );
    }
  }
}
