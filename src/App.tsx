import { useEffect } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import Navbar from '@/components/Navbar'
import ToastHost from '@/components/ToastHost'
import { SessionsProvider } from '@/contexts/SessionsContext'
import { playSound } from '@/lib/audio'
import AboutPage from '@/pages/AboutPage'
import GamePage from '@/pages/GamePage'
import HomePage from '@/pages/HomePage'
import LobbyPage from '@/pages/LobbyPage'
import RulesPage from '@/pages/RulesPage'
import type { SoundCue } from '@/shared/types'
import { useAppSelector } from '@/store'

export default function App() {
  const lastSoundCue = useAppSelector((s) => s.hotspot.lastSoundCue)
  const muted = useAppSelector((s) => s.hotspot.muted)

  useEffect(() => {
    if (lastSoundCue.id > 0 && lastSoundCue.cue) {
      playSound(lastSoundCue.cue as SoundCue, muted)
    }
  }, [lastSoundCue, muted])

  return (
    <SessionsProvider>
      <div className="flex min-h-screen flex-col bg-slate-950 text-slate-100">
        <Navbar />
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/home" element={<Navigate to="/" replace />} />
          <Route path="/lobby" element={<LobbyPage />} />
          <Route path="/solo" element={<GamePage mode="solo" />} />
          <Route path="/game/:roomId" element={<GamePage mode="multiplayer" />} />
          <Route path="/rules" element={<RulesPage />} />
          <Route path="/about" element={<AboutPage />} />
          <Route path="/aboutus" element={<Navigate to="/about" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        <ToastHost />
      </div>
    </SessionsProvider>
  )
}
