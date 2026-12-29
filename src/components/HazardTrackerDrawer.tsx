import { useEffect, useRef } from 'react'
import { Flame, X } from 'lucide-react'
import type { RoomState } from '@/shared/types'
import HazardProbabilityWidget from './HazardProbabilityWidget'

interface HazardTrackerDrawerProps {
  open: boolean
  onClose: () => void
  room: RoomState
}

export default function HazardTrackerDrawer({
  open,
  onClose,
  room,
}: HazardTrackerDrawerProps) {
  const closeBtnRef = useRef<HTMLButtonElement | null>(null)

  useEffect(() => {
    if (!open) return
    const timer = window.setTimeout(() => closeBtnRef.current?.focus(), 60)
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('keydown', onKeyDown)
    }
  }, [open, onClose])

  return (
    <div
      aria-hidden={!open}
      className={`fixed inset-0 z-50 ${open ? 'pointer-events-auto' : 'pointer-events-none'}`}
    >
      {/* Backdrop scrim */}
      <button
        type="button"
        tabIndex={open ? 0 : -1}
        aria-label="Close hazard tracker drawer"
        onClick={onClose}
        className={`absolute inset-0 bg-[#0E1116]/75 backdrop-blur-[2px] transition-opacity duration-200 ease-out motion-reduce:transition-none ${
          open ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Slide-over panel */}
      <aside
        role="dialog"
        aria-modal="true"
        aria-label="Hazard tracker"
        className={`fixed inset-y-0 right-0 flex w-full max-w-md flex-col border-l border-[#2A323D] bg-[#161B22]/98 shadow-2xl transition-transform duration-200 ease-out motion-reduce:transition-none ${
          open ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="cmd-hazard-stripe-h h-1 w-full shrink-0" aria-hidden="true" />
        {/* Header */}
        <header className="flex items-start justify-between gap-3 border-b border-[#2A323D] px-5 py-4">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-[#F59E0B]" aria-hidden="true" />
              <h2 className="font-display text-xl font-bold uppercase tracking-wide text-slate-50">
                Hazard Tracker
              </h2>
            </div>
            <p className="mt-1 text-xs text-slate-400">
              Live threat supply, roll odds, and blast exposure
            </p>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close hazard tracker"
            className="shrink-0 rounded-md border border-[#2A323D] bg-[#0F1319] p-1.5 text-slate-300 transition-colors hover:border-slate-500 hover:bg-[#1E2530] hover:text-slate-50 focus-visible:outline-2 focus-visible:outline-[#F59E0B]"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </header>

        {/* Scrollable breakdown */}
        <div className="flex-1 overflow-y-auto px-5 py-5">
          <HazardProbabilityWidget room={room} defaultDetailsOpen embedded />
        </div>

        <footer className="flex items-center justify-between border-t border-[#2A323D] bg-[#0F1319]/70 px-5 py-3 text-[11px] text-slate-400">
          <span>
            Press <kbd className="rounded border border-[#2A323D] bg-[#161B22] px-1 font-mono text-[10px] text-slate-300">H</kbd> to toggle
          </span>
          <span>
            <kbd className="rounded border border-[#2A323D] bg-[#161B22] px-1 font-mono text-[10px] text-slate-300">Esc</kbd> to close
          </span>
        </footer>
      </aside>
    </div>
  )
}
