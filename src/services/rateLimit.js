import { prisma } from '../lib/prisma.js';

// Conservative defaults — tune to the limits you actually observe per token.
// (Buffer doesn't publish hard free-tier API numbers, so we stay modest.)
const LIMITS = {
  PER_15M: 60,
  PER_24H: 1000,
};

const WINDOW_15M_MS = 15 * 60 * 1000;
const WINDOW_24H_MS = 24 * 60 * 60 * 1000;

/**
 * Rolls the rate-limit windows forward if they've elapsed, zeroing the
 * matching counter. Returns the up-to-date account row.
 */
async function refreshWindows(accountId, now = new Date()) {
  const account = await prisma.bufferAccount.findUniqueOrThrow({ where: { id: accountId } });

  const data = {};
  let { rateLimit15m, rateLimit24h } = account;

  if (now - account.window15mStart >= WINDOW_15M_MS) {
    data.rateLimit15m = 0;
    data.window15mStart = now;
    rateLimit15m = 0;
  }
  if (now - account.window24hStart >= WINDOW_24H_MS) {
    data.rateLimit24h = 0;
    data.window24hStart = now;
    rateLimit24h = 0;
  }

  if (Object.keys(data).length === 0) return account;

  return prisma.bufferAccount.update({ where: { id: accountId }, data });
}

/**
 * Checks whether the given account has rate-limit budget.
 * Throws if exhausted or disabled; returns the (window-refreshed) account otherwise.
 */
export async function assertBudget(accountId) {
  const account = await refreshWindows(accountId);

  if (account.status === 'disabled') {
    throw new Error(`Account "${account.label}" is disabled`);
  }
  if (account.rateLimit15m >= LIMITS.PER_15M) {
    throw new Error(`Rate limit (15m) hit for account "${account.label}"`);
  }
  if (account.rateLimit24h >= LIMITS.PER_24H) {
    throw new Error(`Rate limit (24h) hit for account "${account.label}"`);
  }
  return account;
}

/** Increments both window counters after a successful API call. */
export async function recordCall(accountId) {
  await prisma.bufferAccount.update({
    where: { id: accountId },
    data: {
      rateLimit15m: { increment: 1 },
      rateLimit24h: { increment: 1 },
    },
  });
}

export function getLimits() {
  return { ...LIMITS };
}
