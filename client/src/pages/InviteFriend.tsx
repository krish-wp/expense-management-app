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
    <main className="mx-auto w-full max-w-3xl px-4 py-6 pb-24 sm:px-6 sm:py-10">
      <header className="mb-6 flex items-end justify-between gap-3">
        <div>
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.18em] text-[#73766d]">
            Grow your circle
          </p>
          <h1 className="mt-1 text-3xl font-semibold tracking-[-0.045em] text-[#20231d] sm:text-4xl">
            Invite a friend
          </h1>
          <p className="mt-2 text-sm text-[#73766d]">
            Send a private link to start sharing expenses together.
          </p>
        </div>
        <Link
          to="/"
          className="mb-1 inline-flex shrink-0 items-center gap-1.5 rounded-lg px-2 py-1.5 text-xs font-semibold text-[#59604f] hover:bg-[#f1f0e9] hover:text-[#20231d]"
        >
          <ArrowLeft size={14} aria-hidden="true" />
          Back
        </Link>
      </header>

      {error && (
        <p className="mb-4 rounded-xl border border-[#f0d7d0] bg-[#fae8e4] px-4 py-3 text-sm text-[#8e4236]" role="alert">
          {error}
        </p>
      )}

      {!token ? (
        <div className="overflow-hidden rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa]">
          <div className="bg-[#1d201b] p-5 text-white sm:p-7">
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-white/55">
            One thoughtful invite
          </p>
          <h2 className="mt-2 text-xl font-semibold tracking-[-0.03em] sm:text-2xl">
            Create an invite link
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-white/70">
            Share a link with a friend so they can connect with you on YUNO
            without typing your email.
          </p>
          </div>
          <div className="p-5 sm:p-7">
          <button
            type="button"
            onClick={generateInvitation}
            disabled={busy}
            className="w-full rounded-xl bg-[#d7ef91] px-4 py-3 text-sm font-bold text-[#20231d] hover:bg-[#c8e47a] active:scale-[.98] disabled:opacity-50 transition sm:w-auto"
          >
            {busy ? 'Creating…' : 'Create Invite Link'}
          </button>
          </div>
        </div>
      ) : (
        <div className="overflow-hidden rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa]">
          <div className="bg-[#1d201b] p-5 text-white sm:p-7">
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-white/55">
            Ready to share
          </p>
          <h2 className="mt-2 text-xl font-semibold tracking-[-0.03em] sm:text-2xl">
            Your invite link
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-6 text-white/70">
            Share this link with {user.name}&rsquo;s friends. They can tap it to
            connect with you.
          </p>
          </div>

          <div className="flex flex-col gap-3 p-5 sm:flex-row sm:p-7">
            <span
              className="flex-1 min-w-0 break-all rounded-xl border border-[#e5e3db] bg-[#f8f7f1] px-3 py-3 text-sm text-[#4c5145] tabular-nums"
            >
              {inviteUrl}
            </span>
            <button
              type="button"
              onClick={copyLink}
              className="flex items-center justify-center rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-4 py-3 text-sm font-semibold text-[#4c5145] hover:bg-[#f1f0e9] active:scale-[.98] transition"
              aria-label="Copy invite link"
            >
              <Copy size={16} aria-hidden="true" />
            </button>
          </div>

          <div className="px-5 sm:px-7">
            <button
              type="button"
              onClick={shareInvite}
              className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-4 py-3 text-sm font-semibold text-[#4c5145] hover:bg-[#f1f0e9] active:scale-[.98] transition"
            >
              <Share2 size={16} aria-hidden="true" />
              Share via WhatsApp / Message
            </button>
          </div>

          <div className="px-5 pt-6 sm:px-7">
            {confirming === 'revoke' ? (
              <div className="rounded-xl border border-[#f0d7d0] bg-[#fff5f2] p-4">
                <p className="text-sm text-red-700">
                  Revoking disables the link you already shared. Anyone holding
                  it can no longer connect with you.
                </p>
                <div className="mt-2.5 flex gap-2">
                  <button
                    type="button"
                    onClick={revokeInvitation}
                    disabled={revoking}
                    className="rounded-xl bg-[#8e4236] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#75362d] active:scale-[.98] disabled:opacity-50 transition"
                  >
                    {revoking ? 'Revoking…' : 'Yes, revoke'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirming(null)}
                    disabled={revoking}
                    className="rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-4 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f1f0e9] active:scale-[.98] disabled:opacity-50 transition"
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
                className="flex items-center gap-1.5 rounded-xl border border-[#f0d7d0] bg-[#fffefa] px-3 py-2.5 text-sm font-semibold text-[#8e4236] hover:bg-[#fff5f2] active:scale-[.98] disabled:opacity-50 transition"
              >
                <Trash2 size={14} aria-hidden="true" />
                Revoke Link
              </button>
            )}
          </div>

          {confirming === 'replace' ? (
            <div className="mx-5 mt-4 rounded-xl border border-[#f0d7d0] bg-[#fff5f2] p-4 sm:mx-7">
              <p className="text-sm text-red-700">
                Creating a new link immediately disables your current one.
                Friends who have the old link can no longer use it.
              </p>
              <div className="mt-2.5 flex gap-2">
                <button
                  type="button"
                  onClick={generateInvitation}
                  disabled={busy}
                  className="rounded-xl bg-[#8e4236] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#75362d] active:scale-[.98] disabled:opacity-50 transition"
                >
                  {busy ? 'Creating…' : 'Yes, create new link'}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirming(null)}
                  disabled={busy}
                  className="rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-4 py-2.5 text-sm font-semibold text-[#4c5145] hover:bg-[#f1f0e9] active:scale-[.98] disabled:opacity-50 transition"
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
              className="mx-5 mb-5 mt-4 w-[calc(100%-2.5rem)] rounded-xl border border-[#d9d9d1] bg-[#fffefa] px-4 py-3 text-sm font-semibold text-[#59604f] hover:bg-[#f1f0e9] active:scale-[.98] disabled:opacity-50 transition sm:mx-7 sm:mb-7 sm:w-[calc(100%-3.5rem)]"
            >
              Create New Link
            </button>
          )}
        </div>
      )}
    </main>
  )
}
