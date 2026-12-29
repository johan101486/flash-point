import { NavLink, useLocation, useNavigate } from 'react-router-dom'
import BrandWordmark from '@/components/BrandWordmark'
import { useSessions } from '@/contexts/SessionsContext'
import { realtimeClient } from '@/lib/wsClient'
import { useAppDispatch, useAppSelector } from '@/store'
import { createSoloGame } from '@/store/gameSlice'

const NAV_ITEMS = [
  { to: '/', label: 'Home', end: true },
  { to: '/lobby', label: 'Lobby', end: false },
  { to: '/rules', label: 'Rules', end: false },
  { to: '/about', label: 'About', end: false },
]

export default function Navbar() {
  const location = useLocation()
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const { clearActiveSoloSession } = useSessions()
  const soloRoom = useAppSelector((s) => s.hotspot.soloRoom)
  const multiplayerRoom = useAppSelector((s) => s.hotspot.multiplayerRoom)

  const inMultiplayerRoom = location.pathname.startsWith('/game/')
  const inSoloGame = location.pathname === '/solo'
  const activeRoom = inSoloGame ? soloRoom : inMultiplayerRoom ? multiplayerRoom : null

  if ((inSoloGame || inMultiplayerRoom) && activeRoom && activeRoom.phase !== 'waiting') {
    return null
  }

  const handlePrimaryAction = () => {
    if (inMultiplayerRoom) {
      realtimeClient.leaveRoom()
      navigate('/lobby')
      return
    }
    if (inSoloGame) {
      navigate('/lobby')
      return
    }
    clearActiveSoloSession()
    dispatch(createSoloGame({ squadSize: 2, startImmediately: false }))
    navigate('/solo')
  }

  return (
    <header className="sticky top-0 z-40 h-16 border-b border-[#2A323D] bg-[#161B22]/96 backdrop-blur-md">
      <div className="mx-auto flex h-full max-w-[1440px] items-center justify-between gap-8 px-4 sm:px-6">
        <NavLink
          to="/"
          aria-label="Flash Point: Fire Rescue — Home"
          className="group shrink-0 rounded focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F59E0B]"
        >
          <BrandWordmark />
        </NavLink>

        <nav aria-label="Primary navigation" className="hidden items-center gap-7 sm:flex">
          {NAV_ITEMS.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={({ isActive }) =>
                `border-b-2 py-1 text-sm font-medium whitespace-nowrap shrink-0 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F59E0B] ${
                  isActive
                    ? 'border-[#F59E0B] text-slate-50'
                    : 'border-transparent text-slate-400 hover:text-slate-100'
                }`
              }
            >
              {item.label}
            </NavLink>
          ))}
        </nav>

        <button
          type="button"
          onClick={handlePrimaryAction}
          className="rounded-md bg-[#F59E0B] px-4 py-2 font-display text-sm font-bold uppercase tracking-wider text-slate-950 transition-colors hover:bg-amber-400 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F59E0B] whitespace-nowrap shrink-0"
        >
          {inMultiplayerRoom ? 'Leave Room' : inSoloGame ? 'Lobby' : 'Play Solo'}
        </button>
      </div>
    </header>
  )
}
