import { useEffect } from 'react'
import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react'
import { useAppDispatch, useAppSelector } from '@/store'
import { dismissToast, type ToastItem } from '@/store/gameSlice'

function ToastRow({ toast }: { toast: ToastItem }) {
  const dispatch = useAppDispatch()

  useEffect(() => {
    const timer = window.setTimeout(() => dispatch(dismissToast(toast.id)), 4200)
    return () => window.clearTimeout(timer)
  }, [toast.id, dispatch])

  const style =
    toast.tone === 'success'
      ? 'border-emerald-500/60 bg-emerald-950/90 text-emerald-100'
      : toast.tone === 'warning'
        ? 'border-amber-400/65 bg-[#1C160C]/95 text-amber-100'
        : toast.tone === 'error'
          ? 'border-red-500/70 bg-red-950/92 text-red-100'
          : 'border-[#2A323D] bg-[#161B22]/95 text-slate-100'

  const Icon =
    toast.tone === 'success'
      ? CheckCircle2
      : toast.tone === 'warning'
        ? AlertTriangle
        : toast.tone === 'error'
          ? XCircle
          : Info

  return (
    <div
      role="status"
      className={`pointer-events-auto flex items-center gap-2.5 rounded-lg border px-3.5 py-2.5 text-xs shadow-xl backdrop-blur-md ${style}`}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
      <span className="flex-1 font-medium leading-snug">{toast.text}</span>
      <button
        type="button"
        onClick={() => dispatch(dismissToast(toast.id))}
        aria-label="Dismiss notification"
        className="rounded p-0.5 opacity-70 transition-opacity hover:opacity-100"
      >
        <X className="h-3.5 w-3.5" aria-hidden="true" />
      </button>
    </div>
  )
}

export default function ToastHost() {
  const toasts = useAppSelector((s) => s.hotspot.toasts)
  if (toasts.length === 0) return null

  return (
    <div className="pointer-events-none fixed right-4 bottom-4 z-[70] flex w-full max-w-sm flex-col gap-2">
      {toasts.map((t) => (
        <ToastRow key={t.id} toast={t} />
      ))}
    </div>
  )
}
