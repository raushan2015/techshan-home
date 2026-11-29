import { describe, expect, it } from 'vitest';
import { buildHelperCreateBody, helperImage, helperSentList } from '../src/modules/wol/helper';

describe('buildHelperCreateBody', () => {
  it('runs the send-cli in a host-network, auto-removing container from the app image', () => {
    const body = buildHelperCreateBody('techshan-home:local', 'AA:BB:CC:DD:EE:FF', ['192.168.0.255']);
    expect(body.Image).toBe('techshan-home:local');
    expect(body.Cmd).toEqual([
      'node',
      'apps/server/dist/modules/wol/send-cli.js',
      'AA:BB:CC:DD:EE:FF',
      '192.168.0.255',
    ]);
    expect(body.HostConfig).toEqual({ NetworkMode: 'host', AutoRemove: true });
  });
});

describe('helperImage', () => {
  it('defaults to the compose image name and honours the env override', () => {
    expect(helperImage({})).toBe('techshan-home:local');
    expect(helperImage({ WOL_HELPER_IMAGE: 'custom:tag' })).toBe('custom:tag');
  });
});

describe('helperSentList', () => {
  it('expands targets across both WoL ports', () => {
    expect(helperSentList(['192.168.0.255'])).toEqual(['192.168.0.255:9', '192.168.0.255:7']);
  });
});
