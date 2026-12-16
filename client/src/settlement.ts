import type { SettlementMethod } from './api'

export function settlementMethodLabel(method: SettlementMethod): string {
  if (method === 'UPI') return 'UPI'
  if (method === 'CASH') return 'Cash'
  return 'Other'
}
