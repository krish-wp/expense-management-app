import {
  Component,
  type ErrorInfo,
  type ReactNode,
} from 'react'

type Props = {
  children: ReactNode
  fallback?: ReactNode
}

type State = {
  hasError: boolean
  error: Error | null
}

/**
 * Catches render/lifecycle errors in its subtree so a single component crash
 * doesn't unmount the entire React tree (blank screen, no recovery).
 * Renders `fallback` (or a default message) when an error is caught.
 */
export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false, error: null }

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error }
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Error boundary caught an error:', error, {
      componentStack: errorInfo.componentStack,
    })
  }

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) return this.props.fallback
      return (
        <div
          role="alert"
          className="rounded-[1.5rem] border-0 bg-[#8e4236]/10 px-5 py-6 text-center"
        >
          <p className="text-sm font-semibold text-[#8e4236]">
            Something went wrong.
          </p>
          <button
            type="button"
            onClick={() => {
              this.setState({ hasError: false, error: null })
            }}
            className="mt-3 rounded-xl bg-[#526832] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#405424] active:scale-[.98]"
          >
            Try again
          </button>
        </div>
      )
    }
    return this.props.children
  }
}
