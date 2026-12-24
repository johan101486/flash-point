import { Link, useLocation } from 'react-router-dom'
import { BookOpen, Info, Users, Volume2, VolumeX } from 'lucide-react'
import { useAppDispatch, useAppSelector } from '@/store'
import { setSoundEnabled } from '@/store/gameSlice'
import BrandWordmark from './BrandWordmark'

export default function Navbar() {
  const { pathname } = useLocation()
  const dispatch = useAppDispatch()
  const soundEnabled = useAppSelector((s) => s.hotspot.soundEnabled)

  const links = [
    { to: '/lobby', label: 'Multiplayer', icon: Users },
    { to: '/rules', label: 'Rules', icon: BookOpen },
    { to: '/about', label: 'About', icon: Info },
  ]

  return (
    <header className="sticky top-0 z-40 border-b border-[#2A323D] bg-[#0F1319]/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-4 px-4">
        <Link to="/" className="group focus-visible:outline-2 focus-visible:outline-amber-400">
          <BrandWordmark />
        </Link>

        <nav className="flex items-center gap-1.5" aria-label="Main navigation">
          {links.map((item) => {
            const Icon = item.icon
            const active = pathname === item.to
            return (
              <Link
                key={item.to}
                to={item.to}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'border-amber-400/70 bg-amber-500/15 text-amber-100'
                    : 'border-transparent text-slate-300 hover:border-[#2A323D] hover:bg-[#161B22] hover:text-slate-100'
                }`}
              >
                <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{item.label}</span>
              </Link>
            )
          })}

          <button
            type="button"
            onClick={() => dispatch(setSoundEnabled(!soundEnabled))}
            aria-label={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            title={soundEnabled ? 'Mute sound' : 'Unmute sound'}
            className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-md border border-[#2A323D] bg-[#161B22] text-slate-300 transition-colors hover:border-slate-500 hover:text-slate-100"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4 text-slate-500" />}
          </button>
        </nav>
      </div>
    </header>
  )
}
