import { ExternalLink } from 'lucide-react'

const CREATORS = [
  'Ana Calabano',
  'Lynne Jiang',
  'Marina Hoashi',
  'Jing Wang',
]

export default function AboutPage() {
  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-10 sm:px-6">
      <header className="border-b border-slate-800 pb-6">
        <p className="text-xs font-medium text-amber-400">Project Credits</p>
        <h1 className="mt-2 font-display text-4xl font-bold tracking-tight text-slate-50 sm:text-5xl">
          About Flash Point
        </h1>
        <p className="mt-3 text-base leading-relaxed text-slate-300">
          Originally created as an online cooperative adaptation of the board game Flash Point: Fire
          Rescue, and refactored onto TypeScript, React 19, Vite, Redux Toolkit, Tailwind CSS, and
          WebSocket-powered live multiplayer.
        </p>
      </header>

      <section className="mt-8">
        <h2 className="font-display text-2xl font-bold text-slate-50">Original Creators</h2>
        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {CREATORS.map((name) => (
            <li
              key={name}
              className="rounded-lg border border-slate-800 bg-slate-900/60 px-4 py-3 text-sm font-medium text-slate-100"
            >
              {name}
            </li>
          ))}
        </ul>
      </section>

      <section className="mt-10 border-t border-slate-800 pt-8">
        <h2 className="font-display text-2xl font-bold text-slate-50">Source Repository</h2>
        <p className="mt-2 text-sm text-slate-400">
          Explore the original open-source project on GitHub.
        </p>
        <a
          href="https://github.com/flash-point-fire-rescue/flash-point-fire-rescue"
          target="_blank"
          rel="noopener noreferrer"
          className="mt-4 inline-flex items-center gap-2 rounded-md border border-slate-700 px-4 py-2 text-sm font-medium text-amber-300 transition-colors hover:border-amber-400 hover:bg-slate-800"
        >
          flash-point-fire-rescue / flash-point-fire-rescue
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>
      </section>
    </main>
  )
}
