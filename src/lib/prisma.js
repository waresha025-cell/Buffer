import { PrismaClient } from '@prisma/client';

// Singleton — Prisma should not be instantiated per request.
export const prisma = new PrismaClient();
