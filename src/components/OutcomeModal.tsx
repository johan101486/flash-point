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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md rounded-xl border border-slate-700 bg-slate-900 p-7 shadow-2xl">
        <div className="flex items-center gap-3">
          <div
            className={`flex h-11 w-11 items-center justify-center rounded-lg ${
              won ? 'bg-emerald-500/15 text-emerald-400' : 'bg-red-500/15 text-red-400'
            }`}
          >
            {won ? <Trophy className="h-6 w-6" /> : <AlertTriangle className="h-6 w-6" />}
          </div>
          <div>
            <h2
              id="outcome-title"
              className="font-display text-3xl font-bold tracking-wide text-slate-50"
            >
              {won ? 'Mission Complete' : 'Building Lost'}
            </h2>
            <p className="text-sm text-slate-400">Turn {room.turnNumber}</p>
          </div>
        </div>

        <p className="mt-4 text-sm leading-relaxed text-slate-300">{room.outcomeReason}</p>

        <div className="mt-6 grid grid-cols-3 gap-4 border-y border-slate-800 py-4 text-center">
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
            <div className="font-mono text-2xl font-semibold text-amber-400 tabular-nums">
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
              className="rounded-md border border-slate-700 px-3.5 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0"
            >
              View Board
            </button>
          )}
          <button
            type="button"
            onClick={onReturnLobby}
            className="rounded-md border border-slate-700 px-3.5 py-2 text-sm font-medium text-slate-200 transition-colors hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0"
          >
            Return to Lobby
          </button>
          <button
            type="button"
            onClick={onPlayAgain}
            className="rounded-md bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0"
          >
            Play Again
          </button>
        </div>
      </div>
    </div>
  )
}
