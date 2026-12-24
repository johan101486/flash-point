import { Link } from 'react-router-dom'

export default function AboutPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="font-display text-4xl font-bold uppercase tracking-wide text-slate-50">
        About Flash Point: Fire Rescue
      </h1>
      <p className="mt-3 text-sm leading-relaxed text-slate-300">
        Flash Point: Fire Rescue is a digital tabletop companion built for solo tactical play and
        real-time cooperative multiplayer. Coordinate specialists, manage spreading hazards, drive
        emergency vehicles, and save civilians across four distinct architectural maps.
      </p>
      <p className="mt-3 text-sm leading-relaxed text-slate-400">
        Progress is saved locally for offline solo play, and signed-in players can sync solo and
        multiplayer sessions to the cloud across devices.
      </p>
      <div className="mt-6">
        <Link
          to="/"
          className="inline-flex items-center rounded-md border border-[#2A323D] bg-[#161B22] px-4 py-2 text-xs font-semibold text-slate-100 hover:border-amber-400"
        >
          Return Home
        </Link>
      </div>
    </div>
  )
}
