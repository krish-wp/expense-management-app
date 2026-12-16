import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "../../shared/prisma.js";
import { signToken } from "../../shared/jwt.js";

export const credentialsSchema = z.object({
  email: z.string().email().transform((e) => e.trim().toLowerCase()),
  password: z.string().min(6),
  name: z.string().trim().min(1).max(80).optional(),
  phone: z.string().trim().min(1).max(20).optional(),
});

export type Credentials = z.infer<typeof credentialsSchema>;

export const signupSchema = z.object({
  email: z.string().email().transform((e) => e.trim().toLowerCase()),
  password: z.string().min(8),
  name: z.string().trim().min(1).max(80),
  phone: z.string().trim().min(1).max(20),
});

export type SignupInput = z.infer<typeof signupSchema>;

type AuthFailure = { status: 400 | 401 | 409; error: string };
type AuthSuccess = {
  status: 200 | 201;
  token: string;
  user: {
    id: string;
    email: string;
    name: string;
    phone: string;
    upiId: string | null;
  };
};
export type AuthResult = AuthFailure | AuthSuccess;

function isFailure(r: { status: number }): r is AuthFailure {
  return "error" in r;
}

/** Normalize to a 10-digit Indian mobile number, or null if invalid. */
export function normalizePhone(raw: string): string | null {
  let p = raw.trim().replace(/[\s\-().]/g, "");
  if (p.startsWith("+91")) p = p.slice(3);
  else if (p.startsWith("91") && p.length === 12) p = p.slice(2);
  else if (p.startsWith("0") && p.length === 11) p = p.slice(1);
  if (!/^[6-9]\d{9}$/.test(p)) return null;
  return p;
}

export async function signup(
  input: Credentials & { name: string; phone: string },
): Promise<AuthResult> {
  const { email, password, name } = input;

  const phone = normalizePhone(input.phone);
  if (!phone) {
    return {
      status: 400,
      error: "Enter a valid 10-digit mobile number",
    };
  }

  const existingEmail = await prisma.user.findUnique({ where: { email } });
  if (existingEmail) {
    return { status: 409, error: "Email already registered" };
  }

  const existingPhone = await prisma.user.findUnique({ where: { phone } });
  if (existingPhone) {
    return {
      status: 409,
      error: "Mobile number already registered — one account per number",
    };
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const user = await prisma.user.create({
    data: { email, phone, passwordHash, name },
    select: { id: true, email: true, name: true, phone: true, upiId: true },
  });

  return { status: 201, token: signToken(user.id), user };
}

export async function login(input: {
  email: string;
  password: string;
}): Promise<AuthResult> {
  const { email, password } = input;
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return { status: 401, error: "Invalid email or password" };
  }

  return {
    status: 200,
    token: signToken(user.id),
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      phone: user.phone,
      upiId: user.upiId,
    },
  };
}

export { isFailure };

export async function me(userId: string) {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, email: true, name: true, phone: true, upiId: true },
  });
  if (!user) return null;
  return user;
}

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<AuthFailure | { status: 200; ok: true }> {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
    return { status: 401, error: "Current password is incorrect" };
  }
  const passwordHash = await bcrypt.hash(newPassword, 12);
  await prisma.user.update({ where: { id: userId }, data: { passwordHash } });
  return { status: 200, ok: true };
}
