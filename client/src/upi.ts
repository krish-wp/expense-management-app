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
  const params = new URLSearchParams()
  params.set('pa', input.upiId.trim())
  params.set('pn', input.payeeName.trim())
  params.set('am', formatAmountPaise(input.amountPaise))
  params.set('cu', 'INR')

  const note = (input.note ?? '')
    .replace(/[^a-zA-Z0-9 ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 45)
    .trim()
  if (note) params.set('tn', note)

  return `upi://pay?${params.toString()}`
}
