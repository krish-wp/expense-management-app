import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import {
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
  Smartphone,
} from 'lucide-react'
import { Capacitor } from '@capacitor/core'
import { App } from '@capacitor/app'
import { formatPaise, type User } from '../api'
import { buildUpiUri, isValidUpiId } from '../upi'

/**
 * @capacitor/app's shipped type stubs (8.1.2) do not declare the native
 * `openUrl` method, but the Android plugin supports opening arbitrary URLs
 * (e.g. UPI deep links). Declare it here so `App.openUrl` type-checks; the
 * call is guarded by `Capacitor.isNativePlatform()` so it never runs on web.
 */
declare module '@capacitor/app' {
  interface AppPlugin {
    openUrl(options: { url: string }): Promise<void>
  }
}

type Props = {
  me: User
  friend: User
  viewerIsPayer: boolean
  amountPaise: number | null
  note: string
  onClose: () => void
}

const PRIMARY_ACTION =
  'inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl bg-[#d7ef91] px-3 py-2.5 text-sm font-bold text-[#20231d] transition hover:bg-[#c8e47a] active:scale-[.98] sm:flex-none sm:px-4'
const SECONDARY_ACTION =
  'inline-flex min-h-11 flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-xl border border-[#d9d9d1] bg-white px-3 py-2.5 text-sm font-semibold text-[#4c5145] transition hover:bg-[#f8f7f1] active:scale-[.98] sm:flex-none sm:px-4'

function whatsappUrl(message: string): string {
  return `https://wa.me/?text=${encodeURIComponent(message)}`
}

async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    const textarea = document.createElement('textarea')
    textarea.value = text
    textarea.style.position = 'fixed'
    textarea.style.opacity = '0'
    document.body.appendChild(textarea)
    textarea.select()
    const copied = document.execCommand('copy')
    textarea.remove()
    return copied
  }
}

