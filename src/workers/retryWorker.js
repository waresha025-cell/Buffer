import cron from 'node-cron';
import { prisma } from '../lib/prisma.js';

// Runs every 5 minutes — picks up posts marked 'failed' that are still in the future
// and retries them. Skeleton only: real retry logic to be added.
cron.schedule('*/5 * * * *', async () => {
  const stuck = await prisma.scheduledPost.findMany({
    where: { status: 'failed', dueAt: { gt: new Date() } },
    take: 20,
  });
  // TODO: re-route through schedulerService.schedulePost with backoff.
  console.log(`[retryWorker] ${stuck.length} posts pending retry`);
});

console.log('[retryWorker] started');
