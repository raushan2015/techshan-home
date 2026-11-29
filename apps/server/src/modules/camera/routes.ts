/**
 * REST routes for the camera widget, under `/api/v1/camera`:
 * masked settings (the source URL is a secret and never returned)
 * and the JPEG frame endpoint the card polls.
 */
import type { FastifyInstance } from 'fastify';
import { cameraSettingsUpdateSchema, type CameraSettingsView } from '@techshan/contracts/dashboard';
import { cameraSettingsStore, cameraSettingsView, classifyCameraSource } from './settings.js';
import { getCameraFrame, invalidateCameraFrameCache } from './frame.js';

const errorResponse = {
  type: 'object',
  properties: { error: { type: 'string' } },
  required: ['error'],
} as const;

const nullableString = { anyOf: [{ type: 'string' }, { type: 'null' }] } as const;

const settingsResponse = {
  type: 'object',
  properties: {
    configured: { type: 'boolean' },
    name: { type: 'string' },
    sourceKind: { anyOf: [{ type: 'string', enum: ['rtsp', 'snapshot'] }, { type: 'null' }] },
    sourceSummary: nullableString,
    updatedAt: nullableString,
  },
  required: ['configured', 'name', 'sourceKind', 'sourceSummary', 'updatedAt'],
} as const;

export async function registerCameraRoutes(server: FastifyInstance): Promise<void> {
  server.get(
    '/api/v1/camera/settings',
    {
      schema: {
        tags: ['Camera'],
        summary: 'Camera settings (masked — the source URL is never returned).',
        response: { 200: settingsResponse },
      },
    },
    async (): Promise<CameraSettingsView> => cameraSettingsView(await cameraSettingsStore.load()),
  );

  server.put(
    '/api/v1/camera/settings',
    {
      schema: {
        tags: ['Camera'],
        summary: 'Save the camera (name + rtsp:// or snapshot http(s) source URL).',
        response: { 200: settingsResponse, 400: errorResponse },
      },
    },
    async (request, reply): Promise<CameraSettingsView | { error: string }> => {
      const parsed = cameraSettingsUpdateSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({ error: 'A camera needs a name and a source URL.' });
      }
      if (!classifyCameraSource(parsed.data.sourceUrl)) {
        return reply.code(400).send({
          error: 'Source URL must start with rtsp:// (stream) or http(s):// (snapshot image).',
        });
      }
      const stored = {
        name: parsed.data.name.trim(),
        sourceUrl: parsed.data.sourceUrl.trim(),
        updatedAt: new Date().toISOString(),
      };
      await cameraSettingsStore.save(stored);
      invalidateCameraFrameCache();
      return cameraSettingsView(stored);
    },
  );

  server.delete(
    '/api/v1/camera/settings',
    {
      schema: {
        tags: ['Camera'],
        summary: 'Remove the camera configuration.',
        response: { 200: settingsResponse },
      },
    },
    async (): Promise<CameraSettingsView> => {
      await cameraSettingsStore.clear();
      invalidateCameraFrameCache();
      return cameraSettingsView(null);
    },
  );

  server.get(
    '/api/v1/camera/frame',
    {
      schema: {
        tags: ['Camera'],
        summary: 'One JPEG frame from the configured camera.',
        response: { 502: errorResponse, 503: errorResponse },
      },
    },
    async (request, reply) => {
      const settings = await cameraSettingsStore.load();
      if (!settings) return reply.code(503).send({ error: 'No camera configured.' });
      try {
        const frame = await getCameraFrame(settings);
        return reply
          .header('content-type', frame.contentType)
          .header('cache-control', 'no-store')
          .header('x-content-type-options', 'nosniff')
          .send(frame.body);
      } catch (error) {
        return reply.code(502).send({
          error: error instanceof Error ? error.message : 'Camera frame grab failed.',
        });
      }
    },
  );
}
