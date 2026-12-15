import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Copy, Share2, Trash2, ArrowLeft } from 'lucide-react'
import { api, PUBLIC_ORIGIN } from '../api'
import { useAuth } from '../auth'
import { useToast } from '../components/Toast'

function formatInviteUrl(token: string): string {
  return `${PUBLIC_ORIGIN}/invite/${token}`
}

export function InviteFriend() {
  const { user } = useAuth()
  const { showToast } = useToast()
  const [token, setToken] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [revoking, setRevoking] = useState(false)
  const [confirming, setConfirming] = useState<'revoke' | 'replace' | null>(null)
  const [error, setError] = useState<string | null>(null)

  // Show an already-active link instead of forcing a new one (creating
  // revokes the previous token, which would break a shared link).
  useEffect(() => {
    if (!user) return
    let cancelled = false
    ;(async () => {
      try {
        const result = await api.listInvitation()
        if (!cancelled && result.invitation) setToken(result.invitation.token)
      } catch {
        // Non-fatal: the create button remains available.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [user])

  const generateInvitation = useCallback(async () => {
    setBusy(true)
    setError(null)
    try {
      const result = await api.createInvitation()
      setToken(result.invitation.token)
      setConfirming(null)
      showToast('success', 'Invite link created')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create invite link')
    } finally {
      setBusy(false)
    }
  }, [showToast])

  const revokeInvitation = useCallback(async () => {
    setRevoking(true)
    setError(null)
    try {
      await api.revokeInvitation()
      setToken(null)
      setConfirming(null)
      showToast('success', 'Invite link revoked')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to revoke invite link')
    } finally {
      setRevoking(false)
    }
  }, [showToast])

  const copyLink = useCallback(async () => {
    if (!token) return
    const url = formatInviteUrl(token)
    try {
      await navigator.clipboard.writeText(url)
      showToast('success', 'Invite link copied')
    } catch {
      const ta = document.createElement('textarea')
      ta.value = url
      ta.style.position = 'fixed'
      ta.style.opacity = '0'
      document.body.appendChild(ta)
      ta.select()
      const copied = document.execCommand('copy')
      ta.remove()
      if (copied) showToast('success', 'Invite link copied')
      else window.prompt('Copy your invite link', url)
    }
  }, [token, showToast])

  const shareInvite = useCallback(async () => {
    if (!token) return
    const url = formatInviteUrl(token)
    const shareData = {
      title: 'Join me on YUNO',
      text: 'Connect with me on YUNO to split expenses together.',
      url,
    }

    // Try native share (Capacitor Share / Web Share API)
    try {
      if ((window as any).Capacitor && (window as any).Capacitor.Plugins) {
        const Share = (window as any).Capacitor.Plugins.Share
        if (Share) {
          await Share.share({ ...shareData, dialogTitle: 'Invite friend' })
          showToast('success', 'Invite shared')
          return
        }
      }
      if (typeof navigator.share === 'function') {
        await navigator.share(shareData)
        showToast('success', 'Invite shared')
        return
      }
    } catch {
      // Fall through to WhatsApp deep link
    }

    // WhatsApp fallback
    const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(
      `${shareData.text}\n${shareData.url}`,
    )}`
    window.open(whatsappUrl, '_blank')
  }, [token, showToast])

  if (!user) return null

  const inviteUrl = token ? formatInviteUrl(token) : null

  return (
    <main className="mx-auto w-full max-w-xl px-4 sm:px-6 py-6 sm:py-8">
      <div className="flex items-center justify-between gap-2 border-b border-neutral-100 pb-3">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Invite Friend</h1>
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Back
        </Link>
      </div>

      {error && <p className="mt-4 text-sm text-red-700">{error}</p>}

      {!token ? (
        <div className="mt-8 rounded-xl border border-neutral-200 bg-white p-4 sm:p-6 shadow-card">
          <h2 className="text-sm font-semibold text-neutral-500">
            Create an invite link
          </h2>
          <p className="mt-2 text-sm text-neutral-500">
            Share a link with a friend so they can connect with you on YUNO
            without typing your email.
          </p>
          <button
            type="button"
            onClick={generateInvitation}
            disabled={busy}
            className="mt-4 w-full rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 active:scale-[.98] disabled:opacity-50 transition"
          >
            {busy ? 'Creating…' : 'Create Invite Link'}
          </button>
        </div>
      ) : (
        <div className="mt-8 rounded-xl border border-neutral-200 bg-white p-4 sm:p-6 shadow-card">
          <h2 className="text-sm font-semibold text-neutral-500">
            Your invite link
          </h2>
          <p className="mt-2 text-sm text-neutral-500">
            Share this link with {user.name}&rsquo;s friends. They can tap it to
            connect with you.
          </p>

          <div className="mt-4 flex flex-col sm:flex-row gap-3">
            <span
              className="flex-1 min-w-0 break-all px-3 py-2.5 rounded-lg border border-neutral-300 bg-white text-sm text-neutral-900 tabular-nums"
            >
              {inviteUrl}
            </span>
            <button
              type="button"
              onClick={copyLink}
              className="rounded-lg border border-neutral-300 bg-white px-3 py-2.5 text-sm font-semibold hover:bg-neutral-50 active:scale-[.98] transition"
              aria-label="Copy invite link"
            >
              <Copy size={16} aria-hidden="true" />
            </button>
          </div>

          <div className="mt-4">
            <button
              type="button"
              onClick={shareInvite}
              className="w-full flex items-center justify-center gap-2 rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-neutral-50 active:scale-[.98] transition"
            >
              <Share2 size={16} aria-hidden="true" />
              Share via WhatsApp / Message
            </button>
          </div>

          <div className="mt-6">
            {confirming === 'revoke' ? (
              <div className="rounded-lg border border-red-200 bg-red-50 p-3">
                <p className="text-sm text-red-700">
                  Revoking disables the link you already shared. Anyone holding
                  it can no longer connect with you.
                </p>
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={revokeInvitation}
                    disabled={revoking}
                    className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 active:scale-[.98] disabled:opacity-50 transition"
                  >
                    {revoking ? 'Revoking…' : 'Yes, revoke'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming(null)}
                    disabled={revoking}
                    className="rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-neutral-50 active:scale-[.98] disabled:opacity-50 transition"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirming('revoke')}
                disabled={revoking}
                className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 py-2.5 text-sm font-semibold text-red-700 hover:bg-red-50 active:scale-[.98] disabled:opacity-50 transition"
              >
                <Trash2 size={14} aria-hidden="true" />
                Revoke Link
              </button>
            )}
          </div>

          {confirming === 'replace' ? (
            <div className="mt-4 rounded-lg border border-red-200 bg-red-50 p-3">
              <p className="text-sm text-red-700">
                Creating a new link immediately disables your current one.
                Friends who have the old link can no longer use it.
              </p>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={generateInvitation}
                  disabled={busy}
                  className="rounded-lg bg-red-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-red-700 active:scale-[.98] disabled:opacity-50 transition"
                >
                  {busy ? 'Creating…' : 'Yes, create new link'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirming(null)}
                  disabled={busy}
                  className="rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold hover:bg-neutral-50 active:scale-[.98] disabled:opacity-50 transition"
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirming('replace')}
              disabled={busy}
              className="mt-4 w-full rounded-lg border border-neutral-300 bg-white px-4 py-2.5 text-sm font-semibold text-neutral-600 hover:bg-neutral-50 active:scale-[.98] disabled:opacity-50 transition"
            >
              Create New Link
            </button>
          )}
        </div>
      )}
    </main>
  )
}
