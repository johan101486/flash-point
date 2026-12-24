import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import {
  AVATAR_OPTIONS,
  DEFAULT_DIFFICULTY,
  DEFAULT_MAP_ID,
  DEFAULT_RULESET,
  getRoleFromAvatar,
  MAX_CHAT_MESSAGES,
} from '@/shared/constants'
import {
  applyGameAction,
  createInitialRoomState,
  rebuildBoardForSettings,
  resetRoomState,
} from '@/shared/engine'
import {
  buildSoloPlayers,
  clampSoloSquadSize,
  deduplicatePlayersForExperienced,
  updateSoloPlayerSeat,
} from '@/shared/solo'
import type { ChatMessage, Difficulty, GameAction, MapId, ResolutionSequence, RoomState, RoomSummary, Ruleset, ScenarioId } from '@/shared/types'
import {
  loadMuted,
  loadProfile,
  loadSoloRoom,
  loadStepPlaybackPrefs,
  saveMuted,
  saveProfile,
  saveSoloRoom,
  saveStepPlaybackPrefs,
  type StepPlaybackPrefs,
} from '@/lib/storage'

export type ConnectionState = 'idle' | 'connecting' | 'connected' | 'reconnecting'

export interface ToastItem {
  id: string
  text: string
  tone: 'info' | 'success' | 'error'
}

export interface AppState {
  profile: {
    displayName: string
    avatar: string
  }
  muted: boolean
  connectionState: ConnectionState
  lobbyRooms: RoomSummary[]
  multiplayerRoom: RoomState | null
  myPlayerId: string | null
  soloRoom: RoomState | null
  toasts: ToastItem[]
  lastSoundCue: { id: number; cue: string | null }
  pendingResolution: ResolutionSequence | null
  stepPlaybackPrefs: StepPlaybackPrefs
}

const initialProfile = typeof window !== 'undefined'
  ? loadProfile()
  : { displayName: 'Firefighter', avatar: AVATAR_OPTIONS[0].src }

const initialState: AppState = {
  profile: initialProfile,
  muted: typeof window !== 'undefined' ? loadMuted() : false,
  connectionState: 'idle',
  lobbyRooms: [],
  multiplayerRoom: null,
  myPlayerId: null,
  soloRoom: typeof window !== 'undefined' ? loadSoloRoom() : null,
  toasts: [],
  lastSoundCue: { id: 0, cue: null },
  pendingResolution: null,
  stepPlaybackPrefs:
    typeof window !== 'undefined'
      ? loadStepPlaybackPrefs()
      : { autoPlay: false, speed: 1, diceAutoDismiss: false },
}

let toastSeq = 0
let soundSeq = 0

function makeToast(text: string, tone: ToastItem['tone']): ToastItem {
  return { id: `toast-${++toastSeq}`, text, tone }
}