export function UpiPaymentPanel({
  me,
  friend,
  viewerIsPayer,
  amountPaise,
  note,
  onClose,
}: Props) {
  const [copied, setCopied] = useState<'upi' | 'uri' | null>(null)
  const [launchAttempted, setLaunchAttempted] = useState(false)
  const target = viewerIsPayer ? friend : me
  const targetUpiId = target.upiId
  const validTargetUpi = targetUpiId != null && isValidUpiId(targetUpiId)
  const isNative = Capacitor.isNativePlatform()
  const isMobileDevice = /Android|iPhone|iPad|iPod/i.test(navigator.userAgent)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(null), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  const uri = useMemo(() => {
    if (!targetUpiId || !validTargetUpi || !amountPaise) return null
    return buildUpiUri({
      upiId: targetUpiId,
      payeeName: target.name,
      amountPaise,
      note,
    })
  }, [targetUpiId, validTargetUpi, amountPaise, target.name, note])

  const amountLabel = amountPaise ? formatPaise(amountPaise) : 'the balance'
  const noteSuffix = note.trim() ? ` for ${note.trim()}` : ''

  async function handleCopy(kind: 'upi' | 'uri') {
    const text = kind === 'upi' ? targetUpiId : uri
    if (!text) return
    const ok = await copyText(text)
    if (ok) setCopied(kind)
  }

  async function handleOpenUpi() {
    if (!uri) return
    setLaunchAttempted(true)
    try {
      if (isNative) {
        await App.openUrl({ url: uri })
      } else {
        // Mobile web browsers: let the OS handle the UPI deep link directly.
        window.location.href = uri
      }
    } catch {
      // No UPI app installed or the OS could not open the link.
      // Keep the modal open; the fallback text below is shown based on
      // launchAttempted so the user can scan the QR or copy the UPI ID.
    }
  }

  return (
    <section className="rounded-[1.25rem] border border-[#e5e3db] bg-[#f8f7f1] p-2.5 sm:rounded-[1.5rem] sm:p-4">
      <p className="text-[0.68rem] font-bold uppercase tracking-[0.16em] text-[#73766d]">
        {viewerIsPayer ? `You pay ${friend.name}` : `${friend.name} pays you`}
      </p>

      {!targetUpiId && (
        <>
          <p className="mt-2 text-sm leading-6 text-[#4c5145]">
            {viewerIsPayer ? (
              <>
                {friend.name} hasn&apos;t added a UPI ID yet. You can still
                record the payment using Cash or Other.
              </>
            ) : (
              <>
                Add your UPI ID in Profile to share a payment link and QR with{' '}
                {friend.name}.
              </>
            )}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {viewerIsPayer ? (
              <a
                href={whatsappUrl(
                  `Hi ${friend.name}, please add your UPI ID in YUNO so I can pay you ${amountLabel}${noteSuffix}.`,
                )}
                target="_blank"
                rel="noreferrer"
                className={SECONDARY_ACTION}
              >
                <MessageCircle size={15} aria-hidden="true" />
                Ask on WhatsApp
              </a>
            ) : (
              <Link
                to="/profile"
                onClick={onClose}
                className={PRIMARY_ACTION}
              >
                Set up UPI ID
              </Link>
            )}
          </div>
        </>
      )}

      {targetUpiId && !validTargetUpi && (
        <p className="mt-2 text-sm leading-6 text-[#8e4236]" role="alert">
          {viewerIsPayer
            ? `${friend.name}'s saved UPI ID looks invalid. Record the payment using Cash or Other.`
            : 'Your saved UPI ID looks invalid. Update it in Profile before sharing it.'}
        </p>
      )}

      {validTargetUpi && (
        <>
          <div className="mt-2.5 grid grid-cols-[128px_minmax(0,1fr)] gap-2.5 sm:mt-3 sm:grid-cols-[168px_minmax(0,1fr)] sm:gap-3">
            {uri ? (
              <div className="w-fit shrink-0 rounded-2xl border border-[#e5e3db] bg-white p-2 sm:p-3">
                <QRCodeSVG
                  value={uri}
                  size={144}
                  level="M"
                  bgColor="#ffffff"
                  fgColor="#20231d"
                  title={`UPI payment QR code for ${targetUpiId}`}
                  className="h-28 w-28 sm:h-36 sm:w-36"
                />
              </div>
            ) : (
              <div className="flex h-28 w-full items-center justify-center rounded-2xl border border-dashed border-[#d9d9d1] bg-white px-3 text-center text-xs leading-5 text-[#73766d] sm:h-36 sm:p-4">
                Enter a valid amount above to generate a QR code.
              </div>
            )}

            <div className="min-w-0">
              <p className="text-xs text-[#73766d]">
                {viewerIsPayer ? 'UPI ID' : 'Your UPI ID'}
              </p>
              <p className="mt-0.5 break-all text-sm font-semibold leading-5 text-[#20231d]">
                {targetUpiId}
              </p>
              <p className="mt-1 text-xs leading-5 text-[#73766d]">
                {viewerIsPayer
                  ? isNative || isMobileDevice
                    ? 'Open your UPI app or scan the QR from another device.'
                    : 'Scan the QR, or copy the link for your phone.'
                  : `Share the request or let ${friend.name} scan the QR.`}
              </p>
            </div>

            <div className="col-span-2 flex flex-wrap gap-2 sm:col-span-1 sm:col-start-2">
              {viewerIsPayer && uri && (isNative || isMobileDevice) && (
                <button
                  type="button"
                  onClick={handleOpenUpi}
                  className={PRIMARY_ACTION}
                >
                  <Smartphone size={15} aria-hidden="true" />
                  Open UPI app
                </button>
              )}
              {viewerIsPayer && uri && !isNative && !isMobileDevice && (
                <button
                  type="button"
                  onClick={() => void handleCopy('uri')}
                  className={PRIMARY_ACTION}
                >
                  {copied === 'uri' ? (
                    <Check size={15} aria-hidden="true" />
                  ) : (
                    <Copy size={15} aria-hidden="true" />
                  )}
                  {copied === 'uri' ? 'Link copied' : 'Copy UPI link'}
                </button>
              )}
              {!viewerIsPayer && (
                <a
                  href={whatsappUrl(
                    `Hi ${friend.name}, please pay me ${amountLabel}${noteSuffix} on UPI: ${targetUpiId}.`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                  className={PRIMARY_ACTION}
                >
                  <MessageCircle size={15} aria-hidden="true" />
                  Share on WhatsApp
                  <ExternalLink size={13} aria-hidden="true" />
                </a>
              )}
              <button
                type="button"
                onClick={() => void handleCopy('upi')}
                aria-label={copied === 'upi' ? 'UPI ID copied' : 'Copy UPI ID'}
                className={SECONDARY_ACTION}
              >
                {copied === 'upi' ? (
                  <Check size={15} aria-hidden="true" />
                ) : (
                  <Copy size={15} aria-hidden="true" />
                )}
                {copied === 'upi' ? 'Copied' : 'Copy UPI ID'}
              </button>
            </div>
          </div>
          {viewerIsPayer && (isNative || isMobileDevice) && launchAttempted && (
            <p
              className="mt-2 text-xs leading-5 text-[#73766d]"
              role="status"
            >
              No UPI app opened? Scan the QR or copy the UPI ID into your
              payment app.
            </p>
          )}
        </>
      )}
    </section>
  )
}
