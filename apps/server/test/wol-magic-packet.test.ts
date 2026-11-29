import { describe, expect, it } from 'vitest';
import { buildMagicPacket, formatMac, parseMac } from '../src/modules/wol/magic-packet';
import { defaultBroadcastTargets, directedBroadcast } from '../src/modules/wol/service';
import { buildWolDevice } from '../src/modules/wol/store';

describe('parseMac', () => {
  it('parses colon-separated MACs in any case', () => {
    expect(parseMac('AA:BB:CC:DD:EE:FF')).toEqual(Buffer.from([0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff]));
    expect(parseMac('aa:bb:cc:dd:ee:ff')).toEqual(Buffer.from([0xaa, 0xbb, 0xcc, 0xdd, 0xee, 0xff]));
  });

  it('parses dash-separated MACs', () => {
    expect(parseMac('00-11-22-33-44-55')).toEqual(Buffer.from([0x00, 0x11, 0x22, 0x33, 0x44, 0x55]));
  });

  it('rejects malformed input', () => {
    expect(parseMac('')).toBeNull();
    expect(parseMac('AA:BB:CC:DD:EE')).toBeNull();
    expect(parseMac('AA:BB:CC:DD:EE:FF:00')).toBeNull();
    expect(parseMac('GG:BB:CC:DD:EE:FF')).toBeNull();
    expect(parseMac('AABBCCDDEEFF')).toBeNull();
    expect(parseMac('AA.BB.CC.DD.EE.FF')).toBeNull();
  });

  it('formats back to canonical uppercase colon form', () => {
    const bytes = parseMac('a-b-c-d-e-f');
    expect(bytes).not.toBeNull();
    expect(formatMac(bytes as Buffer)).toBe('0A:0B:0C:0D:0E:0F');
  });
});

describe('buildMagicPacket', () => {
  it('builds the exact 102-byte packet: 6x 0xFF then the MAC x16', () => {
    const mac = Buffer.from([0x00, 0x11, 0x22, 0x33, 0x44, 0x55]);
    const packet = buildMagicPacket(mac);
    expect(packet.length).toBe(102);
    expect([...packet.subarray(0, 6)]).toEqual([0xff, 0xff, 0xff, 0xff, 0xff, 0xff]);
    for (let repeat = 0; repeat < 16; repeat += 1) {
      expect(packet.subarray(6 + repeat * 6, 12 + repeat * 6).equals(mac)).toBe(true);
    }
    // Byte-for-byte against an independently constructed expectation.
    const expected = Buffer.concat([Buffer.alloc(6, 0xff), ...Array.from({ length: 16 }, () => mac)]);
    expect(packet.equals(expected)).toBe(true);
  });

  it('refuses a non-6-byte MAC', () => {
    expect(() => buildMagicPacket(Buffer.from([1, 2, 3]))).toThrow();
  });
});

describe('directedBroadcast', () => {
  it('computes the subnet broadcast from address + netmask', () => {
    expect(directedBroadcast('192.168.0.158', '255.255.255.0')).toBe('192.168.0.255');
    expect(directedBroadcast('172.18.0.2', '255.255.0.0')).toBe('172.18.255.255');
    expect(directedBroadcast('10.0.0.5', '255.255.255.252')).toBe('10.0.0.7');
  });

  it('rejects malformed input', () => {
    expect(directedBroadcast('192.168.0', '255.255.255.0')).toBeNull();
    expect(directedBroadcast('999.168.0.1', '255.255.255.0')).toBeNull();
  });
});

describe('defaultBroadcastTargets', () => {
  it('prefers the WOL_BROADCAST env list when set', () => {
    expect(defaultBroadcastTargets({ WOL_BROADCAST: '192.168.0.255, 10.0.0.255' }, {})).toEqual([
      '192.168.0.255',
      '10.0.0.255',
    ]);
  });

  it('falls back to the limited broadcast plus interface directed broadcasts', () => {
    const interfaces = {
      eth0: [
        {
          address: '172.18.0.2',
          netmask: '255.255.0.0',
          family: 'IPv4' as const,
          internal: false,
          mac: '02:42:ac:12:00:02',
          cidr: '172.18.0.2/16',
        },
      ],
      lo: [
        {
          address: '127.0.0.1',
          netmask: '255.0.0.0',
          family: 'IPv4' as const,
          internal: true,
          mac: '00:00:00:00:00:00',
          cidr: '127.0.0.1/8',
        },
      ],
    };
    expect(defaultBroadcastTargets({}, interfaces)).toEqual(['255.255.255.255', '172.18.255.255']);
  });
});

describe('buildWolDevice', () => {
  it('trims the name and keeps the canonical MAC and broadcast', () => {
    const device = buildWolDevice({ name: '  Desktop  ', mac: 'AA:BB:CC:DD:EE:FF', broadcast: null });
    expect(device.name).toBe('Desktop');
    expect(device.mac).toBe('AA:BB:CC:DD:EE:FF');
    expect(device.broadcast).toBeNull();
    expect(device.id).toMatch(/^wol-/);
  });
});
