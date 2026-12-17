import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { QRCodeSVG } from 'qrcode.react'
import {
  Check,
  Copy,
  ExternalLink,
  MessageCircle,
} from 'lucide-react'
import { formatPaise, type User } from '../api'
import { buildUpiUri, isValidUpiId } from '../upi'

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

/** Render a QR SVG element to a PNG `File` sized for sharing (~256 px). */
async function svgElementToPngFile(svg: SVGSVGElement, size: number): Promise<File | null> {
  const serializer = new XMLSerializer()
  const svgString = serializer.serializeToString(svg)

  const image = await new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Failed to load QR SVG into image'))
    img.src = `data:image/svg+xml;base64,${btoa(unescape(encodeURIComponent(svgString)))}`
  })

  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  ctx.drawImage(image, 0, 0, size, size)

  const blob = await new Promise<Blob | null>((resolve) => {
    canvas.toBlob((b) => resolve(b), 'image/png')
  })
  if (!blob) return null

  return new File([blob], 'yuno-upi-qr.png', { type: 'image/png' })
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
  const target = viewerIsPayer ? friend : me
  const targetUpiId = target.upiId
  const validTargetUpi = targetUpiId != null && isValidUpiId(targetUpiId)

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(null), 2000)
    return () => clearTimeout(timer)
  }, [copied])

  const qrRef = useRef<SVGSVGElement>(null)

  const uri = useMemo(() => {
    if (!targetUpiId || !validTargetUpi || !amountPaise) return null
    return buildUpiUri({
      upiId: targetUpiId!,
      payeeName: target.name,
      amountPaise,
      note,
    })
  }, [targetUpiId, validTargetUpi, amountPaise, target.name, note])

  const amountLabel = amountPaise ? formatPaise(amountPaise) : 'the balance'
  const noteSuffix = note.trim() ? ` for ${note.trim()}` : ''
  const shareText = viewerIsPayer
    ? `Pay ${friend.name} ${amountLabel}${noteSuffix} on UPI via YUNO`
    : `Please pay me ${amountLabel}${noteSuffix} on UPI: ${targetUpiId ?? ''} via YUNO`

  async function handleCopyUpiId() {
    if (!targetUpiId) return
    const ok = await copyText(targetUpiId)
    if (ok) setCopied('upi')
  }

  async function handleShareQrImage() {
    if (!uri || !targetUpiId) return
    const svgEl = qrRef.current
    if (!svgEl) return

    let file: File | null = null
    try {
      file = await svgElementToPngFile(svgEl, 256)
    } catch {
      // QR PNG could not be rendered; fall through to text share
    }

    if (
      file &&
      typeof navigator !== 'undefined' &&
      typeof navigator.share === 'function'
    ) {
      try {
        await navigator.share({ title: 'Pay via UPI', text: shareText, files: [file] })
        return
      } catch {
        // `files` share not supported or user cancelled; fall through below
      }
    }

    await handleShare()
  }

  async function handleShare() {
    if (typeof navigator !== 'undefined' && 'share' in navigator) {
      try {
        await (navigator as Navigator & { share?: (data: ShareData) => Promise<void> }).share!({
          title: 'Pay via UPI',
          text: shareText,
          url: uri ?? undefined,
        })
        return
      } catch {
        // User cancelled or share failed; fall through to copy fallback
      }
    }
    if (targetUpiId) {
      await copyText(targetUpiId)
      setCopied('upi')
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
                  ref={qrRef}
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
                Scan the QR above, or share the QR code to request payment.
              </p>
            </div>

            <div className="col-span-2 flex flex-wrap gap-2 sm:col-span-1 sm:col-start-2">
              <button
                type="button"
                onClick={handleShareQrImage}
                className={PRIMARY_ACTION}
              >
                <ExternalLink size={15} aria-hidden="true" />
                Share QR via UPI app
              </button>
              <button
                type="button"
                onClick={handleCopyUpiId}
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
        </>
      )}
    </section>
  )
}
