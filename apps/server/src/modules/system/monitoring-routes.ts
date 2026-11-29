/**
 * REST routes for server monitoring. Registered under `/api/v1/system/*`
 * (the health/dashboard routes live in this module's routes.ts).
 * Handlers stay thin: sampling in service.ts, Docker in docker.ts.
 */
import type { FastifyInstance } from 'fastify';
import {
  systemDockerActionSchema,
  systemDockerResponseSchema,
  systemStatsResponseSchema,
} from '@techshan/contracts/dashboard';
import { getSystemStatsResponse } from './service.js';
import { DockerActionError, getDockerStatus, runDockerAction } from './docker.js';

const errorResponse = {
  type: 'object',
  properties: { error: { type: 'string' } },
  required: ['error'],
} as const;

const nullableNumber = { anyOf: [{ type: 'number' }, { type: 'null' }] } as const;
const nullableString = { anyOf: [{ type: 'string' }, { type: 'null' }] } as const;

const statsObject = {
  type: 'object',
  properties: {
    sampledAt: { type: 'string' },
    cpuPercent: nullableNumber,
    coreCount: { type: 'number' },
    perCoreCpuPercent: { type: 'array', items: nullableNumber },
    loadAverage: { type: 'array', items: { type: 'number' } },
    memory: {
      type: 'object',
      properties: {
        totalBytes: { type: 'number' },
        usedBytes: { type: 'number' },
        availableBytes: { type: 'number' },
        percent: { type: 'number' },
      },
      required: ['totalBytes', 'usedBytes', 'availableBytes', 'percent'],
    },
    uptimeSeconds: { type: 'number' },
    disks: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          mount: { type: 'string' },
          label: { type: 'string' },
          totalBytes: { type: 'number' },
          usedBytes: { type: 'number' },
          percent: { type: 'number' },
        },
        required: ['mount', 'label', 'totalBytes', 'usedBytes', 'percent'],
      },
    },
    network: {
      type: 'object',
      properties: {
        interface: { type: 'string' },
        rxBytesPerSec: nullableNumber,
        txBytesPerSec: nullableNumber,
      },
      required: ['interface', 'rxBytesPerSec', 'txBytesPerSec'],
    },
    processScope: { type: 'string', enum: ['host', 'container'] },
    processes: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          pid: { type: 'number' },
          name: { type: 'string' },
          cpuPercent: nullableNumber,
          memoryBytes: { type: 'number' },
        },
        required: ['pid', 'name', 'cpuPercent', 'memoryBytes'],
      },
    },
  },
  required: ['sampledAt', 'cpuPercent', 'coreCount', 'perCoreCpuPercent', 'loadAverage', 'memory', 'uptimeSeconds', 'disks', 'network', 'processScope', 'processes'],
} as const;

const statsResponse = {
  type: 'object',
  properties: {
    current: { anyOf: [statsObject, { type: 'null' }] },
    history: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          time: { type: 'string' },
          cpuPercent: nullableNumber,
          memoryPercent: { type: 'number' },
          rxBytesPerSec: nullableNumber,
          txBytesPerSec: nullableNumber,
        },
        required: ['time', 'cpuPercent', 'memoryPercent', 'rxBytesPerSec', 'txBytesPerSec'],
      },
    },
  },
  required: ['current', 'history'],
} as const;

const dockerResponse = {
  type: 'object',
  properties: {
    available: { type: 'boolean' },
    error: nullableString,
    containers: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          image: { type: 'string' },
          state: { type: 'string' },
          status: { type: 'string' },
          isSelf: { type: 'boolean' },
        },
        required: ['id', 'name', 'image', 'state', 'status', 'isSelf'],
      },
    },
  },
  required: ['available', 'error', 'containers'],
} as const;

export async function registerSystemRoutes(server: FastifyInstance) {
  server.get('/api/v1/system/stats', {
    schema: {
      tags: ['System'],
      summary: 'Get live server statistics',
      description:
        'Latest host sample (CPU, memory, load, uptime, disks, network) plus the rolling 30-minute history. CPU and memory describe the host; the process list is scoped to this container and labelled via processScope.',
      response: { 200: { description: 'Current server statistics and history.', ...statsResponse } },
    },
  }, async () => systemStatsResponseSchema.parse(await getSystemStatsResponse()));

  server.get('/api/v1/system/docker', {
    schema: {
      tags: ['System'],
      summary: 'List Docker containers',
      description: 'Containers known to the host Docker daemon, via the mounted unix socket. Reports available:false when the socket is not mounted.',
      response: { 200: { description: 'Docker availability and container list.', ...dockerResponse } },
    },
  }, async () => systemDockerResponseSchema.parse(await getDockerStatus()));

  server.post('/api/v1/system/docker/:id/action', {
    schema: {
      tags: ['System'],
      summary: 'Start, stop or restart a Docker container',
      description:
        'Runs one lifecycle action and returns the refreshed container list. The dashboard container itself cannot be stopped or restarted through this endpoint.',
      response: {
        200: { description: 'The refreshed container list after the action.', ...dockerResponse },
        400: { description: 'Invalid action or a guarded container.', ...errorResponse },
        404: { description: 'No such container.', ...errorResponse },
        502: { description: 'The Docker daemon rejected the action.', ...errorResponse },
        503: { description: 'Docker is unavailable.', ...errorResponse },
      },
    },
  }, async (request, reply) => {
    const { id } = request.params as { id: string };
    const parsed = systemDockerActionSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Action must be one of: start, stop, restart.' });
    }
    try {
      const result = await runDockerAction(id, parsed.data.action);
      return systemDockerResponseSchema.parse(result);
    } catch (error) {
      if (error instanceof DockerActionError) {
        return reply.code(error.statusCode).send({ error: error.message });
      }
      throw error;
    }
  });
}
