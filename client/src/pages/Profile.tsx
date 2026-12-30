import { useEffect, useState, type FormEvent } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { ArrowLeft, CircleAlert, Eye, EyeOff } from 'lucide-react'
import { api, type User } from '../api'
import { useAuth } from '../auth'
import { Avatar } from '../components/Avatar'
import { Spinner } from '../components/Spinner'
import { UpiIdForm } from '../components/UpiIdForm'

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
      <main className="px-4 pt-4 sm:px-6 sm:py-6">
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
    if (phoneDigits.length !== 10 || !/^[6-9]/.test(phoneDigits)) {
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
    <main className="mx-auto w-full max-w-5xl px-4 pt-4 sm:px-6 sm:py-6">
      <Link
        to="/"
        aria-label="Back to home"
        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg px-2 py-1.5 -ml-2 text-sm font-semibold text-[#59604f] hover:bg-[#f1f0e9] hover:text-[#20231d] touch-active"
      >
        <ArrowLeft size={16} aria-hidden="true" />
        Home
      </Link>

      <header className="mt-3 sm:mt-4 flex items-center gap-3 sm:gap-4 rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-3 sm:p-4">
        <Avatar name={user.name} size="md" />
        <div className="min-w-0">
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[#73766d]">
            Account settings
          </p>
          <h1 className="mt-1 truncate text-2xl font-semibold tracking-[-0.04em] text-[#20231d] sm:text-3xl">
            {user.name}
          </h1>
          <p className="mt-0.5 truncate text-sm text-[#73766d]">{user.email}</p>
        </div>
      </header>

      <div className="mt-5 sm:mt-6 grid gap-4 sm:gap-5 lg:grid-cols-2 lg:items-start">
      <div className="space-y-5 sm:space-y-6">
      <section>
        <div className="mb-3">
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[#73766d]">
            Your information
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-[-0.03em] text-[#20231d]">
            Personal details
          </h2>
        </div>
        <form
          onSubmit={onSaveDetails}
          noValidate
          className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-4 sm:p-5"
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
                  className={`w-full rounded-xl border bg-[#fffefa] px-3 py-2.5 text-base sm:text-sm placeholder:text-neutral-400 ${
                    fieldError.name || detailsError
                      ? 'border-[#8e4236] focus:border-[#8e4236] focus:ring-2 focus:ring-[#8e4236]/15'
                      : 'border-[#d9d9d1] focus:border-[#20231d] focus:ring-2 focus:ring-[#20231d]/10'
                  }`}
                />
                {fieldError.name && (
                  <CircleAlert
                    size={14}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8e4236]"
                    aria-hidden="true"
                  />
                )}
              </div>
              {fieldError.name && (
                <p className="mt-1.5 text-xs text-[#8e4236]" role="alert">{fieldError.name}</p>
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
                  className={`w-full rounded-xl border bg-[#fffefa] px-3 py-2.5 text-base sm:text-sm placeholder:text-neutral-400 ${
                    fieldError.phone || detailsError
                      ? 'border-[#8e4236] focus:border-[#8e4236] focus:ring-2 focus:ring-[#8e4236]/15'
                      : 'border-[#d9d9d1] focus:border-[#20231d] focus:ring-2 focus:ring-[#20231d]/10'
                  } tabular-nums`}
                />
                {fieldError.phone && (
                  <CircleAlert
                    size={14}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8e4236]"
                    aria-hidden="true"
                  />
                )}
              </div>
              {fieldError.phone && (
                <p className="mt-1.5 text-xs text-[#8e4236]" role="alert">{fieldError.phone}</p>
              )}
              <p className="mt-1 text-xs text-[#73766d]">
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
            <p className="mt-2 text-sm text-[#8e4236]" role="alert">{detailsError}</p>
          )}
          {detailsMessage && (
            <p className="mt-2 text-sm font-medium text-[#526832]" role="status">{detailsMessage}</p>
          )}
          <div className="mt-3">
            <button
              type="submit"
              disabled={detailsBusy}
              className="rounded-xl bg-[#526832] w-full px-4 py-2.5 text-sm font-bold text-white hover:bg-[#405424] active:scale-[.98] disabled:opacity-50 transition touch-active"
            >
              {detailsBusy ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      </section>

      <section>
        <div className="mb-3">
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[#73766d]">
            Get paid faster
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-[-0.03em] text-[#20231d]">
            UPI ID
          </h2>
        </div>
        <UpiIdForm upiId={user.upiId} onUpdated={updateUser} />
      </section>
      </div>

      <section className="mt-5 sm:mt-6 lg:mt-0">
        <div className="mb-3">
          <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[#73766d]">
            Keep your account secure
          </p>
          <h2 className="mt-1 text-xl font-semibold tracking-[-0.03em] text-[#20231d]">
            Change password
          </h2>
        </div>
        <form
          onSubmit={onChangePassword}
          noValidate
          className="rounded-[1.5rem] border border-[#e5e3db] bg-[#fffefa] p-4 sm:p-5"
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
                  className={`w-full rounded-xl border bg-[#fffefa] px-3 py-2.5 text-base sm:text-sm placeholder:text-neutral-400 ${
                    pwFieldError.current || pwError
                      ? 'border-[#8e4236] focus:border-[#8e4236] focus:ring-2 focus:ring-[#8e4236]/15'
                      : 'border-[#d9d9d1] focus:border-[#20231d] focus:ring-2 focus:ring-[#20231d]/10'
                  }`}
                />
                {pwFieldError.current && (
                  <CircleAlert
                    size={14}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8e4236]"
                    aria-hidden="true"
                  />
                )}
              </div>
              {pwFieldError.current && (
                <p className="mt-1.5 text-xs text-[#8e4236]" role="alert">{pwFieldError.current}</p>
              )}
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
                  className={`w-full rounded-xl border bg-[#fffefa] px-3 py-2.5 pr-11 text-base sm:text-sm placeholder:text-neutral-400 ${
                    pwFieldError.new || pwError
                      ? 'border-[#8e4236] focus:border-[#8e4236] focus:ring-2 focus:ring-[#8e4236]/15'
                      : 'border-[#d9d9d1] focus:border-[#20231d] focus:ring-2 focus:ring-[#20231d]/10'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setShowNew((v) => !v)}
                  className="touch-target absolute right-1 top-1/2 -translate-y-1/2 grid place-items-center rounded-lg text-[#73766d] hover:text-[#20231d] active:scale-[0.94] transition"
                  aria-label={showNew ? 'Hide password' : 'Show password'}
                >
                  {showNew ? (
                    <EyeOff size={16} aria-hidden="true" />
                  ) : (
                    <Eye size={16} aria-hidden="true" />
                  )}
                </button>
              </div>
              {pwFieldError.new && (
                <p className="mt-1.5 text-xs text-[#8e4236]" role="alert">{pwFieldError.new}</p>
              )}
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
                  className={`w-full rounded-xl border bg-[#fffefa] px-3 py-2.5 text-base sm:text-sm placeholder:text-neutral-400 ${
                    pwFieldError.confirm || pwError
                      ? 'border-[#8e4236] focus:border-[#8e4236] focus:ring-2 focus:ring-[#8e4236]/15'
                      : 'border-[#d9d9d1] focus:border-[#20231d] focus:ring-2 focus:ring-[#20231d]/10'
                  }`}
                />
                {pwFieldError.confirm && (
                  <CircleAlert
                    size={14}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-[#8e4236]"
                    aria-hidden="true"
                  />
                )}
              </div>
              {pwFieldError.confirm && (
                <p className="mt-1.5 text-xs text-[#8e4236]" role="alert">{pwFieldError.confirm}</p>
              )}
            </div>
          </div>
          {pwError && <p className="mt-2 text-sm text-[#8e4236]" role="alert">{pwError}</p>}
          {pwMessage && (
            <p className="mt-2 text-sm font-medium text-[#526832]" role="status">{pwMessage}</p>
          )}
          <div className="mt-3">
            <button
              type="submit"
              disabled={pwBusy}
              className="rounded-xl bg-[#526832] w-full px-4 py-2.5 text-sm font-bold text-white hover:bg-[#405424] active:scale-[.98] disabled:opacity-50 transition touch-active"
            >
              {pwBusy ? 'Saving…' : 'Change password'}
            </button>
          </div>
        </form>
      </section>
      </div>
    </main>
  )
}
