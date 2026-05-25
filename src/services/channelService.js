import { prisma } from '../lib/prisma.js';
import { decrypt } from '../lib/crypto.js';
import { bufferClient } from '../lib/bufferClient.js';
import { ME_AND_CHANNELS } from '../graphql/queries.js';

/**
 * Pull the 3 channels for a single Buffer account and upsert them locally.
 * Run once per account on registration; rerun anytime channels change.
 */
export async function syncChannelsForAccount(accountId) {
  const account = await prisma.bufferAccount.findUniqueOrThrow({ where: { id: accountId } });
  const client = bufferClient(decrypt(account.accessToken));
  const data = await client.request(ME_AND_CHANNELS);

  const org = data.currentUser.organizations.find((o) => o.id === account.organizationId);
  if (!org) throw new Error(`Org ${account.organizationId} not found on token`);

  const upserted = [];
  for (const ch of org.channels) {
    upserted.push(
      await prisma.channel.upsert({
        where: { bufferChanId: ch.id },
        create: {
          bufferChanId: ch.id,
          service: ch.service,
          displayName: ch.name,
          accountId: account.id,
        },
        update: { service: ch.service, displayName: ch.name, accountId: account.id },
      }),
    );
  }
  return upserted;
}

export async function listChannels() {
  return prisma.channel.findMany({
    include: { account: { select: { label: true } } },
    orderBy: [{ accountId: 'asc' }, { id: 'asc' }],
  });
}
