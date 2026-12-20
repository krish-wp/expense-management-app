import { PUBLIC_ORIGIN } from './api'

export const UPI_ID_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/

export function isValidUpiId(value: string): boolean {
  return UPI_ID_REGEX.test(value.trim())
}

function formatAmountPaise(amountPaise: number): string {
  const rupees = Math.floor(amountPaise / 100)
  const paise = amountPaise % 100
  return `${rupees}.${String(paise).padStart(2, '0')}`
}

/** Unique transaction reference per UPI payment attempt, required by UPI risk engines.
 * Alphanumeric only (no dashes) so all UPI apps accept it. */
function generateTxnRefId(): string {
  const raw =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(36).slice(2, 14)}`;
  return raw.replace(/-/g, '');
}

/** Short numeric transaction ID for UPI `tid` parameter (some apps expect digits only). */
function generateTid(): string {
  return `${Date.now()}${Math.floor(Math.random() * 1000)}`;
}

export function buildUpiUri(input: {
  upiId: string
  payeeName: string
  amountPaise: number
  note?: string
}): string {
  const upiId = input.upiId.trim()
  const payeeName = input.payeeName.trim()
  if (
    payeeName.length > 100 ||
    payeeName.split('').some((c) => {
      const code = c.charCodeAt(0)
      return code <= 0x1f || (code >= 0x7f && code <= 0x9f)
    })
  ) {
    throw new Error('Invalid payee name')
  }
  const amount = formatAmountPaise(input.amountPaise)

  const note = (input.note ?? '')
    .replace(/[^a-zA-Z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 45)
    .trim()

  const txnRefId = generateTxnRefId()
  const tid = generateTid()
  const url = encodeURIComponent(PUBLIC_ORIGIN)

  // URLSearchParams encodes spaces as '+', which some UPI apps reject.
  // encodeURIComponent encodes spaces as '%20'. The UPI id (pa) is already
  // validated by isValidUpiId (only unreserved chars + '@'), so it stays raw.
  // Use standard NPCI parameters (tr/tid) so UPI risk engines accept the link.
  // mode=UPI tells the receiving app this is a UPI payment intent.
  let query = `pa=${upiId}&pn=${encodeURIComponent(payeeName)}&am=${amount}&cu=INR&mode=UPI`
  if (note) query += `&tn=${encodeURIComponent(note)}`
  query += `&tid=${tid}&tr=${txnRefId}&url=${url}`

  return `upi://pay?${query}`
}
