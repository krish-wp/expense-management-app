import { useState } from "react"
import { useAdmin, requireAdminUser } from "../../hooks/useAdmin"
import { useAuth } from "../../auth"
import { AdminLayout } from "./Layout"
import { api } from "../../api"

type ModalUser = { id: string; name: string; email: string; role: string }

export function AdminUsers() {
  const { user } = useAuth()
  const { stats, users, loading, error } = useAdmin()

  // All hooks must be called before any early return
  const [roleModal, setRoleModal] = useState<{
    open: boolean
    user: ModalUser | null
  }>({ open: false, user: null })
  const [saving, setSaving] = useState(false)

  if (!requireAdminUser(user, () => {})) {
    return null
  }

  if (loading) {
    return (
      <AdminLayout>
        <div className="flex items-center justify-center h-64">
          <span className="text-[#59604f]">Loading users…</span>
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

  const handleEditRole = (u: typeof users[number]) => {
    setRoleModal({ open: true, user: u })
  }

  const handleSaveRole = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    if (!roleModal.user) return
    const formData = new FormData(e.currentTarget as HTMLFormElement)
    const role = formData.get("role") as "ADMIN" | "USER"
    setSaving(true)
    try {
      await api.adminUpdateUserRole(roleModal.user.id, role)
      setRoleModal({ open: false, user: null })
    } catch (err) {
      alert(err instanceof Error ? err.message : "Failed to update role")
    } finally {
      setSaving(false)
    }
  }

  return (
    <AdminLayout>
      <div className="flex items-center justify-between mb-6">
        <div>
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.2em] text-[#73766d]">
            User Management
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-[-0.04em] text-[#1d201b]">
            All Users
          </h1>
        </div>
        <p className="text-sm text-[#59604f]">
          {stats?.totalUsers} total users
        </p>
      </div>

      <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] overflow-hidden">
        <table className="w-full text-left">
          <thead>
            <tr>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                ID
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Name
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Email
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Phone
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Role
              </th>
              <th className="px-4 py-3 text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d] border-b border-[#e5e3db]">
                Actions
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#eeece5]">
            {users.map((u) => (
              <tr key={u.id} className="hover:bg-[#f8f7f1]">
                <td className="px-4 py-3">
                  <span className="text-sm tabular-nums text-[#59604f] font-mono">{u.id}</span>
                </td>
                <td className="px-4 py-3">
                  <span className="font-semibold text-[#20231d]">{u.name}</span>
                </td>
                <td className="px-4 py-3 text-sm text-[#59604f]">{u.email}</td>
                <td className="px-4 py-3 text-sm tabular-nums text-[#59604f]">
                  {u.phone}
                </td>
                <td className="px-4 py-3">
                  <span className={`inline-flex items-center gap-1 px-2 py-1 rounded-full text-xs font-semibold ${
                    u.role === "ADMIN"
                      ? "bg-[#f2a99c] text-[#8e4236]"
                      : "bg-[#edf6da] text-[#405424]"
                  }`}>
                    {u.role}
                  </span>
                </td>
                <td className="px-4 py-3">
                  <button
                    onClick={() => handleEditRole(u)}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold text-[#405424] hover:bg-[#edf6da] active:scale-[.98] transition"
                  >
                    Edit Role
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {roleModal.open && roleModal.user && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-5 sm:p-6 w-full max-w-md">
            <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d]">
              Change Role
            </p>
            <h2 className="mt-1 text-xl font-semibold tracking-[-0.04em] text-[#1d201b]">
              {roleModal.user.name}
            </h2>
            <p className="mt-1 text-sm text-[#59604f]">{roleModal.user.email}</p>
            <form onSubmit={handleSaveRole} className="mt-5 space-y-3">
              <label className="block text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d]">
                New Role
              </label>
              <select
                name="role"
                value={roleModal.user?.role ?? "USER"}
                onChange={(e) => {
                  const u = roleModal.user
                  if (u) {
                    setRoleModal({ open: true, user: { ...u, role: e.target.value as "ADMIN" | "USER" } })
                  }
                }}
                className="rounded-lg border border-[#d9d9d1] bg-white px-3 py-2.5 text-sm focus:border-[#20231d] focus:ring-2 focus:ring-[#20231d]/10 w-full"
              >
                <option value="USER">User</option>
                <option value="ADMIN">Admin</option>
              </select>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRoleModal({ open: false, user: null })}
                  disabled={saving}
                  className="rounded-lg border border-[#d9d9d1] bg-white px-4 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f8f7f1] active:scale-[.98] transition disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-lg bg-[#d7ef91] px-4 py-2.5 text-sm font-bold text-[#20231d] hover:bg-[#c8e47a] active:scale-[.98] transition disabled:opacity-50"
                >
                  {saving ? "Saving…" : "Save Role"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AdminLayout>
  )
}
