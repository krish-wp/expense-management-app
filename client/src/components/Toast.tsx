import { createContext, useCallback, useContext, useState, type ReactNode } from 'react'

type ToastType = 'success' | 'error' | 'info'

type Toast = {
  id: string
  type: ToastType
  message: string
  exiting?: boolean
}

type ToastContextType = {
  showToast: (type: ToastType, message: string, duration?: number) => void
  dismissToast: (id: string) => void
}

const ToastContext = createContext<ToastContextType | null>(null)

let idCounter = 0

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])

  const showToast = useCallback(
    (type: ToastType, message: string, duration = 4000) => {
      const id = String(++idCounter)
      const toast: Toast = { id, type, message }
      setToasts((prev) => [...prev, toast])
      setTimeout(() => {
        setToasts((prev) =>
          prev.map((t) => (t.id === id ? { ...t, exiting: true } : t)),
        )
        setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 200)
      }, duration)
    },
    [],
  )

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id))
  }, [])

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}
      <div className="toast-container pointer-events-none">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={dismissToast} />
        ))}
      </div>
    </ToastContext.Provider>
  )
}

type ToastItemProps = { toast: Toast; onDismiss: (id: string) => void }

function ToastItem({ toast, onDismiss }: ToastItemProps) {
  const typeClass =
    toast.type === 'success' ? 'toast--success' : toast.type === 'error' ? 'toast--error' : 'toast--info'
  const icon =
    toast.type === 'success' ? (
      <svg className="toast-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M5 13l4 4L19 7" />
      </svg>
    ) : toast.type === 'error' ? (
      <svg className="toast-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M6 18L18 6M6 6l12 12" />
      </svg>
    ) : (
      <svg className="toast-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24">
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
      </svg>
    )

  const exitingClass = toast.exiting ? 'toast--exit' : ''

  return (
    <div
      className={`toast ${typeClass} ${exitingClass}`}
      role="alert"
      aria-live="polite"
    >
      {icon}
      <span className="toast-message">{toast.message}</span>
      <div className="toast-progress" />
      <button
        type="button"
        className="toast-close"
        aria-label="Dismiss"
        onClick={() => onDismiss(toast.id)}
      >
        ✕
      </button>
    </div>
  )
}

export function useToast() {
  const ctx = useContext(ToastContext)
  if (!ctx) throw new Error('useToast used outside ToastProvider')
  return ctx
}
