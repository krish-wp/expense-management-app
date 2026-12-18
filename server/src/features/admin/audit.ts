/**
 * Structured audit log for admin destructive actions.
 * Emits one JSON line to console.info so the platform log drain can
 * index it — no DB table, keeps the audit trail in scope.
 */
export function logAdminAction(
  actorId: string,
  action: string,
  targetId: string,
  detail?: Record<string, unknown>,
): void {
  console.info(
    JSON.stringify({
      type: "admin_action",
      actorId,
      action,
      targetId,
      detail,
      at: new Date().toISOString(),
    }),
  );
}
