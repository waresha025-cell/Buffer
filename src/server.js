import Fastify from 'fastify';
import cors from '@fastify/cors';
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { env } from './config/env.js';

import accountRoutes from './routes/accounts.js';
import channelRoutes from './routes/channels.js';
import scheduleRoutes from './routes/schedule.js';
import queueRoutes from './routes/queue.js';

const app = Fastify({ logger: { level: env.LOG_LEVEL } });

await app.register(cors, { origin: true });

const publicDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public');

// Dashboard assets are served WITHOUT the admin key — a browser can't attach
// custom headers on plain navigation. The dashboard itself then sends the key
// with every API call (fetch). Everything else stays behind the admin gate.
const PUBLIC_PATHS = new Set(['/', '/index.html', '/app.js', '/styles.css', '/health']);

const STATIC_FILES = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/index.html': ['index.html', 'text/html; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8'],
  '/styles.css': ['styles.css', 'text/css; charset=utf-8'],
};

// Tiny admin-key auth — replace with proper auth before exposing publicly.
app.addHook('onRequest', async (req, reply) => {
  const path = req.url.split('?')[0];
  if (PUBLIC_PATHS.has(path)) return;
  const provided = req.headers['x-admin-key'];
  if (provided !== env.ADMIN_API_KEY) {
    reply.code(401).send({ error: 'unauthorized' });
  }
});

app.get('/health', async () => ({ status: 'ok' }));

// Serve the static dashboard (no build step required).
for (const [route, [file, type]] of Object.entries(STATIC_FILES)) {
  app.get(route, async (_req, reply) => {
    try {
      const body = await readFile(join(publicDir, file));
      reply.type(type).send(body);
    } catch {
      reply.code(404).send({ error: 'not found' });
    }
  });
}

await app.register(accountRoutes);
await app.register(channelRoutes);
await app.register(scheduleRoutes);
await app.register(queueRoutes);

app.listen({ port: env.PORT, host: '0.0.0.0' }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
