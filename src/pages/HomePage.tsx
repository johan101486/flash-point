import { ArrowRight, Flame, ShieldCheck, Users } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import SessionsPanel from '@/components/SessionsPanel'
import { useSessions } from '@/contexts/SessionsContext'
import { LOSE_DAMAGE, LOSE_LOST, WIN_RESCUED } from '@/shared/constants'
import { useAppDispatch } from '@/store'
import { createSoloGame } from '@/store/gameSlice'

export default function HomePage() {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const { clearActiveSoloSession } = useSessions()

  const handleStartSolo = () => {
    clearActiveSoloSession()
    dispatch(createSoloGame({ squadSize: 2, startImmediately: false }))
    navigate('/solo')
  }

  return (
    <main className="mx-auto flex w-full max-w-[1440px] flex-1 flex-col px-4 py-8 sm:px-6 lg:py-12">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-2xl border border-slate-800 bg-slate-900">
        <img
          src="/images/homepage_bg.jpg"
          alt="Fire rescue team silhouetted against warm embers"
          referrerPolicy="no-referrer"
          className="h-[460px] w-full object-cover object-center opacity-55 sm:h-[520px]"
        />
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-gradient-to-r from-slate-950/95 via-slate-950/75 to-slate-950/35"
        />

        <div className="absolute inset-0 flex flex-col justify-center p-8 sm:p-12 lg:p-16">
          <p className="text-sm font-medium text-amber-400">
            Cooperative Fire-Rescue Board Game · 1–6 Players
          </p>
          <h1
            className="mt-3 max-w-2xl font-display text-5xl font-bold leading-[1.02] tracking-tight text-slate-50 sm:text-6xl lg:text-7xl"
            style={{ textWrap: 'balance' }}
          >
            Flash Point: Fire Rescue
          </h1>
          <p className="mt-4 max-w-xl text-base leading-relaxed text-slate-300 sm:text-lg">
            Coordinate your squad inside a burning house. Breach walls, contain flashovers, and
            carry trapped residents outside before smoke ignites and the structure collapses.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={handleStartSolo}
              className="inline-flex items-center gap-2 rounded-md bg-amber-500 px-6 py-3 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0"
            >
              Start Solo Game
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <Link
              to="/lobby"
              className="inline-flex items-center gap-2 rounded-md border border-slate-600 bg-slate-900/70 px-6 py-3 text-sm font-semibold text-slate-100 transition-colors hover:border-slate-400 hover:bg-slate-800/80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-400 whitespace-nowrap shrink-0"
            >
              Browse Lobbies
            </Link>
          </div>
        </div>
      </section>

      {/* Saved Cloud Sessions */}
      <SessionsPanel variant="home" />

      {/* Core objectives strip */}
      <section className="mt-10 grid gap-8 border-t border-slate-800/90 pt-8 md:grid-cols-3">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-emerald-400">
            <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            <h2 className="font-display text-2xl font-bold text-slate-50">
              Rescue {WIN_RESCUED} Victims
            </h2>
          </div>
          <p className="text-sm leading-relaxed text-slate-400">
            Move into unrevealed POI markers to discover residents and pets, then carry them past
            the outer walls to safety.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-orange-400">
            <Flame className="h-5 w-5" aria-hidden="true" />
            <h2 className="font-display text-2xl font-bold text-slate-50">
              Prevent Collapse
            </h2>
          </div>
          <p className="text-sm leading-relaxed text-slate-400">
            Every turn spreads smoke, ignites adjacent hazards, and risks explosions. Keep wall
            damage under <span className="font-mono text-slate-200 tabular-nums">{LOSE_DAMAGE}</span>{' '}
            and losses under <span className="font-mono text-slate-200 tabular-nums">{LOSE_LOST}</span>.
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2 text-amber-400">
            <Users className="h-5 w-5" aria-hidden="true" />
            <h2 className="font-display text-2xl font-bold text-slate-50">
              Live Squad Play
            </h2>
          </div>
          <p className="text-sm leading-relaxed text-slate-400">
            Play immediately in local solo mode with 1 or 2 firefighters, or share a live room link
            for WebSocket-synced multiplayer with room chat.
          </p>
        </div>
      </section>
    </main>
  )
}
