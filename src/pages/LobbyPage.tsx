import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Plus, RefreshCw, Users } from 'lucide-react'
import AvatarPicker from '@/components/AvatarPicker'
import MapPicker from '@/components/MapPicker'
import RulesetPicker from '@/components/RulesetPicker'
import { realtimeClient } from '@/lib/wsClient'
import { getMapLabel } from '@/shared/constants'
import type { Difficulty, MapId, Ruleset } from '@/shared/types'
import { useAppDispatch, useAppSelector } from '@/store'
import { pushToast, updateProfile } from '@/store/gameSlice'

export default function LobbyPage() {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const profile = useAppSelector((s) => s.hotspot.profile)
  const roomList = useAppSelector((s) => s.hotspot.roomList)

  const [roomName, setRoomName] = useState('')
  const [mapId, setMapId] = useState<MapId>('classic')
  const [ruleset, setRuleset] = useState<Ruleset>('experienced')
  const [difficulty, setDifficulty] = useState<Difficulty>('recruit')
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    realtimeClient.requestRoomList()
  }, [])

  const handleCreate = async () => {
    if (creating) return
    setCreating(true)
    try {
      const res = await fetch('/api/rooms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: roomName.trim() || `${profile.displayName}'s Squad`,
          mapId,
          ruleset,
          difficulty,
        }),
      })
      const json = (await res.json()) as { ok?: boolean; roomId?: string; error?: string }
      if (!res.ok || !json.ok || !json.roomId) {
        dispatch(pushToast({ text: json.error || 'Could not create room.', tone: 'error' }))
        return
      }
      navigate(`/game/${encodeURIComponent(json.roomId)}`)
    } catch {
      dispatch(pushToast({ text: 'Network error while creating room.', tone: 'error' }))
    } finally {
      setCreating(false)
    }
  }

  return (
    <div className="mx-auto max-w-6xl px-4 py-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-3xl font-bold uppercase tracking-wide text-slate-50">
            Multiplayer Lobby
          </h1>
          <p className="mt-1 text-xs text-slate-400">
            Host or join a live co-op rescue room with up to 6 firefighters.
          </p>
        </div>
        <button
          type="button"
          onClick={() => realtimeClient.requestRoomList()}
          className="inline-flex items-center gap-1.5 rounded-md border border-[#2A323D] bg-[#161B22] px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          Refresh Rooms
        </button>
      </div>

      <div className="grid gap-6 lg:grid-cols-[0.95fr_1.05fr]">
        {/* Left: Profile & Create Room */}
        <section className="flex flex-col gap-5 rounded-xl border border-[#2A323D] bg-[#161B22] p-5">
          <div className="flex flex-col gap-2">
            <label htmlFor="display-name" className="text-xs font-medium text-slate-300">
              Your Firefighter Callsign
            </label>
            <input
              id="display-name"
              type="text"
              value={profile.displayName}
              onChange={(e) => dispatch(updateProfile({ displayName: e.target.value }))}
              maxLength={28}
              className="rounded-md border border-[#2A323D] bg-[#0F1319] px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
            />
          </div>

          <div className="flex flex-col gap-2">
            <span className="text-xs font-medium text-slate-300">Default Specialist Avatar</span>
            <AvatarPicker
              value={profile.avatar}
              onChange={(src) => dispatch(updateProfile({ avatar: src }))}
            />
          </div>

          <div className="border-t border-[#2A323D] pt-4">
            <h2 className="mb-3 font-display text-lg font-bold uppercase tracking-wide text-slate-100">
              Create New Room
            </h2>
            <div className="flex flex-col gap-4">
              <input
                type="text"
                placeholder="Room name (optional)"
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                maxLength={48}
                className="rounded-md border border-[#2A323D] bg-[#0F1319] px-3 py-2 text-sm text-slate-100 focus:border-amber-400 focus:outline-none"
              />
              <MapPicker value={mapId} onChange={setMapId} compact />
              <RulesetPicker
                ruleset={ruleset}
                difficulty={difficulty}
                onChange={(r, d) => {
                  setRuleset(r)
                  setDifficulty(d)
                }}
                compact
              />
              <button
                type="button"
                disabled={creating}
                onClick={() => void handleCreate()}
                className="inline-flex items-center justify-center gap-2 rounded-md bg-[#F59E0B] px-4 py-2.5 font-display text-sm font-bold uppercase tracking-wider text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-50"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                {creating ? 'Creating…' : 'Create & Enter Room'}
              </button>
            </div>
          </div>
        </section>

        {/* Right: Active rooms */}
        <section className="flex flex-col gap-3 rounded-xl border border-[#2A323D] bg-[#161B22] p-5">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold uppercase tracking-wide text-slate-100">
              Active Rooms
            </h2>
            <span className="font-mono text-xs text-slate-400 tabular-nums">
              {roomList.length} open
            </span>
          </div>
          {roomList.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center rounded-lg border border-dashed border-[#2A323D] bg-[#0F1319] px-6 py-12 text-center">
              <Users className="h-8 w-8 text-slate-600" aria-hidden="true" />
              <p className="mt-2 text-sm font-medium text-slate-300">No active rooms yet</p>
              <p className="mt-1 text-xs text-slate-500">Create a room on the left to start a co-op game.</p>
            </div>
          ) : (
            <ul className="divide-y divide-[#2A323D] overflow-hidden rounded-lg border border-[#2A323D] bg-[#0F1319]">
              {roomList.map((room) => (
                <li
                  key={room.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-100">{room.name}</div>
                    <div className="mt-0.5 font-mono text-[11px] text-slate-400">
                      {getMapLabel(room.mapId)} · {room.ruleset} · {room.playerCount}/{room.maxPlayers}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate(`/game/${encodeURIComponent(room.id)}`)}
                    className="inline-flex items-center gap-1 rounded-md border border-amber-400/70 bg-amber-500/15 px-3 py-1.5 text-xs font-semibold text-amber-100 hover:bg-amber-500/25"
                  >
                    Join
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
