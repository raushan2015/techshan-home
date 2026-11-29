/**
 * Host-network helper sender for Wake-on-LAN.
 *
 * Why this exists (verified with tcpdump on the host during Phase 5):
 * a UDP datagram to the LAN directed broadcast (192.168.0.255) sent
 * from inside the app's Docker bridge network is delivered to the
 * host's own stack and never transmitted on the LAN interface — the
 * sleeping machine never sees it. A packet originating in the host's
 * network namespace egresses normally.
 *
 * So a wake runs a throwaway container from the app's own image with
 * `NetworkMode: host`, executing the module's send-cli (the same
 * packet code), then auto-removes itself. The app already holds the
 * Docker socket for the Server page, so no new privilege is added.
 * When the Docker API is unreachable the caller falls back to a
 * direct socket send (which at least reaches the container subnet).
 */
import { request } from 'node:http';
import { WOL_PORTS } from './service.js';

const DOCKER_SOCKET = '/var/run/docker.sock';
const HELPER_TIMEOUT_MS = 25_000;

export function helperImage(env: NodeJS.ProcessEnv = process.env): string {
  return env.WOL_HELPER_IMAGE || 'techshan-home:local';
}

/** The Engine API create body for the one-shot sender container. Pure. */
export function buildHelperCreateBody(image: string, mac: string, targets: string[]): Record<string, unknown> {
  return {
    Image: image,
    Cmd: ['node', 'apps/server/dist/modules/wol/send-cli.js', mac, targets.join(',')],
    HostConfig: { NetworkMode: 'host', AutoRemove: true },
    Labels: { 'techshan.purpose': 'wol-send' },
  };
}

/** The "address:port" list a successful helper run delivers to. Pure. */
export function helperSentList(targets: string[]): string[] {
  return targets.flatMap((address) => WOL_PORTS.map((port) => `${address}:${port}`));
}

function dockerJsonRequest(
  method: string,
  path: string,
  body?: Record<string, unknown>,
  timeoutMs: number = HELPER_TIMEOUT_MS,
): Promise<{ status: number; body: string }> {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : undefined;
    const req = request(
      {
        socketPath: DOCKER_SOCKET,
        method,
        path,
        timeout: timeoutMs,
        headers: payload
          ? { 'content-type': 'application/json', 'content-length': Buffer.byteLength(payload) }
          : undefined,
      },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (chunk: Buffer) => chunks.push(chunk));
        res.on('end', () => resolve({ status: res.statusCode ?? 0, body: Buffer.concat(chunks).toString('utf8') }));
      },
    );
    req.on('timeout', () => req.destroy(new Error('Docker request timed out')));
    req.on('error', (error) => reject(new Error(`Cannot reach Docker: ${error.message}`)));
    if (payload) req.write(payload);
    req.end();
  });
}

/**
 * Send the magic packet from the host network namespace via a
 * throwaway helper container. Resolves with the delivered target
 * list; rejects when Docker or the helper fails.
 */
export async function sendWakeViaHelper(mac: string, targets: string[]): Promise<string[]> {
  const name = `wol-send-${Date.now()}`;
  const created = await dockerJsonRequest(
    'POST',
    `/containers/create?name=${encodeURIComponent(name)}`,
    buildHelperCreateBody(helperImage(), mac, targets),
  );
  if (created.status !== 201) {
    throw new Error(`Docker create failed (HTTP ${created.status}): ${created.body.slice(0, 200)}`);
  }
  const { Id } = JSON.parse(created.body) as { Id: string };
  try {
    const started = await dockerJsonRequest('POST', `/containers/${Id}/start`);
    if (started.status !== 204 && started.status !== 304) {
      throw new Error(`Docker start failed (HTTP ${started.status})`);
    }
    const waited = await dockerJsonRequest('POST', `/containers/${Id}/wait`);
    if (waited.status !== 200) throw new Error(`Docker wait failed (HTTP ${waited.status})`);
    const { StatusCode } = JSON.parse(waited.body) as { StatusCode: number };
    if (StatusCode !== 0) throw new Error(`Wake helper exited with code ${StatusCode}`);
    return helperSentList(targets);
  } catch (error) {
    // AutoRemove only fires after a start; make sure nothing lingers.
    await dockerJsonRequest('DELETE', `/containers/${Id}?force=true`, undefined, 5000).catch(() => undefined);
    throw error;
  }
}
