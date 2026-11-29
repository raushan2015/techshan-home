import { describe, expect, it } from 'vitest';
import { parseDockerContainers } from '../src/modules/system/docker-client';
import { resolveContainer } from '../src/modules/system/docker';

const HOSTNAME = '84c700c86dcb';

const PAYLOAD = [
  {
    Id: 'f00df00df00df00df00df00df00df00df00df00df00df00df00df00df00df00d',
    Names: ['/old-worker'],
    Image: 'worker:1.0',
    State: 'exited',
    Status: 'Exited (0) 2 hours ago',
  },
  {
    Id: '84c700c86dcb1234567890abcdef1234567890abcdef1234567890abcdef12',
    Names: ['/techshan-home'],
    Image: 'techshan-home:local',
    State: 'running',
    Status: 'Up 13 minutes (healthy)',
  },
  {
    Id: 'aaaa1111222233334444555566667777888899990000aaaabbbbccccdddd',
    Names: ['/immich-server'],
    Image: 'ghcr.io/immich-app/immich-server:release',
    State: 'running',
    Status: 'Up 3 days',
  },
];

describe('parseDockerContainers', () => {
  it('shapes the Engine API payload, running first, names unslashed', () => {
    const containers = parseDockerContainers(PAYLOAD, HOSTNAME);
    expect(containers.map((c) => c.name)).toEqual(['immich-server', 'techshan-home', 'old-worker']);
    expect(containers[1]).toMatchObject({
      image: 'techshan-home:local',
      state: 'running',
      status: 'Up 13 minutes (healthy)',
    });
  });

  it('marks the dashboard container as self via the hostname id prefix', () => {
    const containers = parseDockerContainers(PAYLOAD, HOSTNAME);
    expect(containers.find((c) => c.name === 'techshan-home')?.isSelf).toBe(true);
    expect(containers.find((c) => c.name === 'immich-server')?.isSelf).toBe(false);
  });

  it('marks a container named techshan-home as self even without a hostname match', () => {
    const containers = parseDockerContainers(PAYLOAD, 'unrelated-host');
    expect(containers.find((c) => c.name === 'techshan-home')?.isSelf).toBe(true);
  });

  it('ignores malformed entries and non-array payloads', () => {
    expect(parseDockerContainers([{ Names: ['/no-id'] }, null, 'junk'], HOSTNAME)).toEqual([]);
    expect(parseDockerContainers({ not: 'an array' }, HOSTNAME)).toEqual([]);
    expect(parseDockerContainers(null, HOSTNAME)).toEqual([]);
  });
});

describe('resolveContainer', () => {
  const containers = parseDockerContainers(PAYLOAD, HOSTNAME);

  it('resolves exact ids and unique 12+ character prefixes', () => {
    expect(resolveContainer(containers, PAYLOAD[1].Id)?.name).toBe('techshan-home');
    expect(resolveContainer(containers, '84c700c86dcb')?.name).toBe('techshan-home');
  });

  it('rejects unknown ids and too-short prefixes', () => {
    expect(resolveContainer(containers, 'deadbeefdeadbeef')).toBeNull();
    expect(resolveContainer(containers, '84c700')).toBeNull();
  });
});
