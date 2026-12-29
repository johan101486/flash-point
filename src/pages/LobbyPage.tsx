import { FormEvent, useEffect, useRef, useState } from 'react'
import { ArrowRight, Plus, Users, Wifi, WifiOff } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import AvatarPicker, { AvatarImg } from '@/components/AvatarPicker'
import MapPicker from '@/components/MapPicker'
import RulesetPicker from '@/components/RulesetPicker'
import ScenarioPicker from '@/components/ScenarioPicker'
import { realtimeClient } from '@/lib/wsClient'
import {
  DEFAULT_DIFFICULTY,
  DEFAULT_MAP_ID,
  DEFAULT_RULESET,
  getDifficultyConfig,
  getMapLabel,
} from '@/shared/constants'
import type { Difficulty, MapId, Ruleset, ScenarioId } from '@/shared/types'
import { MAX_NAME_LENGTH, MAX_ROOM_NAME_LENGTH, sanitizeText } from '@/shared/validation'
import { useAppDispatch, useAppSelector } from '@/store'
import { createSoloGame, setProfile } from '@/store/gameSlice'

export default function LobbyPage() {
  const dispatch = useAppDispatch()
  const navigate = useNavigate()
  const profile = useAppSelector((s) => s.hotspot.profile)
  const rooms = useAppSelector((s) => s.hotspot.lobbyRooms)
  const connectionState = useAppSelector((s) => s.hotspot.connectionState)
  const multiplayerRoom = useAppSelector((s) => s.hotspot.multiplayerRoom)

  const [roomName, setRoomName] = useState('')
  const [nameInput, setNameInput] = useState(profile.displayName)
  const [avatarInput, setAvatarInput] = useState(profile.avatar)
  const [selectedMap, setSelectedMap] = useState<MapId>(DEFAULT_MAP_ID)
  const [selectedRuleset, setSelectedRuleset] = useState<Ruleset>(DEFAULT_RULESET)
  const [selectedDifficulty, setSelectedDifficulty] = useState<Difficulty>(DEFAULT_DIFFICULTY)
  const [selectedScenarios, setSelectedScenarios] = useState<ScenarioId[]>([])
  const pendingCreateRef = useRef(false)

  useEffect(() => {
    realtimeClient.subscribeLobby()
  }, [])

  useEffect(() => {
    if (pendingCreateRef.current && multiplayerRoom) {
      pendingCreateRef.current = false
      navigate(`/game/${multiplayerRoom.id}`)
    }
  }, [multiplayerRoom, navigate])

  const commitProfile = () => {
    const cleanName = sanitizeText(nameInput, MAX_NAME_LENGTH) || 'Firefighter'
    setNameInput(cleanName)
    dispatch(setProfile({ displayName: cleanName, avatar: avatarInput }))
    return { displayName: cleanName, avatar: avatarInput }
  }

  const handleCreateRoom = (e: FormEvent) => {
    e.preventDefault()
    const cleanProfile = commitProfile()
    const cleanRoom = sanitizeText(roomName, MAX_ROOM_NAME_LENGTH) || `${cleanProfile.displayName}'s Squad`
    pendingCreateRef.current = true
    realtimeClient.createRoom(
      cleanRoom,
      cleanProfile.displayName,
      cleanProfile.avatar,
      selectedMap,
      selectedRuleset,
      selectedDifficulty,
      selectedRuleset === 'experienced' ? selectedScenarios : [],
    )
    setRoomName('')
  }

  const handleStartSolo = (squadSize: 1 | 2) => {
    commitProfile()
    dispatch(
      createSoloGame({
        squadSize,
        startImmediately: false,
        mapId: selectedMap,
        ruleset: selectedRuleset,
        difficulty: selectedDifficulty,
        scenarios: selectedRuleset === 'experienced' ? selectedScenarios : [],
      }),
    )
    navigate('/solo')
  }

  const isConnected = connectionState === 'connected'

  return (
    <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 sm:px-6 lg:py-10">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-slate-800 pb-6">
        <div>
          <h1 className="font-display text-4xl font-bold tracking-tight text-slate-50 sm:text-5xl">
            Game Lobby
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Join an active multiplayer room or deploy immediately on a solo mission.
          </p>
        </div>

        <div className="inline-flex items-center gap-2 text-xs text-slate-400">
          {isConnected ? (
            <Wifi className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          ) : (
            <WifiOff className="h-4 w-4 text-amber-400" aria-hidden="true" />
          )}
          <span>
            {connectionState === 'connected'
              ? 'Live lobby connected'
              : connectionState === 'reconnecting'
                ? 'Reconnecting...'
                : 'Connecting to lobby...'}
          </span>
        </div>
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-12">
        {/* Left: Profile + Create / Solo controls */}
        <div className="flex flex-col gap-6 lg:col-span-5">
          <section className="rounded-xl border border-slate-800 bg-slate-900/75 p-5">
            <div className="flex items-center gap-3">
              <AvatarImg
                src={avatarInput}
                alt={nameInput || 'Firefighter'}
                className="h-12 w-12 shadow-md"
              />
              <div>
                <h2 className="text-base font-semibold text-slate-100">Your Firefighter</h2>
                <p className="text-xs text-slate-400">Used when joining rooms or starting solo play</p>
              </div>
            </div>

            <div className="mt-4">
              <label htmlFor="player-name" className="block text-xs font-medium text-slate-300">
                Display Name
              </label>
              <input
                id="player-name"
                type="text"
                maxLength={MAX_NAME_LENGTH}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                onBlur={commitProfile}
                placeholder="Firefighter"
                className="mt-1.5 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>

            <div className="mt-4">
              <p className="mb-2 text-xs font-medium text-slate-300">
                {selectedRuleset === 'experienced' ? 'Specialist Token' : 'Avatar'}
              </p>
              <AvatarPicker
                value={avatarInput}
                showRoleInfo={selectedRuleset === 'experienced'}
                onChange={(src) => {
                  setAvatarInput(src)
                  dispatch(setProfile({ displayName: sanitizeText(nameInput, MAX_NAME_LENGTH) || 'Firefighter', avatar: src }))
                }}
              />
            </div>
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900/75 p-5">
            <h2 className="text-base font-semibold text-slate-100">Ruleset</h2>
            <p className="mt-1 text-xs text-slate-400">
              Start with Family rules or toggle Experienced for specialists, hot spots, hazmat, and vehicles.
            </p>
            <div className="mt-3">
              <RulesetPicker
                ruleset={selectedRuleset}
                difficulty={selectedDifficulty}
                onChange={(nextRuleset, nextDifficulty) => {
                  setSelectedRuleset(nextRuleset)
                  setSelectedDifficulty(nextDifficulty)
                }}
              />
            </div>
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900/75 p-5">
            <h2 className="text-base font-semibold text-slate-100">Choose Map</h2>
            <p className="mt-1 text-xs text-slate-400">
              Applies to new solo missions and multiplayer rooms you create.
            </p>
            <div className="mt-3">
              <MapPicker value={selectedMap} onChange={setSelectedMap} compact />
            </div>
            {selectedRuleset === 'experienced' && (
              <div className="mt-4 border-t border-slate-800/80 pt-3.5">
                <ScenarioPicker
                  value={selectedScenarios}
                  onChange={setSelectedScenarios}
                  compact
                  collapsible
                />
              </div>
            )}
          </section>

          <section className="rounded-xl border border-slate-800 bg-slate-900/75 p-5">
            <h2 className="text-base font-semibold text-slate-100">Start a Solo Mission</h2>
            <p className="mt-1 text-xs text-slate-400">
              Plays locally in your browser with automatic progress saving.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => handleStartSolo(1)}
                className="flex-1 rounded-md border border-slate-700 px-4 py-2 text-sm font-medium text-slate-100 transition-colors hover:border-slate-500 hover:bg-slate-800 whitespace-nowrap"
              >
                1 Firefighter
              </button>
              <button
                type="button"
                onClick={() => handleStartSolo(2)}
                className="flex-1 rounded-md bg-amber-500 px-4 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
              >
                2 Firefighters
              </button>
            </div>
          </section>
        </div>

        {/* Right: Create room + Active room list */}
        <div className="flex flex-col gap-6 lg:col-span-7">
          <form
            onSubmit={handleCreateRoom}
            className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-slate-900/75 p-5 sm:flex-row sm:items-end"
          >
            <div className="flex-1">
              <label htmlFor="new-room-name" className="block text-xs font-medium text-slate-300">
                Create Multiplayer Room
              </label>
              <input
                id="new-room-name"
                type="text"
                maxLength={MAX_ROOM_NAME_LENGTH}
                value={roomName}
                onChange={(e) => setRoomName(e.target.value)}
                placeholder="e.g. Ladder Company 7"
                className="mt-1.5 w-full rounded-md border border-slate-700 bg-slate-950 px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:border-amber-400 focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-md bg-amber-500 px-5 py-2 text-sm font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              Create Room
            </button>
          </form>

          <section className="rounded-xl border border-slate-800 bg-slate-900/60">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 px-5 py-3.5">
              <div>
                <h2 className="text-sm font-semibold text-slate-100">Active Rooms</h2>
                <p className="mt-0.5 text-[11px] text-slate-400">
                  Live rooms reset on server restart unless saved to Cloud Sessions.
                </p>
              </div>
              <span className="font-mono text-xs text-slate-400 tabular-nums">
                {rooms.length} {rooms.length === 1 ? 'room' : 'rooms'}
              </span>
            </div>

            {rooms.length === 0 ? (
              <div className="px-5 py-12 text-center text-sm text-slate-400">
                No multiplayer rooms found yet. Create one above to invite your squad.
              </div>
            ) : (
              <ul className="divide-y divide-slate-800/80">
                {rooms.map((room) => {
                  const statusLabel =
                    room.phase === 'waiting'
                      ? 'Waiting for players'
                      : room.phase === 'playing'
                        ? `In progress · Turn ${room.turnNumber}`
                        : 'Finished'
                  const isFull = room.playerCount >= room.maxPlayers

                  return (
                    <li
                      key={room.id}
                      className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-slate-800/35"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-base font-semibold text-slate-100">{room.name}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                          <span className="inline-flex items-center gap-1 font-mono tabular-nums">
                            <Users className="h-3.5 w-3.5" aria-hidden="true" />
                            {room.playerCount}/{room.maxPlayers}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{getMapLabel(room.mapId)}</span>
                          {room.ruleset === 'experienced' && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-amber-300/90">
                                Experienced · {getDifficultyConfig(room.difficulty).label}
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{statusLabel}</span>
                        </div>
                      </div>

                      <Link
                        to={`/game/${room.id}`}
                        onClick={commitProfile}
                        className={`inline-flex items-center gap-1.5 rounded-md px-4 py-2 text-sm font-medium whitespace-nowrap shrink-0 transition-colors ${
                          isFull
                            ? 'pointer-events-none border border-slate-800 text-slate-500'
                            : 'border border-slate-700 text-slate-100 hover:border-amber-400 hover:text-amber-300'
                        }`}
                      >
                        {isFull ? 'Full' : 'Join Room'}
                        {!isFull && <ArrowRight className="h-4 w-4" aria-hidden="true" />}
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </main>
  )
}
