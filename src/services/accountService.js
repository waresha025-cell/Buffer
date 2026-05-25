import { prisma } from '../lib/prisma.js';
import { encrypt } from '../lib/crypto.js';

/**
 * Register one of your 7 Buffer accounts.
 * Token is stored encrypted; only the label and org id are visible.
 */
export async function addAccount({ label, accessToken, organizationId }) {
  return prisma.bufferAccount.create({
    data: {
      label,
      accessToken: encrypt(accessToken),
      organizationId,
    },
    select: { id: true, label: true, organizationId: true, status: true, createdAt: true },
  });
}

export async function listAccounts() {
  return prisma.bufferAccount.findMany({
    select: { id: true, label: true, organizationId: true, status: true, createdAt: true },
    orderBy: { id: 'asc' },
  });
}
