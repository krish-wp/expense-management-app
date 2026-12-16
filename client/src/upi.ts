export const UPI_ID_REGEX = /^[a-zA-Z0-9.\-_]{2,256}@[a-zA-Z]{2,64}$/

export function isValidUpiId(value: string): boolean {
  return UPI_ID_REGEX.test(value.trim())
}

function formatAmountPaise(amountPaise: number): string {
  const rupees = Math.floor(amountPaise / 100)
  const paise = amountPaise % 100
  return `${rupees}.${String(paise).padStart(2, '0')}`
}

export function buildUpiUri(input: {
  upiId: string
  payeeName: string
  amountPaise: number
  note?: string
}): string {
  const upiId = input.upiId.trim()
  const payeeName = input.payeeName.trim()
  const amount = formatAmountPaise(input.amountPaise)

  const note = (input.note ?? '')
    .replace(/[^a-zA-Z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 45)
    .trim()

  // URLSearchParams encodes spaces as '+', which some UPI apps reject.
  // encodeURIComponent encodes spaces as '%20'. The UPI id (pa) is already
  // validated by isValidUpiId (only unreserved chars + '@'), so it stays raw.
  let query = `pa=${upiId}&pn=${encodeURIComponent(payeeName)}&am=${amount}&cu=INR`
  if (note) query += `&tn=${encodeURIComponent(note)}`

  return `upi://pay?${query}`
}
