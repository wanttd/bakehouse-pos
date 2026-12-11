import { PrismaClient, type Prisma } from "@prisma/client";

const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

export function isCloudflareWorkersRuntime(): boolean {
  return typeof (globalThis as { WebSocketPair?: unknown }).WebSocketPair !== "undefined";
}

async function createPrismaClient(): Promise<PrismaClient> {
  if (isCloudflareWorkersRuntime()) {
    try {
      const { getCloudflareContext } = await import("@opennextjs/cloudflare");
      const context = getCloudflareContext();
      const d1 = (context.env as { DB?: unknown }).DB;
      if (d1) {
        const { PrismaD1 } = await import("@prisma/adapter-d1");
        return new PrismaClient({ adapter: new PrismaD1(d1 as never) });
      }
    } catch (error) {
      console.error("Gagal menginisialisasi Prisma dengan D1:", error);
    }
  }

  return new PrismaClient();
}

export const prisma = globalForPrisma.prisma ?? (await createPrismaClient());

if (process.env.NODE_ENV !== "production") globalForPrisma.prisma = prisma;

/**
 * D1 tidak mendukung interactive transaction. Di Cloudflare operasi dijalankan
 * berurutan (validasi stok tetap dilakukan per langkah, sehingga stok tidak
 * pernah minus); di lokal tetap memakai transaksi atomik Prisma.
 */
export async function withTransaction<T>(
  fn: (db: Prisma.TransactionClient) => Promise<T>
): Promise<T> {
  if (isCloudflareWorkersRuntime()) {
    return fn(prisma as unknown as Prisma.TransactionClient);
  }
  return prisma.$transaction(fn);
}
