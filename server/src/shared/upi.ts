export const UPI_ID_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/;

export function isValidUpiId(value: string): boolean {
  return UPI_ID_REGEX.test(value);
}

export type ParsedUpiId =
  | { ok: true; upiId: string | null }
  | { ok: false; error: string };

/** Trim and validate a UPI ID; null or blank clears the stored value. */
export function parseUpiId(raw: string | null | undefined): ParsedUpiId {
  if (raw === null || raw === undefined) {
    return { ok: true, upiId: null };
  }
  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, upiId: null };
  }
  if (!isValidUpiId(trimmed)) {
    return { ok: false, error: "Enter a valid UPI ID (e.g. name@bank)" };
  }
  return { ok: true, upiId: trimmed };
}
