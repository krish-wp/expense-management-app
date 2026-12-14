/** PostgreSQL/Prisma `Int` maximum, expressed in paise. */
export const MAX_AMOUNT_PAISE = 2_147_483_647;

/** Equal split of integer paise. Remainder goes to the payer. */
export function splitEqual(amountPaise: number): {
  payerShare: number;
  otherShare: number;
} {
  const base = Math.floor(amountPaise / 2);
  return { payerShare: amountPaise - base, otherShare: base };
}
