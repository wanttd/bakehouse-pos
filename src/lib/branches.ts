import "server-only";
import { prisma } from "./prisma";

export async function getActiveBranchIds(): Promise<string[]> {
  const branches = await prisma.branch.findMany({
    where: { isActive: true },
    select: { id: true },
  });
  return branches.map((b) => b.id);
}