export const gameSlice = createSlice({
  name: 'hotspot',
  initialState,
  reducers: {
    setProfile(state, action: PayloadAction<{ displayName: string; avatar: string }>) {
      state.profile = action.payload
      saveProfile(action.payload)
    },
    toggleMuted(state) {
      state.muted = !state.muted
      saveMuted(state.muted)
    },
    setConnectionState(state, action: PayloadAction<ConnectionState>) {
      state.connectionState = action.payload
    },
    setLobbyRooms(state, action: PayloadAction<RoomSummary[]>) {
      state.lobbyRooms = action.payload
    },
    joinedRoom(state, action: PayloadAction<{ playerId: string; room: RoomState }>) {
      state.myPlayerId = action.payload.playerId
      state.multiplayerRoom = action.payload.room
    },
    syncMultiplayerRoom(
      state,
      action: PayloadAction<{
        room: RoomState
        soundCue?: string | null
        resolutionSteps?: ResolutionSequence | null
      }>,
    ) {
      const incoming = action.payload.room
      if (
        state.multiplayerRoom &&
        state.multiplayerRoom.id === incoming.id &&
        incoming.revision < state.multiplayerRoom.revision
      ) {
        return
      }
      state.multiplayerRoom = incoming
      const steps = action.payload.resolutionSteps ?? null
      const willStepPlay = Boolean(steps && steps.steps.length > 0)
      if (steps && steps.steps.length > 0) {
        state.pendingResolution = steps
      }
      if (action.payload.soundCue && !(willStepPlay && action.payload.soundCue !== 'win' && action.payload.soundCue !== 'lose')) {
        state.lastSoundCue = { id: ++soundSeq, cue: action.payload.soundCue }
      }
    },
    appendMultiplayerChat(state, action: PayloadAction<{ roomId: string; message: ChatMessage }>) {
      if (!state.multiplayerRoom || state.multiplayerRoom.id !== action.payload.roomId) return
      const exists = state.multiplayerRoom.chatMessages.some((m) => m.id === action.payload.message.id)
      if (exists) return
      state.multiplayerRoom.chatMessages.push(action.payload.message)
      if (state.multiplayerRoom.chatMessages.length > MAX_CHAT_MESSAGES) {
        state.multiplayerRoom.chatMessages.splice(
          0,
          state.multiplayerRoom.chatMessages.length - MAX_CHAT_MESSAGES,
        )
      }
    },
    leaveMultiplayerRoom(state) {
      state.multiplayerRoom = null
      state.myPlayerId = null
      state.pendingResolution = null
    },
    createSoloGame(
      state,
      action: PayloadAction<{
        squadSize: number
        startImmediately?: boolean
        mapId?: MapId
        ruleset?: Ruleset
        difficulty?: Difficulty
        scenarios?: ScenarioId[]
      }>,
    ) {
      const ruleset = action.payload.ruleset ?? DEFAULT_RULESET
      const difficulty = action.payload.difficulty ?? DEFAULT_DIFFICULTY
      const players = buildSoloPlayers(
        [],
        clampSoloSquadSize(action.payload.squadSize),
        ruleset,
        state.profile,
      )
      const room = createInitialRoomState(
        'solo',
        'Solo Mission',
        'solo',
        players,
        Math.random,
        action.payload.mapId ?? DEFAULT_MAP_ID,
        ruleset,
        difficulty,
        undefined,
        action.payload.scenarios ?? [],
      )
      if (action.payload.startImmediately) {
        room.phase = 'playing'
      }
      state.soloRoom = room
      state.pendingResolution = null
      saveSoloRoom(room)
      state.lastSoundCue = { id: ++soundSeq, cue: 'turn' }
    },
    loadSoloRoomState(state, action: PayloadAction<RoomState>) {
      state.soloRoom = action.payload
      state.pendingResolution = null
      saveSoloRoom(action.payload)
    },
    setSoloMap(state, action: PayloadAction<MapId>) {
      if (!state.soloRoom || state.soloRoom.phase !== 'waiting') return
      state.soloRoom.mapId = action.payload
      rebuildBoardForSettings(state.soloRoom)
      saveSoloRoom(state.soloRoom)
    },
    setSoloRuleset(state, action: PayloadAction<{ ruleset: Ruleset; difficulty: Difficulty }>) {
      if (!state.soloRoom || state.soloRoom.phase !== 'waiting') return
      if (state.soloRoom.ruleset === action.payload.ruleset && state.soloRoom.difficulty === action.payload.difficulty) {
        return
      }
      state.soloRoom.ruleset = action.payload.ruleset
      state.soloRoom.difficulty = action.payload.difficulty
      if (action.payload.ruleset === 'experienced') {
        state.soloRoom.players = deduplicatePlayersForExperienced(state.soloRoom.players)
      }
      rebuildBoardForSettings(state.soloRoom)
      saveSoloRoom(state.soloRoom)
    },
    setSoloScenarios(state, action: PayloadAction<ScenarioId[]>) {
      if (!state.soloRoom || state.soloRoom.phase !== 'waiting') return
      state.soloRoom.scenarios = action.payload
      rebuildBoardForSettings(state.soloRoom)
      saveSoloRoom(state.soloRoom)
    },
    setSoloSquadSize(state, action: PayloadAction<number>) {
      if (!state.soloRoom || state.soloRoom.phase !== 'waiting') return
      const targetSize = clampSoloSquadSize(action.payload)
      if (state.soloRoom.players.length === targetSize) return
      const prevCount = state.soloRoom.players.length
      state.soloRoom.players = buildSoloPlayers(
        state.soloRoom.players,
        targetSize,
        state.soloRoom.ruleset,
        state.profile,
      )
      if (state.soloRoom.currentPlayerIndex >= targetSize) {
        state.soloRoom.currentPlayerIndex = 0
      }
      // Recalculate Experienced Hot Spots when crossing the 2->3 or 3->4+ thresholds
      const prevTier = prevCount >= 4 ? 2 : prevCount === 3 ? 1 : 0
      const nextTier = targetSize >= 4 ? 2 : targetSize === 3 ? 1 : 0
      if (state.soloRoom.ruleset === 'experienced' && prevTier !== nextTier) {
        rebuildBoardForSettings(state.soloRoom)
      } else {
        state.soloRoom.revision += 1
        state.soloRoom.updatedAt = Date.now()
      }
      saveSoloRoom(state.soloRoom)
    },
    updateSoloSeat(
      state,
      action: PayloadAction<{ playerId: string; name?: string; avatar?: string }>,
    ) {
      if (!state.soloRoom || state.soloRoom.phase !== 'waiting') return
      const { players, rejectedDuplicate } = updateSoloPlayerSeat(
        state.soloRoom.players,
        action.payload.playerId,
        { name: action.payload.name, avatar: action.payload.avatar },
        state.soloRoom.ruleset,
      )
      if (rejectedDuplicate) {
        state.toasts = [
          ...state.toasts.slice(-2),
          makeToast('That specialist role is already assigned to another firefighter.', 'error'),
        ]
        state.lastSoundCue = { id: ++soundSeq, cue: 'error' }
        return
      }
      state.soloRoom.players = players
      // Keep Seat 1 synced with the player's default profile
      if (players[0] && players[0].id === action.payload.playerId) {
        const nextProfile = {
          displayName: players[0].name.trim() || state.profile.displayName,
          avatar: players[0].avatar,
        }
        state.profile = nextProfile
        saveProfile(nextProfile)
      }
      state.soloRoom.revision += 1
      state.soloRoom.updatedAt = Date.now()
      saveSoloRoom(state.soloRoom)
    },
    updateSoloSquad(state, action: PayloadAction<{ squadSize: number; avatar: string; displayName: string }>) {
      state.profile = { displayName: action.payload.displayName, avatar: action.payload.avatar }
      saveProfile(state.profile)
      if (!state.soloRoom) return
      const existing = state.soloRoom.players.slice()
      if (existing[0]) {
        existing[0] = { ...existing[0], name: action.payload.displayName || 'Firefighter', avatar: action.payload.avatar, role: getRoleFromAvatar(action.payload.avatar) }
      }
      state.soloRoom.players = buildSoloPlayers(
        existing,
        clampSoloSquadSize(action.payload.squadSize),
        state.soloRoom.ruleset,
        state.profile,
      )
      state.soloRoom.revision += 1
      saveSoloRoom(state.soloRoom)
    },
    startSoloGame(state) {
      if (!state.soloRoom) return
      state.soloRoom.phase = 'playing'
      state.soloRoom.revision += 1
      saveSoloRoom(state.soloRoom)
      state.lastSoundCue = { id: ++soundSeq, cue: 'turn' }
    },
    dispatchSoloAction(state, action: PayloadAction<GameAction>) {
      if (!state.soloRoom) return
      const active = state.soloRoom.players[state.soloRoom.currentPlayerIndex]
      const result = applyGameAction(state.soloRoom, action.payload, active?.id ?? null)
      if (result.error) {
        state.toasts = [...state.toasts.slice(-2), makeToast(result.error, 'error')]
        state.lastSoundCue = { id: ++soundSeq, cue: 'error' }
        return
      }
      state.soloRoom = result.state
      saveSoloRoom(result.state)
      const steps = result.resolutionSteps ?? null
      const willStepPlay = Boolean(steps && steps.steps.length > 0)
      if (steps && steps.steps.length > 0) {
        state.pendingResolution = steps
      }
      if (result.soundCue && !(willStepPlay && result.soundCue !== 'win' && result.soundCue !== 'lose')) {
        state.lastSoundCue = { id: ++soundSeq, cue: result.soundCue }
      }
    },
    resetSoloGame(state) {
      if (!state.soloRoom) return
      const reset = resetRoomState(state.soloRoom)
      reset.phase = 'playing'
      state.soloRoom = reset
      state.pendingResolution = null
      saveSoloRoom(reset)
      state.lastSoundCue = { id: ++soundSeq, cue: 'turn' }
    },
    clearPendingResolution(state) {
      state.pendingResolution = null
    },
    setStepPlaybackPrefs(state, action: PayloadAction<StepPlaybackPrefs>) {
      state.stepPlaybackPrefs = action.payload
      saveStepPlaybackPrefs(action.payload)
    },
    pushToast(state, action: PayloadAction<{ text: string; tone: ToastItem['tone'] }>) {
      state.toasts = [...state.toasts.slice(-2), makeToast(action.payload.text, action.payload.tone)]
    },
    dismissToast(state, action: PayloadAction<string>) {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload)
    },
  },
})

export const {
  setProfile,
  toggleMuted,
  setConnectionState,
  setLobbyRooms,
  joinedRoom,
  syncMultiplayerRoom,
  appendMultiplayerChat,
  leaveMultiplayerRoom,
  createSoloGame,
  loadSoloRoomState,
  setSoloMap,
  setSoloRuleset,
  setSoloScenarios,
  setSoloSquadSize,
  updateSoloSeat,
  updateSoloSquad,
  startSoloGame,
  dispatchSoloAction,
  resetSoloGame,
  clearPendingResolution,
  setStepPlaybackPrefs,
  pushToast,
  dismissToast,
} = gameSlice.actions

export default gameSlice.reducer
