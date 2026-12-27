import { Prisma } from "@prisma/client";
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

export type GetUserResult =
  | { status: 404; error: string }
  | { status: 200; user: { id: string; email: string; name: string } };

/** Public profile for invite links — id, name, email only. */
export async function getUserById(id: string): Promise<GetUserResult> {
  const user = await prisma.user.findUnique({
    where: { id },
    select: { id: true, email: true, name: true },
  });
  if (!user) return { status: 404, error: "User not found" };
  return { status: 200, user };
}

type ProfileUser = {
  id: string;
  email: string;
  name: string;
  phone: string;
  upiId: string | null;
};

type UpdateResult = { user: ProfileUser } | { error: string };

export async function updateMe(
  me: string,
  input: { name?: string; phone?: string },
): Promise<UpdateResult> {
  if (input.phone !== undefined) {
    const existing = await prisma.user.findUnique({
      where: { phone: input.phone },
      select: { id: true },
    });
    if (existing && existing.id !== me) {
      return { error: "Mobile number already registered — one account per number" };
    }
  }

  const user = await prisma.user
    .update({
      where: { id: me },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.phone !== undefined ? { phone: input.phone } : {}),
      },
      select: { id: true, email: true, name: true, phone: true, upiId: true },
    })
    .catch((err: unknown) => {
      if (
        err instanceof Prisma.PrismaClientKnownRequestError &&
        err.code === "P2002"
      ) {
        return null as unknown as { id: string; email: string; name: string; phone: string; upiId: string | null };
      }
      throw err;
    });

  if (!user) {
    return { error: "Mobile number already registered — one account per number" };
  }

  return { user };
}

export async function updateUpi(
  me: string,
  upiId: string | null,
): Promise<{ user: ProfileUser }> {
  const existing = await prisma.user.findUnique({
    where: { id: me },
    select: { upiId: true },
  });
  if (!existing) {
    throw new Error("User not found");
  }
  if (existing.upiId === upiId) {
    // No change — return the current record without a write.
    const user = await prisma.user.findUnique({
      where: { id: me },
      select: { id: true, email: true, name: true, phone: true, upiId: true },
    });
    if (!user) throw new Error("User not found");
    return { user };
  }

  const user = await prisma.user.update({
    where: { id: me },
    data: { upiId },
    select: { id: true, email: true, name: true, phone: true, upiId: true },
  });
  return { user };
}
