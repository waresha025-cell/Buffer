import { prisma } from '../lib/prisma.js';

// TODO: tune to actual Buffer free-tier numbers (per 15-min / 24h).
// Keeping conservative defaults until empirically verified.
const LIMITS = {
  PER_15M: 60,
  PER_24H: 1000,
};

/**
 * Checks whether the given account has rate-limit budget.
 * Throws if exhausted; returns the (refreshed) account row otherwise.
 */
export async function assertBudget(accountId) {
  // TODO: implement window reset logic based on lastResetAt.
  const account = await prisma.bufferAccount.findUniqueOrThrow({ where: { id: accountId } });
  if (account.rateLimit15m >= LIMITS.PER_15M) {
    throw new Error(`Rate limit (15m) hit for account ${account.label}`);
  }
  return account;
}

export async function recordCall(accountId) {
  await prisma.bufferAccount.update({
    where: { id: accountId },
    data: {
      rateLimit15m: { increment: 1 },
      rateLimit24h: { increment: 1 },
    },
  });
}
