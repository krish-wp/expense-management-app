import { useState, useEffect } from "react"
import { AdminLayout } from "./Layout"
import { api } from "../../api"
import { AdminTable, AdminTh, AdminId, AdminBadge, AdminDate } from "../../components/admin/AdminTable"
import { AdminPageHeader } from "../../components/admin/AdminPageHeader"
import { AdminConfirm } from "../../components/admin/AdminConfirm"
import { EmptyState } from "../../components/EmptyState"
import { Skeleton } from "../../components/Skeleton"
import { useToast } from "../../components/Toast"
import { Mail } from "lucide-react"

type Invitation = {
  id: string
  token: string
  inviterName: string
  expiresAt: string
  revokedAt: string | null
  expired: boolean
}

export function AdminInvitations() {
  const [invitations, setInvitations] = useState<Invitation[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [confirmRevoke, setConfirmRevoke] = useState<Invitation | null>(null)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const { showToast } = useToast()

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        setLoading(true)
        setError(null)
        const res = await api.adminGetInvitations(undefined, 50)
        if (!cancelled) {
          setInvitations(res.invitations)
          setNextCursor(res.nextCursor)
        }
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : "Failed to load invitations")
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  const handleRevoke = async () => {
    if (!confirmRevoke) return
    try {
      await api.adminRevokeInvitation(confirmRevoke.id)
      setInvitations((prev) =>
        prev.map((x) =>
          x.id === confirmRevoke.id ? { ...x, revokedAt: new Date().toISOString() } : x
        )
      )
      setConfirmRevoke(null)
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Action failed")
      setConfirmRevoke(null)
    }
  }

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return
    setLoadingMore(true)
    try {
      const res = await api.adminGetInvitations(nextCursor, 50)
      setInvitations((prev) => [...prev, ...res.invitations])
      setNextCursor(res.nextCursor)
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to load more invitations")
    } finally {
      setLoadingMore(false)
    }
  }

  if (loading) {
    return (
      <AdminLayout>
        <AdminPageHeader eyebrow="Invitation management" title="All invitations" />
        <div className="rounded-[1.5rem] border-0 bg-[#f3f2eb] p-4 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex gap-4">
              <Skeleton className="w-24 h-4" />
              <Skeleton className="flex-1 h-4" />
              <Skeleton className="w-20 h-4" />
            </div>
          ))}
        </div>
      </AdminLayout>
    )
  }

  if (error) {
    return (
      <AdminLayout>
        <AdminPageHeader eyebrow="Invitation management" title="All invitations" />
        <div className="rounded-[1.5rem] border-0 bg-[#991b1b]/10 p-6 text-[#991b1b]">
          <p className="font-semibold">Couldn't load invitations</p>
          <p className="mt-1 text-sm">{error}</p>
        </div>
      </AdminLayout>
    )
  }

  const statusOf = (inv: Invitation) => {
    if (inv.revokedAt) return { variant: "neutral" as const, label: "Revoked" }
    if (inv.expired) return { variant: "negative" as const, label: "Expired" }
    return { variant: "positive" as const, label: "Active" }
  }

  return (
    <AdminLayout>
      <AdminPageHeader
        eyebrow="Invitation management"
        title="All invitations"
        description="Manage all invitation tokens across YUNO."
      />

      {invitations.length === 0 ? (
        <div className="rounded-[1.5rem] border-0 bg-[#f3f2eb]">
          <EmptyState
            icon={Mail}
            title="No invitations yet"
            hint="Invitations will appear here when users invite friends."
          />
        </div>
      ) : (
        <>
        <AdminTable minWidth="720px" label="Invitations list">
          <thead>
            <tr>
              <AdminTh>Token</AdminTh>
              <AdminTh>Inviter</AdminTh>
              <AdminTh>Expires</AdminTh>
              <AdminTh>Status</AdminTh>
              <AdminTh>Actions</AdminTh>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eeece5]">
            {invitations.map((inv) => {
              const status = statusOf(inv)
              return (
                <tr key={inv.id} className="hover:bg-[#f8f7f1] transition-colors">
                  <td className="px-4 py-3">
                    <span className="text-sm font-mono text-[#59604f]">
                      {inv.token.slice(0, 12)}…
                    </span>
                    <div className="mt-0.5">
                      <AdminId id={inv.id} />
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-[#59604f]">{inv.inviterName}</td>
                  <td className="px-4 py-3">
                    <AdminDate value={inv.expiresAt} />
                  </td>
                  <td className="px-4 py-3">
                    <AdminBadge variant={status.variant}>{status.label}</AdminBadge>
                  </td>
                  <td className="px-4 py-3">
                    {!inv.revokedAt && !inv.expired ? (
                      <button
                        onClick={() => setConfirmRevoke(inv)}
                        className="rounded-lg px-3 py-1.5 text-xs font-semibold text-[#8e4236] hover:bg-[#8e4236]/10 active:scale-[.98] transition"
                      >
                        Revoke
                      </button>
                    ) : (
                      <span className="text-xs text-[#a0a399]">—</span>
                    )}
                  </td>
                </tr>
              )
            })}
          </tbody>
        </AdminTable>
        {nextCursor && (
          <div className="mt-4 flex justify-center">
            <button
              onClick={loadMore}
              disabled={loadingMore}
              className="rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-6 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] transition disabled:opacity-50"
            >
              {loadingMore ? "Loading…" : "Load more"}
            </button>
          </div>
        )}
      </>
      )}

      <AdminConfirm
        open={confirmRevoke !== null}
        title="Revoke invitation"
        description={
          confirmRevoke
            ? `Revoke the invitation token ${confirmRevoke.token.slice(0, 8)}…? The link will stop working immediately.`
            : ""
        }
        confirmLabel="Revoke"
        onConfirm={handleRevoke}
        onCancel={() => setConfirmRevoke(null)}
      />
    </AdminLayout>
  )
}
