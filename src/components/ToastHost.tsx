import { useEffect } from 'react'
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { useAppDispatch, useAppSelector } from '@/store'
import { dismissToast } from '@/store/gameSlice'

export default function ToastHost() {
  const toasts = useAppSelector((s) => s.hotspot.toasts)
  const dispatch = useAppDispatch()

  useEffect(() => {
    if (toasts.length === 0) return
    const latest = toasts[toasts.length - 1]
    const timer = window.setTimeout(() => {
      dispatch(dismissToast(latest.id))
    }, 3400)
    return () => window.clearTimeout(timer)
  }, [toasts, dispatch])

  if (toasts.length === 0) return null

  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed right-4 bottom-4 z-50 flex w-full max-w-sm flex-col gap-2"
    >
      {toasts.map((toast) => {
        const Icon =
          toast.tone === 'error'
            ? AlertCircle
            : toast.tone === 'success'
              ? CheckCircle2
              : Info
        const toneClasses =
          toast.tone === 'error'
            ? 'border-red-500/40 bg-slate-900/95 text-red-100'
            : toast.tone === 'success'
              ? 'border-emerald-500/40 bg-slate-900/95 text-emerald-100'
              : 'border-slate-700 bg-slate-900/95 text-slate-100'

        return (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto flex items-start gap-2.5 rounded-lg border px-3.5 py-2.5 text-sm shadow-xl backdrop-blur ${toneClasses}`}
          >
            <Icon className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="flex-1 leading-snug">{toast.text}</span>
            <button
              type="button"
              onClick={() => dispatch(dismissToast(toast.id))}
              aria-label="Dismiss notification"
              className="text-slate-400 transition-colors hover:text-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
