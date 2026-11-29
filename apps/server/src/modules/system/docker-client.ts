/**
 * Minimal Docker Engine API client over the unix socket.
 *
 * The dashboard only needs three calls — list containers, and start /
 * stop / restart — so instead of pulling in a Docker SDK this speaks
 * HTTP directly to /var/run/docker.sock with node's http module
 * (socketPath). Response shaping is a pure function (parseDockerContainers)
 * so it can be unit-tested with fixtures.
 */
import { request } from 'node:http';
import type { SystemDockerContainer } from '@techshan/contracts/dashboard';

export type DockerAction = 'start' | 'stop' | 'restart';

export const DOCKER_ACTIONS: DockerAction[] = ['start', 'stop', 'restart'];

const DOCKER_REQUEST_TIMEOUT_MS = 5_000;

export class DockerClientError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 502) {
    super(message);
    this.name = 'DockerClientError';
    this.statusCode = statusCode;
  }
}

type RawDockerContainer = {
  Id?: unknown;
  Names?: unknown;
  Image?: unknown;
  State?: unknown;
  Status?: unknown;
};

/**
 * Shape the Engine API's GET /containers/json payload into contract
 * containers. `selfHostname` is this process's own hostname — inside a
 * container that is the short container id, which is how the dashboard
 * recognises (and protects) its own container. Pure.
 */
export function parseDockerContainers(payload: unknown, selfHostname: string): SystemDockerContainer[] {
  if (!Array.isArray(payload)) return [];
  const containers: SystemDockerContainer[] = [];
  for (const raw of payload as RawDockerContainer[]) {
    if (typeof raw?.Id !== 'string' || !raw.Id) continue;
    const names = Array.isArray(raw.Names) ? raw.Names : [];
    const firstName = typeof names[0] === 'string' ? names[0] : '';
    const name = firstName.replace(/^\//, '') || raw.Id.slice(0, 12);
    containers.push({
      id: raw.Id,
      name,
      image: typeof raw.Image === 'string' ? raw.Image : '',
      state: typeof raw.State === 'string' ? raw.State : 'unknown',
      status: typeof raw.Status === 'string' ? raw.Status : '',
      isSelf: (selfHostname.length > 0 && raw.Id.startsWith(selfHostname)) || name === 'techshan-home',
    });
  }
  // Running containers first, then alphabetical — a stable, scannable list.
  return containers.sort((a, b) => {
    if ((a.state === 'running') !== (b.state === 'running')) return a.state === 'running' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
}

function dockerSocketRequest(socketPath: string, method: string, path: string): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const req = request({ socketPath, method, path, timeout: DOCKER_REQUEST_TIMEOUT_MS }, (res) => {
      const chunks: Buffer[] = [];
      res.on('data', (chunk: Buffer) => chunks.push(chunk));
      res.on('end', () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8') }));
    });
    req.on('timeout', () => req.destroy(new Error('Docker request timed out')));
    req.on('error', (error) => reject(new DockerClientError(`Cannot reach Docker: ${error.message}`)));
    req.end();
  });
}

export async function listDockerContainers(socketPath: string, selfHostname: string): Promise<SystemDockerContainer[]> {
  const { status, body } = await dockerSocketRequest(socketPath, 'GET', '/containers/json?all=1');
  if (status !== 200) throw new DockerClientError(`Docker list failed with HTTP ${status}`);
  let payload: unknown;
  try {
    payload = JSON.parse(body);
  } catch {
    throw new DockerClientError('Docker returned an unreadable container list');
  }
  return parseDockerContainers(payload, selfHostname);
}

/**
 * POST one lifecycle action. Docker answers 204 on success and 304 when
 * the container is already in the requested state — both are fine.
 */
export async function runDockerContainerAction(socketPath: string, id: string, action: DockerAction): Promise<void> {
  const { status, body } = await dockerSocketRequest(socketPath, 'POST', `/containers/${encodeURIComponent(id)}/${action}`);
  if (status === 204 || status === 304) return;
  if (status === 404) throw new DockerClientError('Container not found', 404);
  let message = `Docker ${action} failed with HTTP ${status}`;
  try {
    const parsed = JSON.parse(body) as { message?: unknown };
    if (typeof parsed.message === 'string' && parsed.message) message = parsed.message;
  } catch { /* keep the generic message */ }
  throw new DockerClientError(message, status >= 400 && status < 600 ? status : 502);
}
