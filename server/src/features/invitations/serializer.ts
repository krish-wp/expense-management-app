export type SerializedInvitation = {
  id: string;
  token: string;
  expiresAt: string;
  revokedAt: string | null;
  createdAt: string;
  inviter: { id: string; name: string };
};

export type ResolvedInvitation = {
  valid: true;
  inviter: { id: string; name: string };
};

export function serializeInvitation(row: {
  id: string;
  token: string;
  expiresAt: Date;
  revokedAt: Date | null;
  createdAt: Date;
  inviter: { id: string; name: string };
}): SerializedInvitation {
  return {
    id: row.id,
    token: row.token,
    expiresAt: row.expiresAt.toISOString(),
    revokedAt: row.revokedAt?.toISOString() ?? null,
    createdAt: row.createdAt.toISOString(),
    inviter: row.inviter,
  };
}
