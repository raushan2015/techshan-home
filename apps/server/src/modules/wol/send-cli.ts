/**
 * One-shot Wake-on-LAN sender, run inside the throwaway host-network
 * helper container (see helper.ts): `node send-cli.js <mac> <targets>`
 * where targets is a comma-separated broadcast list. Sends the magic
 * packet on both WoL ports and prints the delivered "address:port"
 * list as JSON. Exit code 0 only when at least one send succeeded.
 */
import { sendWake } from './service.js';

const mac = process.argv[2] ?? '';
const targets = (process.argv[3] ?? '')
  .split(',')
  .map((entry) => entry.trim())
  .filter(Boolean);

try {
  const sent = await sendWake(mac, targets);
  process.stdout.write(`${JSON.stringify({ sent })}\n`);
} catch (error) {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`);
  process.exit(1);
}
