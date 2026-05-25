import { prisma } from '../lib/prisma.js';
import { decrypt } from '../lib/crypto.js';
import { bufferClient } from '../lib/bufferClient.js';
import { CREATE_SCHEDULED_POST } from '../graphql/mutations.js';
import { assertBudget, recordCall } from './rateLimit.js';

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
  const client = bufferClient(decrypt(account.accessToken));

  const result = await client.request(CREATE_SCHEDULED_POST, {
    organizationId: account.organizationId,
    channelIds: [channel.bufferChanId],
    text: content,
    dueAt: new Date(dueAt).toISOString(),
  });

  await recordCall(account.id);

  if (result.createPost.__typename === 'MutationError') {
    const failed = await prisma.scheduledPost.create({
      data: {
        channelId,
        content,
        dueAt: new Date(dueAt),
        status: 'failed',
        errorMessage: result.createPost.message,
      },
    });
    return { ok: false, post: failed, error: result.createPost.message };
  }

  const saved = await prisma.scheduledPost.create({
    data: {
      channelId,
      content,
      dueAt: new Date(dueAt),
      bufferPostId: result.createPost.post.id,
      status: 'sent',
    },
  });
  return { ok: true, post: saved };
}

export async function listQueue() {
  return prisma.scheduledPost.findMany({
    include: { channel: { include: { account: { select: { label: true } } } } },
    orderBy: { dueAt: 'asc' },
    take: 500,
  });
}
