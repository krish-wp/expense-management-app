/** Equal split of integer paise. Remainder goes to the payer. */
export function splitEqual(amountPaise: number): {
  payerShare: number;
  otherShare: number;
} {
  const base = Math.floor(amountPaise / 2);
  return { payerShare: amountPaise - base, otherShare: base };
}
