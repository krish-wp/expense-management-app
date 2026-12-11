import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../../shared/prisma.js";
import { signToken } from "../../shared/jwt.js";

export const credentialsSchema = z.object({
  email: z.string().email().transform((e) => e.trim().toLowerCase()),
  password: z.string().min(6),
  name: z.string().trim().min(1).max(80).optional(),
});

export type Credentials = z.infer<typeof credentialsSchema>;

type AuthFailure = { status: 401 | 409; error: string };
type AuthSuccess = { status: 200 | 201; token: string; user: { id: string; email: string; name: string } };
export type AuthResult = AuthFailure | AuthSuccess;

function isFailure(r: AuthResult): r is AuthFailure {
  return "error" in r;
}

export async function signup(input: Credentials & { name: string }): Promise<AuthResult> {
  const { email, password, name } = input;

  const existing = await prisma.user.findUnique({ where: { email } });
  if (existing) {
    return { status: 409, error: "Email already registered" };
  }

  const passwordHash = await bcrypt.hash(password, 10);
  const user = await prisma.user.create({
    data: { email, passwordHash, name },
    select: { id: true, email: true, name: true },
  });

  return { status: 201, token: signToken(user.id), user };
}

export async function login(input: { email: string; password: string }): Promise<AuthResult> {
  const { email, password } = input;
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return { status: 401, error: "Invalid email or password" };
  }

  return {
    status: 200,
    token: signToken(user.id),
    user: { id: user.id, email: user.email, name: user.name },
  };
}

export { isFailure };

export async function me(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true },
  });
  if (!user) return null;
  return user;
}
