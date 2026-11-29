/**
 * Docker service: availability, container list and guarded actions.
 *
 * The Engine API is reached over /var/run/docker.sock, which compose
 * mounts into this container. When the socket is absent the endpoints
 * still answer — with available:false — so the Server page can explain
 * instead of failing.
 *
 * Guard rails for actions (this dashboard is LAN-only, but containers
 * are the host's lifeline): the id must resolve to a listed container,
 * and the dashboard's OWN container can never be stopped or restarted
 * from here — that would take the dashboard itself down mid-request.
 */
import { existsSync } from 'node:fs';
import { hostname } from 'node:os';
import type { SystemDockerResponse } from '@techshan/contracts/dashboard';
import {
  DOCKER_ACTIONS,
  DockerClientError,
  listDockerContainers,
  runDockerContainerAction,
  type DockerAction,
} from './docker-client.js';

export const DOCKER_SOCKET_PATH = process.env.DOCKER_SOCKET_PATH ?? '/var/run/docker.sock';

/** The HTTP statuses the action endpoint is contractually allowed to return. */
export type DockerActionStatus = 400 | 404 | 502 | 503;

export class DockerActionError extends Error {
  statusCode: DockerActionStatus;

  constructor(message: string, statusCode: DockerActionStatus) {
    super(message);
    this.name = 'DockerActionError';
    this.statusCode = statusCode;
  }
}

export async function getDockerStatus(): Promise<SystemDockerResponse> {
  if (!existsSync(DOCKER_SOCKET_PATH)) {
    return {
      available: false,
      error: 'Docker socket is not mounted in this container, so containers cannot be listed or controlled.',
      containers: [],
    };
  }
  try {
    const containers = await listDockerContainers(DOCKER_SOCKET_PATH, hostname());
    return { available: true, error: null, containers };
  } catch (error) {
    return {
      available: false,
      error: error instanceof Error ? error.message : 'Docker is unavailable.',
      containers: [],
    };
  }
}

/**
 * Find the listed container an id refers to (exact id, or a unique
 * prefix of at least 12 characters — the short-id form). Pure.
 */
export function resolveContainer<T extends { id: string }>(containers: T[], id: string): T | null {
  const exact = containers.find((container) => container.id === id);
  if (exact) return exact;
  if (id.length < 12) return null;
  const matches = containers.filter((container) => container.id.startsWith(id));
  return matches.length === 1 ? matches[0] : null;
}

export async function runDockerAction(id: string, action: DockerAction): Promise<SystemDockerResponse> {
  if (!DOCKER_ACTIONS.includes(action)) {
    throw new DockerActionError(`Unsupported Docker action: ${action}`, 400);
  }
  const before = await getDockerStatus();
  if (!before.available) {
    throw new DockerActionError(before.error ?? 'Docker is unavailable.', 503);
  }
  const target = resolveContainer(before.containers, id);
  if (!target) throw new DockerActionError('Container not found', 404);
  if (target.isSelf && action !== 'start') {
    throw new DockerActionError('This is the dashboard container itself — stopping or restarting it from here would take the dashboard down.', 400);
  }
  try {
    await runDockerContainerAction(DOCKER_SOCKET_PATH, target.id, action);
  } catch (error) {
    if (error instanceof DockerClientError) {
      // Daemon-side failures (conflicts, daemon errors) surface as 502;
      // only a genuine unknown container stays a 404.
      throw new DockerActionError(error.message, error.statusCode === 404 ? 404 : 502);
    }
    throw error;
  }
  return getDockerStatus();
}
