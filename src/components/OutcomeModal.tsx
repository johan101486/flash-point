import { AlertTriangle, Trophy } from 'lucide-react'
import { LOSE_DAMAGE, LOSE_LOST, WIN_RESCUED } from '@/shared/constants'
import { countLost, countRescued, countWallDamage } from '@/shared/engine'
import type { RoomState } from '@/shared/types'

interface OutcomeModalProps {
  room: RoomState
  onPlayAgain: () => void
  onReturnLobby: () => void
  onDismiss?: () => void
}

export default function OutcomeModal({ room, onPlayAgain, onReturnLobby, onDismiss }: OutcomeModalProps) {
  if (room.phase !== 'finished' || !room.outcome) return null

  const won = room.outcome === 'won'
  const rescued = countRescued(room)
  const lost = countLost(room)
  const damage = countWallDamage(room)

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="outcome-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E1116]/85 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-[#2A323D] bg-[#161B22] shadow-2xl">
        <div
          className={`h-1.5 w-full ${won ? 'bg-emerald-500/80' : 'cmd-hazard-stripe-h'}`}
          aria-hidden="true"
        />
        <div className="p-7">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-11 w-11 items-center justify-center rounded-lg border ${
                won
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                  : 'border-[#DC2626]/50 bg-[#DC2626]/15 text-red-400'
              }`}
            >
              {won ? <Trophy className="h-6 w-6" /> : <AlertTriangle className="h-6 w-6" />}
            </div>
            <div>
              <h2
                id="outcome-title"
                className="font-display text-3xl font-bold uppercase tracking-wide text-slate-50"
              >
                {won ? 'Mission Complete' : 'Building Lost'}
              </h2>
              <p className="text-sm text-slate-400">Turn {room.turnNumber}</p>
            </div>
          </div>

          <p className="mt-4 text-sm leading-relaxed text-slate-300">{room.outcomeReason}</p>

          <div className="mt-6 grid grid-cols-3 gap-4 border-y border-[#2A323D] bg-[#0F1319]/60 py-4 text-center">
            <div>
              <div className="font-mono text-2xl font-semibold text-emerald-400 tabular-nums">
                {rescued}/{WIN_RESCUED}
              </div>
              <div className="text-xs text-slate-400">Saved</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold text-red-400 tabular-nums">
                {lost}/{LOSE_LOST}
              </div>
              <div className="text-xs text-slate-400">Lost</div>
            </div>
            <div>
              <div className="font-mono text-2xl font-semibold text-[#F59E0B] tabular-nums">
                {damage}/{LOSE_DAMAGE}
              </div>
              <div className="text-xs text-slate-400">Damage</div>
            </div>
          </div>

          <div className="mt-6 flex flex-wrap items-center justify-end gap-2.5">
            {onDismiss && (
              <button
                type="button"
                onClick={onDismiss}
                className="rounded-md border border-[#2A323D] bg-[#0F1319] px-3.5 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-[#1E2530] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F59E0B] whitespace-nowrap shrink-0"
              >
                View Board
              </button>
            )}
            <button
              type="button"
              onClick={onReturnLobby}
              className="rounded-md border border-[#2A323D] bg-[#0F1319] px-3.5 py-2 text-sm font-medium text-slate-200 transition-colors hover:border-slate-500 hover:bg-[#1E2530] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F59E0B] whitespace-nowrap shrink-0"
            >
              Return to Lobby
            </button>
            <button
              type="button"
              onClick={onPlayAgain}
              className="rounded-md bg-[#F59E0B] px-4 py-2 font-display text-sm font-bold uppercase tracking-wider text-slate-950 transition-colors hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F59E0B] whitespace-nowrap shrink-0"
            >
              Play Again
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
