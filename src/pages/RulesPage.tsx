import { Link } from 'react-router-dom'
import { Flame, ShieldCheck, Waves } from 'lucide-react'
import { SPECIALIST_ROLES } from '@/shared/constants'

export default function RulesPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8">
      <h1 className="font-display text-4xl font-bold uppercase tracking-wide text-slate-50">
        Field Manual & Rules
      </h1>
      <p className="mt-2 text-sm text-slate-300">
        Quick reference for Flash Point: Fire Rescue Family and Experienced modes.
      </p>

      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-[#2A323D] bg-[#161B22] p-4">
          <ShieldCheck className="h-5 w-5 text-emerald-400" aria-hidden="true" />
          <h2 className="mt-2 font-display text-lg font-bold uppercase text-slate-100">Win Goal</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">
            Rescue 7 victims by carrying or leading them to the Ambulance bay (or outside in Family mode).
          </p>
        </div>
        <div className="rounded-xl border border-[#2A323D] bg-[#161B22] p-4">
          <Flame className="h-5 w-5 text-red-400" aria-hidden="true" />
          <h2 className="mt-2 font-display text-lg font-bold uppercase text-slate-100">Loss Conditions</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">
            Lose immediately if 4 victims perish or the building accumulates 24 structural damage cubes.
          </p>
        </div>
        <div className="rounded-xl border border-[#2A323D] bg-[#161B22] p-4">
          <Waves className="h-5 w-5 text-cyan-400" aria-hidden="true" />
          <h2 className="mt-2 font-display text-lg font-bold uppercase text-slate-100">Deck Gun</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-300">
            Fire from the Fire Engine bay into its quadrant when no firefighter is inside. Drivers pay 2 AP and may reroll each die once.
          </p>
        </div>
      </div>

      <section className="mt-8 rounded-xl border border-[#2A323D] bg-[#161B22] p-5">
        <h2 className="font-display text-2xl font-bold uppercase text-slate-100">
          Specialist Roles
        </h2>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {Object.values(SPECIALIST_ROLES).map((role) => (
            <div
              key={role.id}
              className="flex items-start gap-3 rounded-lg border border-[#2A323D] bg-[#0F1319] p-3"
            >
              <img
                src={role.cardImage}
                alt={role.label}
                className="h-12 w-12 shrink-0 rounded-md object-cover object-top"
              />
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-display text-base font-bold text-slate-100">{role.label}</span>
                  <span className="font-mono text-[11px] font-bold text-amber-300">{role.baseAp} AP</span>
                </div>
                <p className="mt-0.5 text-xs text-slate-400">{role.summary}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <div className="mt-6">
        <Link
          to="/"
          className="inline-flex items-center rounded-md bg-[#F59E0B] px-4 py-2 font-display text-sm font-bold uppercase tracking-wider text-slate-950 hover:bg-amber-400"
        >
          Back to Mission Briefing
        </Link>
      </div>
    </div>
  )
}
