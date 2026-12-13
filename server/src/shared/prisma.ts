import { setDefaultResultOrder } from "node:dns";
import { PrismaClient } from "@prisma/client";

// This machine's IPv6 route is broken; prefer IPv4 so Prisma never dials
// unreachable AAAA addresses (P1001 "Can't reach database server").
setDefaultResultOrder("ipv4first");

export const prisma = new PrismaClient();
