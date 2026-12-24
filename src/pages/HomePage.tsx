import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Flame, ShieldAlert, Users } from 'lucide-react'
import MapPicker from '@/components/MapPicker'
import RulesetPicker from '@/components/RulesetPicker'
import ScenarioPicker from '@/components/ScenarioPicker'
import SessionsPanel from '@/components/SessionsPanel'
import { useSessions } from '@/contexts/SessionsContext'
import type { Difficulty, MapId, Ruleset, ScenarioId } from '@/shared/types'
import { useAppDispatch } from '@/store'
import { createSoloGame } from '@/store/gameSlice'

export default function HomePage() {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const { clearActiveSoloSession } = useSessions()

  const [mapId, setMapId] = useState<MapId>('classic')
  const [ruleset, setRuleset] = useState<Ruleset>('experienced')
  const [difficulty, setDifficulty] = useState<Difficulty>('recruit')
  const [scenarios, setScenarios] = useState<ScenarioId[]>([])
  const [squadSize, setSquadSize] = useState(2)

  const handleLaunchSolo = () => {
    clearActiveSoloSession()
    dispatch(
      createSoloGame({
        mapId,
        ruleset,
        difficulty,
        scenarios,
        squadSize,
        startImmediately: false,
      }),
    )
    navigate('/solo')
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:py-12">
      <div className="grid gap-8 lg:grid-cols-[1.15fr_0.85fr] lg:items-start">
        {/* Left: Command brief & CTA */}
        <section className="flex flex-col gap-5">
          <div className="inline-flex w-fit items-center gap-2 rounded-md border border-amber-400/40 bg-amber-500/10 px-2.5 py-1 font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-amber-300">
            <Flame className="h-3.5 w-3.5" aria-hidden="true" />
            Cooperative Tactical Board Game
          </div>
          <h1 className="font-display text-5xl font-bold uppercase leading-[0.94] tracking-tight text-slate-50 sm:text-6xl">
            Flash Point:
            <span className="block text-[#F59E0B]">Fire Rescue</span>
          </h1>
          <p className="max-w-xl text-sm leading-relaxed text-slate-300 sm:text-base">
            Coordinate a squad of specialized firefighters against spreading smoke, flashovers,
            explosions, and structural collapse. Rescue 7 victims before the building gives way.
          </p>

          <div className="flex flex-wrap items-center gap-3 pt-1">
            <button
              type="button"
              onClick={handleLaunchSolo}
              className="inline-flex items-center gap-2 rounded-md bg-[#F59E0B] px-5 py-3 font-display text-base font-bold uppercase tracking-wider text-slate-950 shadow-[0_0_24px_rgba(245,158,11,0.3)] transition-colors hover:bg-amber-400"
            >
              Launch Solo Mission
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => navigate('/lobby')}
              className="inline-flex items-center gap-2 rounded-md border border-[#2A323D] bg-[#161B22] px-5 py-3 font-display text-base font-bold uppercase tracking-wider text-slate-100 transition-colors hover:border-slate-500 hover:bg-[#1E2530]"
            >
              <Users className="h-4 w-4 text-amber-400" aria-hidden="true" />
              Multiplayer Lobby
            </button>
          </div>

          <div className="mt-2 grid grid-cols-3 gap-3 rounded-xl border border-[#2A323D] bg-[#161B22]/80 p-4 text-xs">
            <div>
              <div className="font-mono text-lg font-bold text-amber-300 tabular-nums">4 Maps</div>
              <div className="mt-0.5 text-slate-400">Ranch, Beach, Brownstone, High Rise</div>
            </div>
            <div>
              <div className="font-mono text-lg font-bold text-emerald-300 tabular-nums">9 Roles</div>
              <div className="mt-0.5 text-slate-400">Crew Change at Fire Engine</div>
            </div>
            <div>
              <div className="font-mono text-lg font-bold text-red-300 tabular-nums">24 Dmg</div>
              <div className="mt-0.5 text-slate-400">Stop collapse & rescue 7</div>
            </div>
          </div>
        </section>

        {/* Right: Quick Solo Mission Configurator */}
        <section className="overflow-hidden rounded-xl border border-[#2A323D] bg-[#161B22] shadow-xl">
          <div className="cmd-hazard-stripe-h h-1.5 w-full" aria-hidden="true" />
          <div className="flex flex-col gap-5 p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-xl font-bold uppercase tracking-wide text-slate-100">
                Mission Briefing
              </h2>
              <ShieldAlert className="h-4 w-4 text-amber-400" aria-hidden="true" />
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-slate-300">Building Layout</span>
              <MapPicker value={mapId} onChange={setMapId} compact />
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-xs font-medium text-slate-300">Ruleset & Difficulty</span>
              <RulesetPicker
                ruleset={ruleset}
                difficulty={difficulty}
                onChange={(r, d) => {
                  setRuleset(r)
                  setDifficulty(d)
                }}
                compact
              />
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-slate-300">Squad Size</span>
                <span className="font-mono font-bold text-amber-300 tabular-nums">
                  {squadSize} Firefighters
                </span>
              </div>
              <div className="grid grid-cols-6 gap-1.5">
                {[1, 2, 3, 4, 5, 6].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setSquadSize(n)}
                    className={`rounded-md border py-1.5 font-mono text-xs font-bold transition-colors ${
                      squadSize === n
                        ? 'border-amber-400 bg-amber-500 text-slate-950'
                        : 'border-[#2A323D] bg-[#0F1319] text-slate-300 hover:border-slate-500'
                    }`}
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            {ruleset === 'experienced' && (
              <ScenarioPicker value={scenarios} onChange={setScenarios} compact />
            )}
          </div>
        </section>
      </div>

      {/* Cloud-synced saved sessions */}
      <SessionsPanel variant="home" />
    </div>
  )
}
