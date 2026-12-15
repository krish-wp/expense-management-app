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

/**
 * Custom split: the non-payer's share is given exactly; the payer absorbs
 * the remainder so payerShare + otherShare always equals amountPaise.
 */
export function splitCustom(
  amountPaise: number,
  otherSharePaise: number,
): { payerShare: number; otherShare: number } {
  return { payerShare: amountPaise - otherSharePaise, otherShare: otherSharePaise };
}

/** A custom split is valid when the non-payer's share is an integer in [0, amount]. */
export function isValidCustomSplit(
  amountPaise: number,
  otherSharePaise: number,
): boolean {
  return (
    Number.isInteger(otherSharePaise) &&
    otherSharePaise >= 0 &&
    otherSharePaise <= amountPaise
  );
}
