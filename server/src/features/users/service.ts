import { prisma } from "../../shared/prisma.js";

export type SearchResult = { user: { id: string; email: string; name: string } | null };

export async function searchByEmail(me: string, email: string): Promise<SearchResult> {
  const user = await prisma.user.findUnique({
    where: { email },
    select: { id: true, email: true, name: true },
  });

  if (!user || user.id === me) {
    return { user: null };
  }

  return { user };
}
