import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ArrowLeft, CircleAlert, Eye, EyeOff } from 'lucide-react'
import { api, type User } from '../api'
import { useAuth } from '../auth'
import { Avatar } from '../components/Avatar'
import { Spinner } from '../components/Spinner'

export function Profile() {
  const { user, loading, updateUser } = useAuth()

  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [detailsError, setDetailsError] = useState<string | null>(null)
  const [fieldError, setFieldError] = useState<{ name?: string; phone?: string }>({})
  const [detailsMessage, setDetailsMessage] = useState<string | null>(null)
  const [detailsBusy, setDetailsBusy] = useState(false)

  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showNew, setShowNew] = useState(false)
  const [pwError, setPwError] = useState<string | null>(null)
  const [pwFieldError, setPwFieldError] = useState<{ current?: string; new?: string; confirm?: string }>({})
  const [pwMessage, setPwMessage] = useState<string | null>(null)
  const [pwBusy, setPwBusy] = useState(false)

  useEffect(() => {
    if (!user) return
    setName(user.name)
    setPhone(user.phone)
  }, [user])

  useEffect(() => {
    if (!detailsMessage) return
    const t = setTimeout(() => setDetailsMessage(null), 2500)
    return () => clearTimeout(t)
  }, [detailsMessage])

  useEffect(() => {
    if (!pwMessage) return
    const t = setTimeout(() => setPwMessage(null), 2500)
    return () => clearTimeout(t)
  }, [pwMessage])

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-xl px-4 py-6 sm:py-8 sm:px-6 pb-24">
        <Spinner />
      </main>
    )
  }

  if (!user) return <Navigate to="/login" replace />

  async function onSaveDetails(e: FormEvent) {
    e.preventDefault()
    setDetailsError(null)
    setFieldError({})

    let invalid = false
    if (!name.trim()) {
      setFieldError((prev) => ({ ...prev, name: 'Enter your name' }))
      invalid = true
    }
    const phoneDigits = phone.replace(/\D/g, '')
    if (phoneDigits.length !== 10) {
      setFieldError((prev) => ({ ...prev, phone: 'Enter a valid 10-digit mobile number' }))
      invalid = true
    }
    if (invalid) return

    setDetailsBusy(true)
    try {
      const { user: updated } = await api.updateMe({
        name: name.trim(),
        phone: phone.trim(),
      })
      updateUser(updated as User)
      setDetailsMessage('Saved')
    } catch (err) {
      setDetailsError(
        err instanceof Error ? err.message : 'Failed to save details',
      )
    } finally {
      setDetailsBusy(false)
    }
  }

  async function onChangePassword(e: FormEvent) {
    e.preventDefault()
    setPwError(null)
    setPwFieldError({})

    let invalid = false
    if (!currentPassword) {
      setPwFieldError((prev) => ({ ...prev, current: 'Enter your current password' }))
      invalid = true
    }
    if (!newPassword) {
      setPwFieldError((prev) => ({ ...prev, new: 'Enter a new password' }))
      invalid = true
    }
    if (newPassword !== confirmPassword) {
      setPwFieldError((prev) => ({ ...prev, confirm: 'New passwords do not match' }))
      invalid = true
    }
    if (invalid) return

    setPwBusy(true)
    try {
      await api.changePassword({
        currentPassword,
        newPassword,
      })
      setCurrentPassword('')
      setNewPassword('')
      setConfirmPassword('')
      setPwMessage('Password updated')
    } catch (err) {
      setPwError(
        err instanceof Error ? err.message : 'Failed to change password',
      )
    } finally {
      setPwBusy(false)
    }
  }

  return (
    <main className="mx-auto w-full max-w-xl px-4 py-6 sm:py-8 sm:px-6 pb-24">
      <Link
        to="/"
        aria-label="Back to friends"
        className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-semibold text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Friends
      </Link>

      <div className="mt-3 flex items-center gap-3">
        <Avatar name={user.name} size="lg" />
        <div className="min-w-0">
          <h1 className="truncate text-xl sm:text-2xl font-bold tracking-tight">
            {user.name}
          </h1>
          <p className="truncate text-sm text-neutral-500">{user.email}</p>
        </div>
      </div>

      <section className="mt-6">
        <h2 className="text-sm font-semibold text-neutral-500">
          Personal details
        </h2>
        <form
          onSubmit={onSaveDetails}
          className="mt-3 rounded-xl border border-neutral-200 bg-white p-4 shadow-card"
        >
          <div className="grid gap-3">
            <div>
              <label
                htmlFor="profile-name"
                className="block text-xs font-normal text-neutral-600"
              >
                Name
              </label>
              <div className="relative mt-1">
                <input
                  id="profile-name"
                  type="text"
                  required
                  maxLength={80}
                  autoComplete="name"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value)
                    setFieldError((prev) => ({ ...prev, name: undefined }))
                  }}
                  className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm placeholder:text-neutral-400 ${
                    fieldError.name || detailsError
                      ? 'border-red-500 focus:ring-red-500 focus:ring-1'
                      : 'border-neutral-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100'
                  }`}
                />
                {fieldError.name && (
                  <CircleAlert
                    size={14}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500"
                    aria-hidden="true"
                  />
                )}
              </div>
              {fieldError.name && (
                <p className="mt-1 text-xs text-red-700">{fieldError.name}</p>
              )}
            </div>
            <div>
              <label
                htmlFor="profile-phone"
                className="block text-xs font-normal text-neutral-600"
              >
                Mobile number
              </label>
              <div className="relative mt-1">
                <input
                  id="profile-phone"
                  type="tel"
                  inputMode="tel"
                  required
                  autoComplete="tel"
                  placeholder="10-digit mobile number…"
                  value={phone}
                  onChange={(e) => {
                    setPhone(e.target.value)
                    setFieldError((prev) => ({ ...prev, phone: undefined }))
                  }}
                  className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm placeholder:text-neutral-400 ${
                    fieldError.phone || detailsError
                      ? 'border-red-500 focus:ring-red-500 focus:ring-1'
                      : 'border-neutral-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100'
                  } tabular-nums`}
                />
                {fieldError.phone && (
                  <CircleAlert
                    size={14}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500"
                    aria-hidden="true"
                  />
                )}
              </div>
              {fieldError.phone && (
                <p className="mt-1 text-xs text-red-700">{fieldError.phone}</p>
              )}
              <p className="mt-1 text-xs text-neutral-500">
                One account per mobile number.
              </p>
            </div>
            <div>
              <label
                htmlFor="profile-email"
                className="block text-xs font-normal text-neutral-600"
              >
                Email
              </label>
              <input
                id="profile-email"
                type="email"
                value={user.email}
                disabled
                readOnly
                className="mt-1 w-full rounded-lg border border-neutral-300 bg-neutral-50 px-3 py-2.5 text-sm text-neutral-500"
              />
              <p className="mt-1 text-xs text-neutral-500">
                Email can&apos;t be changed.
              </p>
            </div>
          </div>
          {detailsError && (
            <p className="mt-2 text-sm text-red-700">{detailsError}</p>
          )}
          {detailsMessage && (
            <p className="mt-2 text-sm text-green-700">{detailsMessage}</p>
          )}
          <div className="mt-3">
            <button
              type="submit"
              disabled={detailsBusy}
              className="rounded-lg bg-indigo-600 w-full sm:w-auto px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 active:scale-[.98] disabled:opacity-50 transition"
            >
              {detailsBusy ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      </section>

      <section className="mt-6">
        <h2 className="text-sm font-semibold text-neutral-500">
          Change password
        </h2>
        <form
          onSubmit={onChangePassword}
          className="mt-3 rounded-xl border border-neutral-200 bg-white p-4 shadow-card"
        >
          <div className="grid gap-3">
            <div>
              <label
                htmlFor="profile-current-password"
                className="block text-xs font-normal text-neutral-600"
              >
                Current password
              </label>
              <div className="relative mt-1">
                <input
                  id="profile-current-password"
                  name="currentPassword"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => {
                    setCurrentPassword(e.target.value)
                    setPwFieldError((prev) => ({ ...prev, current: undefined }))
                  }}
                  className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm placeholder:text-neutral-400 ${
                    pwFieldError.current || pwError
                      ? 'border-red-500 focus:ring-red-500 focus:ring-1'
                      : 'border-neutral-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100'
                  }`}
                />
                {pwFieldError.current && (
                  <CircleAlert
                    size={14}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500"
                    aria-hidden="true"
                  />
                )}
                {pwFieldError.current && (
                  <p className="mt-1 text-xs text-red-700">{pwFieldError.current}</p>
                )}
              </div>
            </div>
            <div>
              <label
                htmlFor="profile-new-password"
                className="block text-xs font-normal text-neutral-600"
              >
                New password
              </label>
              <div className="relative mt-1">
                <input
                  id="profile-new-password"
                  name="newPassword"
                  type={showNew ? 'text' : 'password'}
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => {
                    setNewPassword(e.target.value)
                    setPwFieldError((prev) => ({ ...prev, new: undefined }))
                  }}
                  className={`w-full rounded-lg border bg-white px-3 py-2.5 pr-11 text-sm placeholder:text-neutral-400 ${
                    pwFieldError.new || pwError
                      ? 'border-red-500 focus:ring-red-500 focus:ring-1'
                      : 'border-neutral-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100'
                  }`}
                />
                {pwFieldError.new && (
                  <CircleAlert
                    size={14}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500"
                    aria-hidden="true"
                  />
                )}
                {pwFieldError.new && (
                  <p className="mt-1 text-xs text-red-700">{pwFieldError.new}</p>
                )}
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-1.5 text-neutral-500 hover:text-neutral-700"
                  aria-label={showNew ? 'Hide password' : 'Show password'}
                >
                  {showNew ? (
                    <EyeOff size={16} aria-hidden="true" />
                  ) : (
                    <Eye size={16} aria-hidden="true" />
                  )}
                </button>
              </div>
              <p className="mt-1 text-xs text-neutral-500">At least 8 characters.</p>
            </div>
            <div>
              <label
                htmlFor="profile-confirm-password"
                className="block text-xs font-normal text-neutral-600"
              >
                Confirm new password
              </label>
              <div className="relative mt-1">
                <input
                  id="profile-confirm-password"
                  name="confirmPassword"
                  type="password"
                  required
                  minLength={8}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => {
                    setConfirmPassword(e.target.value)
                    setPwFieldError((prev) => ({ ...prev, confirm: undefined }))
                  }}
                  className={`w-full rounded-lg border bg-white px-3 py-2.5 text-sm placeholder:text-neutral-400 ${
                    pwFieldError.confirm || pwError
                      ? 'border-red-500 focus:ring-red-500 focus:ring-1'
                      : 'border-neutral-300 focus:border-indigo-600 focus:ring-2 focus:ring-indigo-100'
                  }`}
                />
                {pwFieldError.confirm && (
                  <CircleAlert
                    size={14}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-red-500"
                    aria-hidden="true"
                  />
                )}
                {pwFieldError.confirm && (
                  <p className="mt-1 text-xs text-red-700">{pwFieldError.confirm}</p>
                )}
              </div>
            </div>
          </div>
          {pwError && <p className="mt-2 text-sm text-red-700">{pwError}</p>}
          {pwMessage && (
            <p className="mt-2 text-sm text-green-700">{pwMessage}</p>
          )}
          <div className="mt-3">
            <button
              type="submit"
              disabled={pwBusy}
              className="rounded-lg bg-indigo-600 w-full sm:w-auto px-4 py-2.5 text-sm font-semibold text-white hover:bg-indigo-700 active:scale-[.98] disabled:opacity-50 transition"
            >
              {pwBusy ? 'Saving…' : 'Change password'}
            </button>
          </div>
        </form>
      </section>
    </main>
  )
}
