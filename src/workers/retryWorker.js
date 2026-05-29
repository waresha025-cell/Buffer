import cron from 'node-cron';
import { prisma } from '../lib/prisma.js';
import { retryPost, MAX_ATTEMPTS } from '../services/schedulerService.js';

// Exponential backoff between attempts: 5m, 10m, 20m, 40m … capped at 6h.
const BASE_BACKOFF_MS = 5 * 60 * 1000;
const BACKOFF_CAP_MS = 6 * 60 * 60 * 1000;

/** Has this post waited long enough since its last attempt to try again? */
function isEligible(post, now) {
  if (!post.lastTriedAt) return true;
  const delay = Math.min(BASE_BACKOFF_MS * 2 ** (post.attempts - 1), BACKOFF_CAP_MS);
  return now - new Date(post.lastTriedAt).getTime() >= delay;
}

async function runRetryCycle() {
  const now = Date.now();

  // Only retry failures whose scheduled time is still in the future —
  // posts whose dueAt has passed can no longer be scheduled at Buffer.
  const failed = await prisma.scheduledPost.findMany({
    where: { status: 'failed', dueAt: { gt: new Date() } },
    orderBy: { dueAt: 'asc' },
    take: 50,
  });

  // Terminal: anything that exhausted its attempts gets cancelled and dropped.
  const maxedIds = failed.filter((p) => p.attempts >= MAX_ATTEMPTS).map((p) => p.id);
  if (maxedIds.length) {
    await prisma.scheduledPost.updateMany({
      where: { id: { in: maxedIds } },
      data: { status: 'cancelled', errorMessage: `Gave up after ${MAX_ATTEMPTS} attempts` },
    });
  }

  const eligible = failed.filter((p) => p.attempts < MAX_ATTEMPTS && isEligible(p, now));
  if (eligible.length === 0) {
    console.log(
      `[retryWorker] ${failed.length} failed post(s), 0 eligible this cycle` +
      (maxedIds.length ? ` (${maxedIds.length} cancelled)` : ''),
    );
    return;
  }

  let sent = 0;
  let stillFailed = 0;
  let skipped = 0;
  let deferred = 0;

  for (const post of eligible) {
    try {
      const res = await retryPost(post.id);
      if (res.ok) sent++;
      else if (res.skipped) skipped++;
      else stillFailed++;
    } catch (err) {
      // Rate-limit budget exhausted or DB hiccup — leave it for the next cycle.
      deferred++;
      console.warn(`[retryWorker] post ${post.id} deferred: ${err.message}`);
    }
  }

  console.log(
    `[retryWorker] tried ${eligible.length} → sent=${sent}, stillFailed=${stillFailed}, ` +
    `skipped=${skipped}, deferred=${deferred}`,
  );
}

cron.schedule('*/5 * * * *', () => {
  runRetryCycle().catch((err) => console.error('[retryWorker] cycle error:', err));
});

console.log('[retryWorker] started — checking for retries every 5 minutes');
