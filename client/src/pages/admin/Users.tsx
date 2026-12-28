import { useState } from "react"
import { useAdmin } from "../../hooks/useAdmin"
import { AdminLayout } from "./Layout"
import { api } from "../../api"
import { AdminTable, AdminTh, AdminId, AdminBadge } from "../../components/admin/AdminTable"
import { AdminPageHeader } from "../../components/admin/AdminPageHeader"
import { EmptyState } from "../../components/EmptyState"
import { Skeleton } from "../../components/Skeleton"
import { useToast } from "../../components/Toast"
import { Users } from "lucide-react"

type ModalUser = { id: string; name: string; email: string; role: string }

export function AdminUsers() {
  const { stats, users, setUsers, nextCursor, loadMoreUsers, loading, error } = useAdmin()
  const { showToast } = useToast()
  const [roleModal, setRoleModal] = useState<{
    open: boolean
    user: ModalUser | null
  }>({ open: false, user: null })
  const [saving, setSaving] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)

  if (loading) {
    return (
      <AdminLayout>
        <AdminPageHeader eyebrow="User management" title="All users" />
        <div className="rounded-[1.5rem] border-0 bg-[#f3f2eb] p-4 space-y-3">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex gap-4">
              <Skeleton className="w-20 h-4" />
              <Skeleton className="w-32 h-4" />
              <Skeleton className="flex-1 h-4" />
              <Skeleton className="w-16 h-4" />
            </div>
          ))}
        </div>
      </AdminLayout>
    )
  }

  if (error) {
    return (
      <AdminLayout>
        <AdminPageHeader eyebrow="User management" title="All users" />
        <div className="rounded-[1.5rem] border-0 bg-[#991b1b]/10 p-6 text-[#991b1b]">
          <p className="font-semibold">Couldn't load users</p>
          <p className="mt-1 text-sm">{error}</p>
        </div>
      </AdminLayout>
    )
  }

  const handleSaveRole = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!roleModal.user) return
    const formData = new FormData(e.currentTarget)
    const role = formData.get("role") as "ADMIN" | "USER"
    setSaving(true)
    try {
      await api.adminUpdateUserRole(roleModal.user.id, role)
      const targetId = roleModal.user.id
      setUsers((prev) => prev.map((u) => (u.id === targetId ? { ...u, role } : u)))
      setRoleModal({ open: false, user: null })
      showToast("success", "Role updated")
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Action failed")
    } finally {
      setSaving(false)
    }
  }

  const loadMore = async () => {
    if (!nextCursor || loadingMore) return
    setLoadingMore(true)
    try {
      await loadMoreUsers()
    } catch (err) {
      showToast("error", err instanceof Error ? err.message : "Failed to load more users")
    } finally {
      setLoadingMore(false)
    }
  }

  return (
    <AdminLayout>
      <AdminPageHeader
        eyebrow="User management"
        title="All users"
        description={`${stats?.totalUsers ?? users.length} total users`}
      />

      {users.length === 0 ? (
        <div className="rounded-[1.5rem] border-0 bg-[#f3f2eb]">
          <EmptyState icon={Users} title="No users yet" hint="Users will appear here once they sign up." />
        </div>
      ) : (
        <>
        <AdminTable minWidth="720px" label="Users list">
          <thead>
            <tr>
              <AdminTh>ID</AdminTh>
              <AdminTh>Name</AdminTh>
              <AdminTh>Email</AdminTh>
              <AdminTh>Phone</AdminTh>
              <AdminTh>Role</AdminTh>
              <AdminTh>Actions</AdminTh>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eeece5]">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-[#f8f7f1] transition-colors">
                <td className="px-4 py-3">
                  <AdminId id={u.id} />
                </td>
                <td className="px-4 py-3">
                  <span className="font-semibold text-[#20231d]">{u.name}</span>
                </td>
                <td className="px-4 py-3 text-sm text-[#59604f]">{u.email}</td>
                <td className="px-4 py-3 text-sm tabular-nums text-[#59604f]">
                  {u.phone}
                </td>
                <td className="px-4 py-3">
                  <AdminBadge variant={u.role === "ADMIN" ? "negative" : "positive"}>
                    {u.role}
                  </AdminBadge>
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => setRoleModal({ open: true, user: u })}
                    className="rounded-lg px-3 py-1.5 text-xs font-semibold text-[#405424] hover:bg-[#526832]/10 active:scale-[.98] transition"
                  >
                    Edit role
                  </button>
                </td>
              </tr>
            ))}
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

      {/* Role change modal */}
      {roleModal.open && roleModal.user && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Change role"
        >
          <div className="rounded-[1.5rem] border-0 bg-[#f3f2eb] p-5 sm:p-6 w-full max-w-md shadow-none">
            <p className="text-[0.65rem] font-bold uppercase tracking-[0.14em] text-[#73766d]">
              Change role
            </p>
            <h2 className="mt-1 text-xl font-bold tracking-[-0.03em] text-[#1d201b]">
              {roleModal.user.name}
            </h2>
            <p className="mt-1 text-sm text-[#59604f]">{roleModal.user.email}</p>
            <form onSubmit={handleSaveRole} className="mt-5 space-y-3">
              <label
                htmlFor="role-select"
                className="block text-[0.65rem] font-bold uppercase tracking-[0.14em] text-[#73766d]"
              >
                New role
              </label>
              <select
                id="role-select"
                name="role"
                defaultValue={roleModal.user.role}
                className="rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-3 py-2.5 text-sm focus:border-[#20231d] focus:ring-2 focus:ring-[#20231d]/10 w-full"
              >
                <option value="USER">User</option>
                <option value="ADMIN">Admin</option>
              </select>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRoleModal({ open: false, user: null })}
                  disabled={saving}
                  className="rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-4 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#526832] px-4 py-2.5 text-sm font-bold text-white hover:bg-[#405424] active:scale-[.98] transition disabled:opacity-50"
                >
                  {saving ? "Saving…" : "Save role"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  )
}
