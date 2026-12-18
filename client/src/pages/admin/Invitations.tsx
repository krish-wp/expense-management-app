import { useState, useEffect } from "react"
import { requireAdminUser } from "../../hooks/useAdmin"
import { useAuth } from "../../auth"
import { AdminLayout } from "./Layout"
import { api } from "../../api"

export function AdminInvitations() {
  const { user } = useAuth()
  const [invitations, setInvitations] = useState<any[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  if (!requireAdminUser(user, () => {})) {
    return null
  }

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        setLoading(true)
        setError(null)
        const res = await api.adminGetInvitations(undefined, 50)
        if (!cancelled) {
          setInvitations(res.invitations)
        }
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "Failed to load invitations")
        }
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    load()
    return () => { cancelled = true }
  }, [])

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-64">
          <span className="text-[#59604f]">Loading invitations…</span>
        </div>
      </AdminLayout>
    )
  }

  if (error) {
    return (
      <AdminLayout>
        <div className="p-6 rounded-lg border border-[#fecaca] bg-[#fef2f2] text-[#991b1b]">
          {error}
        </div>
      </AdminLayout>
    )
  }

  return (
    <AdminLayout>
      <div className="flex items-center justify-between mb-6">
        <div>
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[#73766d]">
            Invitation Management
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.04em] text-[#1d201b]">
            All Invitations
          </h1>
        </div>
        <p className="text-sm text-[#59604f]">
          Manage all invitation tokens across YUNO.
        </p>
      </div>

      <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] overflow-hidden">
        <table className="w-full text-left">
          <thead>
            <tr>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Invitation ID
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Token
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Inviter
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Expires At
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Status
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eeece5]">
            {invitations.map((inv) => (
              <tr key={inv.id} className="hover:bg-[#f8f7f1]">
                <td className="px-4 py-3">
                  <span className="text-sm tabular-nums text-[#59604f] font-mono">{inv.id}</span>
                </td>
                <td className="px-4 py-3">
                  <span className="text-sm tabular-nums text-[#59604f] font-mono">
                    {inv.token?.slice(0, 12)}…
                  </span>
                </td>
                <td className="px-4 py-3 text-sm text-[#59604f]">{inv.inviterName}</td>
                <td className="px-4 py-3 text-sm text-[#59604f]">
                  {new Date(inv.expiresAt).toLocaleString()}
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold ${
                    inv.revokedAt
                      ? "bg-[#e5e3db] text-[#73766d]"
                      : inv.expired
                        ? "bg-[#f2a99c] text-[#8e4236]"
                        : "bg-[#edf6da] text-[#405424]"
                  }`}>
                    {inv.revokedAt ? "Revoked" : inv.expired ? "Expired" : "Active"}
                  </span>
                </td>
                <td className="px-4 py-3">
                  {!inv.revokedAt && !inv.expired && (
                    <button
                      onClick={() => {
                        if (
                          window.confirm(
                            `Revoke invitation token ${inv.token.slice(0, 8)}…?`
                          )
                        ) {
                          api.adminRevokeInvitation(inv.id).then(() => {
                            setInvitations(
                              invitations.map((x) =>
                                x.id === inv.id
                                  ? { ...x, revokedAt: new Date().toISOString() }
                                  : x
                              )
                            )
                          })
                        }
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#8e4236] hover:bg-[#f2a99c] active:scale-[.98] transition"
                    >
                      Revoke
                    </button>
                  )}
                  {inv.revokedAt && (
                    <span className="text-xs text-[#73766d]">Revoked</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminLayout>
  )
}
