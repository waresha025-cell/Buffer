import { prisma } from '../lib/prisma.js';
import { decrypt } from '../lib/crypto.js';
import { bufferClient } from '../lib/bufferClient.js';
import { CREATE_SCHEDULED_POST } from '../graphql/mutations.js';
import { assertBudget, recordCall } from './rateLimit.js';

export const MAX_ATTEMPTS = 5;

/**
 * Sends a post to Buffer for the given account/channel and returns Buffer's
 * raw result. Centralised so both schedulePost and retryPost behave identically.
 */
async function sendToBuffer(account, channel, content, dueAt) {
  const client = bufferClient(decrypt(account.accessToken));
  return client.request(CREATE_SCHEDULED_POST, {
    organizationId: account.organizationId,
    channelIds: [channel.bufferChanId],
    text: content,
    dueAt: new Date(dueAt).toISOString(),
  });
}

/**
 * CORE FUNCTION.
 * Routes a post to the correct Buffer account based on the channel.
 *
 * @param {Object} params
 * @param {number} params.channelId  - local Channel.id
 * @param {string} params.content
 * @param {Date|string} params.dueAt - ISO datetime
 */
export async function schedulePost({ channelId, content, dueAt }) {
  const channel = await prisma.channel.findUniqueOrThrow({
    where: { id: channelId },
    include: { account: true },
  });

  const account = await assertBudget(channel.accountId);
  const result = await sendToBuffer(account, channel, content, dueAt);
  await recordCall(account.id);

  const base = {
    channelId,
    content,
    dueAt: new Date(dueAt),
    attempts: 1,
    lastTriedAt: new Date(),
  };

  if (result.createPost.__typename === 'MutationError') {
    const failed = await prisma.scheduledPost.create({
      data: { ...base, status: 'failed', errorMessage: result.createPost.message },
    });
    return { ok: false, post: failed, error: result.createPost.message };
  }

  const saved = await prisma.scheduledPost.create({
    data: { ...base, status: 'sent', bufferPostId: result.createPost.post.id },
  });
  return { ok: true, post: saved };
}

/**
 * Retries a single previously-failed post in place (no duplicate rows).
 * - Skips posts that aren't 'failed' or have exhausted MAX_ATTEMPTS.
 * - Re-checks rate-limit budget; throws if exhausted so the caller can defer.
 *
 * @param {number} postId - local ScheduledPost.id
 */
export async function retryPost(postId) {
  const post = await prisma.scheduledPost.findUniqueOrThrow({
    where: { id: postId },
    include: { channel: { include: { account: true } } },
  });

  if (post.status !== 'failed') {
    return { ok: false, skipped: true, reason: `status is "${post.status}"` };
  }
  if (post.attempts >= MAX_ATTEMPTS) {
    const cancelled = await prisma.scheduledPost.update({
      where: { id: postId },
      data: { status: 'cancelled', errorMessage: `Gave up after ${post.attempts} attempts` },
    });
    return { ok: false, skipped: true, reason: 'max attempts reached', post: cancelled };
  }

  const account = post.channel.account;
  // Throws if the account is out of budget — let the worker defer to next cycle.
  await assertBudget(account.id);

  let result;
  try {
    result = await sendToBuffer(account, post.channel, post.content, post.dueAt);
  } catch (err) {
    // Network / transport error — count the attempt and keep it 'failed'.
    const updated = await prisma.scheduledPost.update({
      where: { id: postId },
      data: { attempts: { increment: 1 }, lastTriedAt: new Date(), errorMessage: err.message },
    });
    return { ok: false, post: updated, error: err.message };
  }

  await recordCall(account.id);

  if (result.createPost.__typename === 'MutationError') {
    const updated = await prisma.scheduledPost.update({
      where: { id: postId },
      data: {
        attempts: { increment: 1 },
        lastTriedAt: new Date(),
        status: 'failed',
        errorMessage: result.createPost.message,
      },
    });
    return { ok: false, post: updated, error: result.createPost.message };
  }

  const updated = await prisma.scheduledPost.update({
    where: { id: postId },
    data: {
      attempts: { increment: 1 },
      lastTriedAt: new Date(),
      status: 'sent',
      bufferPostId: result.createPost.post.id,
      errorMessage: null,
    },
  });
  return { ok: true, post: updated };
}

export async function listQueue() {
  return prisma.scheduledPost.findMany({
    include: { channel: { include: { account: { select: { label: true } } } } },
    orderBy: { dueAt: 'asc' },
    take: 500,
  });
}
