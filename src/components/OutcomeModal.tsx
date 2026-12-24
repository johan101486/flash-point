import { Link } from 'react-router-dom'
import { RotateCcw, ShieldCheck, Skull } from 'lucide-react'
import { countLost, countRescued, countWallDamage } from '@/shared/engine'
import { MAX_WALL_DAMAGE, WIN_RESCUED } from '@/shared/constants'
import type { RoomState } from '@/shared/types'

interface OutcomeModalProps {
  room: RoomState
  onPlayAgain: () => void
}

export default function OutcomeModal({ room, onPlayAgain }: OutcomeModalProps) {
  if (room.phase !== 'finished' || !room.outcome) return null
  const won = room.outcome === 'won'

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={won ? 'Mission Victory' : 'Mission Failed'}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4 backdrop-blur-sm"
    >
      <div className="w-full max-w-md overflow-hidden rounded-xl border border-[#2A323D] bg-[#161B22] shadow-2xl">
        <div className="cmd-hazard-stripe-h h-1.5 w-full" aria-hidden="true" />
        <div className="flex flex-col items-center gap-4 p-6 text-center">
          <div
            className={`flex h-14 w-14 items-center justify-center rounded-full border ${
              won
                ? 'border-emerald-400/70 bg-emerald-500/20 text-emerald-300'
                : 'border-red-500/70 bg-red-600/20 text-red-300'
            }`}
          >
            {won ? <ShieldCheck className="h-8 w-8" /> : <Skull className="h-8 w-8" />}
          </div>
          <div>
            <h2 className="font-display text-3xl font-bold uppercase tracking-wide text-slate-50">
              {won ? 'Mission Accomplished' : 'Structure Lost'}
            </h2>
            <p className="mt-1 text-sm text-slate-300">{room.outcomeReason}</p>
          </div>
          <div className="grid w-full grid-cols-3 gap-2 rounded-lg border border-[#2A323D] bg-[#0F1319] p-3 font-mono text-xs tabular-nums">
            <div>
              <div className="text-[10px] uppercase text-slate-400">Saved</div>
              <div className="mt-0.5 text-base font-bold text-emerald-300">
                {countRescued(room)}/{WIN_RESCUED}
              </div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400">Lost</div>
              <div className="mt-0.5 text-base font-bold text-rose-300">{countLost(room)}/4</div>
            </div>
            <div>
              <div className="text-[10px] uppercase text-slate-400">Damage</div>
              <div className="mt-0.5 text-base font-bold text-amber-300">
                {countWallDamage(room)}/{MAX_WALL_DAMAGE}
              </div>
            </div>
          </div>
          <div className="flex w-full items-center gap-2">
            <button
              type="button"
              onClick={onPlayAgain}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-md bg-[#F59E0B] px-4 py-2.5 font-display text-sm font-bold uppercase tracking-wider text-slate-950 transition-colors hover:bg-amber-400"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Play Again
            </button>
            <Link
              to="/"
              className="inline-flex items-center justify-center rounded-md border border-[#2A323D] bg-[#0F1319] px-4 py-2.5 font-display text-sm font-bold uppercase tracking-wider text-slate-200 transition-colors hover:border-slate-500"
            >
              Home
            </Link>
          </div>
        </div>
      </div>
    </div>
  )
}
