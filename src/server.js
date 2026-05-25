import Fastify from 'fastify';
import cors from '@fastify/cors';
import { env } from './config/env.js';

import accountRoutes from './routes/accounts.js';
import channelRoutes from './routes/channels.js';
import scheduleRoutes from './routes/schedule.js';
import queueRoutes from './routes/queue.js';

const app = Fastify({ logger: { level: env.LOG_LEVEL } });

await app.register(cors, { origin: true });

// Tiny admin-key auth — replace with proper auth before exposing publicly.
app.addHook('onRequest', async (req, reply) => {
  if (req.url === '/health') return;
  const provided = req.headers['x-admin-key'];
  if (provided !== env.ADMIN_API_KEY) {
    reply.code(401).send({ error: 'unauthorized' });
  }
});

app.get('/health', async () => ({ status: 'ok' }));

await app.register(accountRoutes);
await app.register(channelRoutes);
await app.register(scheduleRoutes);
await app.register(queueRoutes);

app.listen({ port: env.PORT, host: '0.0.0.0' }).catch((err) => {
  app.log.error(err);
  process.exit(1);
});
