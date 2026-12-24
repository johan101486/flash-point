import { useEffect } from 'react'
import { Route, Routes } from 'react-router-dom'
import Navbar from '@/components/Navbar'
import ToastHost from '@/components/ToastHost'
import { realtimeClient } from '@/lib/wsClient'
import { playSoundCue } from '@/lib/audio'
import AboutPage from '@/pages/AboutPage'
import GamePage from '@/pages/GamePage'
import HomePage from '@/pages/HomePage'
import LobbyPage from '@/pages/LobbyPage'
import RulesPage from '@/pages/RulesPage'
import { useAppDispatch, useAppSelector } from '@/store'
import { pushToast, setMultiplayerRoom, setRoomList } from '@/store/gameSlice'

export default function App() {
  const dispatch = useAppDispatch()
  const soundEnabled = useAppSelector((s) => s.hotspot.soundEnabled)

  useEffect(() => {
    return realtimeClient.subscribe((msg) => {
      if (msg.type === 'ROOM_LIST') {
        dispatch(setRoomList(msg.rooms))
      } else if (msg.type === 'ROOM_STATE') {
        dispatch(setMultiplayerRoom({ room: msg.room, playerId: msg.playerId }))
        if (msg.soundCue) playSoundCue(msg.soundCue, soundEnabled)
      } else if (msg.type === 'ERROR') {
        dispatch(pushToast({ text: msg.message, tone: 'warning' }))
      }
    })
  }, [dispatch, soundEnabled])

  return (
    <div className="flex min-h-screen flex-col bg-[#0E1116] text-slate-100">
      <Routes>
        <Route
          path="/solo"
          element={<GamePage mode="solo" />}
        />
        <Route
          path="/game/:roomId"
          element={<GamePage mode="multiplayer" />}
        />
        <Route
          path="*"
          element={
            <>
              <Navbar />
              <main className="flex-1">
                <Routes>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/lobby" element={<LobbyPage />} />
                  <Route path="/rules" element={<RulesPage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="*" element={<HomePage />} />
                </Routes>
              </main>
            </>
          }
        />
      </Routes>
      <ToastHost />
    </div>
  )
}
