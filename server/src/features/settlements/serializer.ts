export type SettlementUser = { id: string; email: string; name: string };
export type SettlementMethod = "UPI" | "CASH" | "OTHER";
export type SettlementStatus = "PENDING" | "CONFIRMED" | "REJECTED";

export type SettlementRecord = {
  id: string;
  friendshipId: string;
  payerId: string;
  payeeId: string;
  amountPaise: number;
  method: SettlementMethod;
  status: SettlementStatus;
  upiRefId: string | null;
  note: string | null;
  addedById: string;
  createdAt: Date;
  confirmedAt: Date | null;
  payer: SettlementUser;
  payee: SettlementUser;
  addedBy: SettlementUser;
};

export type SerializedSettlement = {
  id: string;
  friendshipId: string;
  payer: SettlementUser;
  payee: SettlementUser;
  amountPaise: number;
  method: SettlementMethod;
  status: SettlementStatus;
  upiRefId: string | null;
  note: string | null;
  addedBy: SettlementUser;
  createdAt: string;
  confirmedAt: string | null;
};

export function serializeSettlement(s: SettlementRecord): SerializedSettlement {
  return {
    id: s.id,
    friendshipId: s.friendshipId,
    payer: s.payer,
    payee: s.payee,
    amountPaise: s.amountPaise,
    method: s.method,
    status: s.status,
    upiRefId: s.upiRefId,
    note: s.note,
    addedBy: s.addedBy,
    createdAt: s.createdAt.toISOString(),
    confirmedAt: s.confirmedAt ? s.confirmedAt.toISOString() : null,
  };
}
