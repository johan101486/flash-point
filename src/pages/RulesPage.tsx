import RoleCard from '@/components/RoleCard'
import { DIFFICULTY_OPTIONS, LOSE_DAMAGE, LOSE_LOST, SPECIALIST_ROLES, WIN_RESCUED } from '@/shared/constants'

export default function RulesPage() {
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-10 sm:px-6">
      <header className="max-w-3xl border-b border-slate-800 pb-6">
        <p className="text-xs font-medium text-amber-400">How to Play</p>
        <h1 className="mt-2 font-display text-4xl font-bold tracking-tight text-slate-50 sm:text-5xl">
          Game Rules
        </h1>
        <p className="mt-3 text-base leading-relaxed text-slate-300">
          Flash Point: Fire Rescue is a cooperative tactical game. Everyone works on the same squad
          and wins or loses together. Start in Family mode or toggle Experienced mode for specialist
          roles, hot spots, hazmat barrels, and emergency vehicles.
        </p>
      </header>

      <div className="mt-8 space-y-10 text-sm leading-relaxed text-slate-300">
        <section className="max-w-3xl">
          <h2 className="font-display text-2xl font-bold text-slate-50">01. Objective</h2>
          <p className="mt-2">
            Rescue <strong className="text-emerald-300">{WIN_RESCUED} victims</strong> by carrying
            them outside the building walls (or to the active <strong className="text-sky-300">Ambulance bay</strong> in
            Experienced mode). The mission ends in defeat if{' '}
            <strong className="text-red-300">{LOSE_LOST} victims</strong> are lost to the fire or
            the building suffers{' '}
            <strong className="text-amber-300">{LOSE_DAMAGE} total wall damage</strong> and
            collapses.
          </p>
        </section>

        <section className="max-w-3xl">
          <h2 className="font-display text-2xl font-bold text-slate-50">02. Turn Structure</h2>
          <ol className="mt-3 list-decimal space-y-2 pl-5">
            <li>
              <strong className="text-slate-100">Spend Action Points (AP):</strong> You gain your
              role&apos;s base AP each turn (4 AP in Family mode; Generalist 5, CAFS 3, other
              specialists 4) and may carry over up to 4 unspent AP (up to 8 AP standard, 9 AP
              Generalist, 7 AP CAFS). Move, toggle doors, chop walls, extinguish hazards, or carry
              and lead victims.
            </li>
            <li>
              <strong className="text-slate-100">Advance Fire:</strong> When you click End Turn, a
              random interior space receives smoke. Smoke on smoke becomes fire; smoke on fire
              triggers an explosion and shockwave. Any fire pushed onto exterior spaces is removed.
            </li>
            <li>
              <strong className="text-slate-100">Flashover, Hazmat &amp; Flare-Ups:</strong> Smoke
              adjacent to fire ignites across open edges, then fire-touched Hazmat barrels explode
              (adding a Hot Spot from reserve). In Experienced mode, landing on a Hot Spot triggers
              a Flare-Up bonus advance (repeating only if the next target also has a Hot Spot), then
              adds one Hot Spot to the final target.
            </li>
            <li>
              <strong className="text-slate-100">Knock Downs &amp; Replenish POIs:</strong> Caught
              firefighters drop carried/led victims and hazmat and recover at the Ambulance bay.
              Active Points of Interest replenish back up to 3 markers (Experienced follows the
              48-cell arrow map without deleting hazards; Family clears hazards and reveals POIs
              placed on firefighters).
            </li>
          </ol>
        </section>

        <section className="max-w-3xl">
          <h2 className="font-display text-2xl font-bold text-slate-50">03. Action Costs</h2>
          <div className="mt-3 overflow-hidden rounded-lg border border-slate-800">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-800 bg-slate-900/90 text-xs text-slate-400">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Action</th>
                  <th className="px-4 py-2.5 font-medium">Cost</th>
                  <th className="px-4 py-2.5 font-medium">Notes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80 bg-slate-900/40">
                <tr>
                  <td className="px-4 py-2.5 text-slate-100">Move to clear or smoke</td>
                  <td className="px-4 py-2.5 font-mono text-amber-300 tabular-nums">1 AP</td>
                  <td className="px-4 py-2.5 text-slate-400">Orthogonal adjacent squares only</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 text-slate-100">Move into fire</td>
                  <td className="px-4 py-2.5 font-mono text-amber-300 tabular-nums">2 AP</td>
                  <td className="px-4 py-2.5 text-slate-400">Cannot end your turn on fire</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 text-slate-100">Move while carrying victim</td>
                  <td className="px-4 py-2.5 font-mono text-amber-300 tabular-nums">2 AP</td>
                  <td className="px-4 py-2.5 text-slate-400">
                    Treated victims can be led (0 AP penalty) alongside 1 carried victim
                  </td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 text-slate-100">Open or close door</td>
                  <td className="px-4 py-2.5 font-mono text-amber-300 tabular-nums">1 AP</td>
                  <td className="px-4 py-2.5 text-slate-400">Must be adjacent to the door</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 text-slate-100">Chop wall</td>
                  <td className="px-4 py-2.5 font-mono text-amber-300 tabular-nums">2 AP</td>
                  <td className="px-4 py-2.5 text-slate-400">1 AP for Rescue Specialist</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 text-slate-100">Remove smoke / fire to smoke</td>
                  <td className="px-4 py-2.5 font-mono text-amber-300 tabular-nums">1 AP</td>
                  <td className="px-4 py-2.5 text-slate-400">2× cost for Rescue & Paramedic</td>
                </tr>
                <tr>
                  <td className="px-4 py-2.5 text-slate-100">Fully extinguish fire</td>
                  <td className="px-4 py-2.5 font-mono text-amber-300 tabular-nums">2 AP</td>
                  <td className="px-4 py-2.5 text-slate-400">Clears fire completely</td>
                </tr>
              </tbody>
            </table>
          </div>
        </section>

        <section className="max-w-3xl">
          <h2 className="font-display text-2xl font-bold text-slate-50">04. Explosions & Knockdowns</h2>
          <p className="mt-2">
            An explosion sends shockwaves up, down, left, and right across contiguous fire squares.
            Closed doors are destroyed and halt the shockwave; open doors are blown off while the
            shockwave continues. Walls absorb one shockwave hit per damage level. Any firefighter
            caught in fire at the end of a turn is knocked down and rushed to the nearest exterior
            ambulance zone (dropping any victim or hazmat barrel they were carrying).
          </p>
        </section>

        <section className="space-y-6 border-t border-slate-800 pt-8">
          <div className="max-w-3xl">
            <h2 className="font-display text-2xl font-bold text-slate-50">05. Experienced Mode</h2>
            <p className="mt-2">
              Toggle <strong className="text-amber-300">Experienced</strong> when creating a room or
              during pre-game staging to add difficulty presets, specialist roles, Hot Spots, Hazmat
              barrels, and driveable emergency vehicles.
            </p>
          </div>

          <div className="max-w-3xl">
            <h3 className="text-base font-semibold text-slate-100">Difficulty Setup</h3>
            <div className="mt-2.5 overflow-hidden rounded-lg border border-slate-800">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-slate-800 bg-slate-900/90 text-xs text-slate-400">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Preset</th>
                    <th className="px-4 py-2.5 font-medium">Starting Blasts</th>
                    <th className="px-4 py-2.5 font-medium">Hot Spots</th>
                    <th className="px-4 py-2.5 font-medium">Hazmat Barrels</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80 bg-slate-900/40 font-mono tabular-nums">
                  {DIFFICULTY_OPTIONS.map((d) => (
                    <tr key={d.id}>
                      <td className="px-4 py-2.5 font-sans font-medium text-slate-100">{d.label}</td>
                      <td className="px-4 py-2.5 text-amber-300">{d.startExplosions}</td>
                      <td className="px-4 py-2.5 text-orange-300">
                        {d.initialHotSpots} initial / {d.hotSpotReserve} reserve
                      </td>
                      <td className="px-4 py-2.5 text-slate-200">{d.hazmatCount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h3 className="text-base font-semibold text-slate-100">Specialist Roles</h3>
            <p className="mt-1 text-xs text-slate-400">
              Each firefighter fills a unique specialist role. As the first action of a turn started
              on the Fire Engine bay, you may perform a Crew Change for 2 AP (recalculating AP from
              saved AP + new role base AP − 2). The CAFS Firefighter may use at most 1 Command AP
              per turn from the Fire Captain.
            </p>
            <div className="mt-4 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
              {Object.values(SPECIALIST_ROLES).map((r) => (
                <RoleCard key={r.id} role={r.id} />
              ))}
            </div>
          </div>

          <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
              <h3 className="text-sm font-semibold text-orange-200">Hot Spots &amp; Hazmat</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                When fire advances onto a Hot Spot marker, it triggers a Flare-Up bonus advance
                (chaining only if the next target already has a Hot Spot), then places one new Hot
                Spot from reserve on the final target. Hazmat barrels explode when reached by fire
                and leave a Hot Spot from reserve — carry them outside (2 AP/step) or let the Hazmat
                Technician defuse them safely for 2 AP.
              </p>
            </div>
            <div className="rounded-lg border border-slate-800 bg-slate-900/50 p-4">
              <h3 className="text-sm font-semibold text-sky-200">Emergency Vehicles &amp; Deck Gun</h3>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">
                At the start of an Experienced match, the first player places the Fire Engine and
                then the Ambulance directly onto their glowing board bays before deploying
                firefighters. Each vehicle occupies a 2-cell perimeter spot along a 4-stop circular
                track. Any firefighter standing on the Fire Engine may drive it (2 AP/stop, must ride
                along), and any firefighter anywhere on the board may radio the Ambulance to move
                remotely (2 AP/stop). Firefighters on a moving vehicle may opt to ride for 0 AP and
                pick which destination bay space (A or B) to occupy. Any carried, led, or ground
                victim in an arriving Ambulance bay is rescued immediately.
              </p>
              <p className="mt-2 text-xs leading-relaxed text-slate-300">
                Any firefighter standing on the Fire Engine may fire the Deck Gun (4 AP, or 2 AP
                for the Driver / Operator) when zero firefighters are inside its target quadrant
                (Q0–Q3). Roll Red d6 (Row) and Black d8 (Col), flipping out-of-bounds dice
                (7−red, 9−black); the Driver may reroll one or both dice once each. Water clears all
                fire and smoke on the target and orthogonally adjacent cells not blocked by intact
                walls or closed doors, without harming victims, POIs, hazmat, or walls.
              </p>
            </div>
          </div>
        </section>
      </div>
    </main>
  )
}
