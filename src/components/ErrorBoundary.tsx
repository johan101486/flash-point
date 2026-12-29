import { Component, type ErrorInfo, type ReactNode } from 'react'
import { AlertTriangle, RotateCcw } from 'lucide-react'

interface ErrorBoundaryProps {
  children: ReactNode
}

interface ErrorBoundaryState {
  hasError: boolean
  message: string | null
}

export default class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false, message: null }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected interface error occurred.',
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error('UI ErrorBoundary caught error:', error, info.componentStack)
  }

  private handleReload = () => {
    window.location.reload()
  }

  private handleHome = () => {
    window.location.href = '/'
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }
    return (
      <main className="cmd-board-glow flex min-h-screen w-full items-center justify-center p-6 text-slate-100">
        <div className="w-full max-w-md overflow-hidden rounded-xl border border-[#2A323D] bg-[#161B22] shadow-2xl">
          <div className="cmd-hazard-stripe-h h-1.5 w-full" aria-hidden="true" />
          <div className="p-6">
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-[#DC2626]/50 bg-[#DC2626]/15 text-red-300">
                <AlertTriangle className="h-6 w-6" aria-hidden="true" />
              </div>
              <div>
                <h1 className="font-display text-2xl font-bold uppercase tracking-wide text-slate-50">
                  Command Display Interrupted
                </h1>
                <p className="text-xs text-slate-400">Your saved progress is safe on this device.</p>
              </div>
            </div>
            {this.state.message && (
              <p className="mt-4 rounded-md border border-[#2A323D] bg-[#0F1319] px-3 py-2 font-mono text-xs text-slate-300">
                {this.state.message}
              </p>
            )}
            <div className="mt-6 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={this.handleHome}
                className="rounded-md border border-[#2A323D] bg-[#0F1319] px-3.5 py-2 text-xs font-semibold text-slate-200 transition-colors hover:border-slate-500 hover:bg-[#1E2530]"
              >
                Home
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#F59E0B] px-4 py-2 text-xs font-bold uppercase tracking-wider text-slate-950 transition-colors hover:bg-amber-400"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Reload
              </button>
            </div>
          </div>
        </div>
      </main>
    )
  }
}
