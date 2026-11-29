/**
 * Wake-on-LAN magic packets: 6 bytes of 0xFF followed by the target
 * MAC address repeated 16 times — 102 bytes total. Pure functions so
 * the byte layout can be unit-tested exactly.
 */

/**
 * Parse a MAC address written with `:` or `-` separators (any case,
 * 1–2 hex digits per octet). Returns the 6 bytes, or null when the
 * input is not a well-formed MAC.
 */
export function parseMac(input: string): Buffer | null {
  const parts = input.trim().replace(/-/g, ':').split(':');
  if (parts.length !== 6) return null;
  const bytes: number[] = [];
  for (const part of parts) {
    if (!/^[0-9a-fA-F]{1,2}$/.test(part)) return null;
    bytes.push(Number.parseInt(part, 16));
  }
  return Buffer.from(bytes);
}

/** Canonical display form: uppercase, colon-separated. */
export function formatMac(bytes: Buffer): string {
  return [...bytes].map((byte) => byte.toString(16).padStart(2, '0').toUpperCase()).join(':');
}

/** Build the 102-byte magic packet for a 6-byte MAC address. */
export function buildMagicPacket(mac: Buffer): Buffer {
  if (mac.length !== 6) throw new Error('MAC address must be exactly 6 bytes');
  const packet = Buffer.alloc(6 + 16 * 6);
  packet.fill(0xff, 0, 6);
  for (let repeat = 0; repeat < 16; repeat += 1) {
    mac.copy(packet, 6 + repeat * 6);
  }
  return packet;
}
