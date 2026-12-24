import { createSlice, type PayloadAction } from '@reduxjs/toolkit'
import { playSoundCue } from '@/lib/audio'
import {
  loadProfile,
  loadSoloRoom,
  loadSoundEnabled,
  saveProfile,
  saveSoloRoom,
  saveSoundEnabled,
  type PlayerProfile,
} from '@/lib/storage'
import type { RoomListItem } from '@/lib/wsClient'
import { applyGameAction, createRoomState } from '@/shared/engine'
import { buildSoloPlayers, updateSoloPlayerSeat } from '@/shared/solo'
import type { Difficulty, GameAction, MapId, RoomState, Ruleset, ScenarioId } from '@/shared/types'

export type ToastTone = 'info' | 'success' | 'warning' | 'error'

export interface ToastItem {
  id: string
  text: string
  tone: ToastTone
}

export interface HotspotState {
  profile: PlayerProfile
  soundEnabled: boolean
  soloRoom: RoomState | null
  multiplayerRoom: RoomState | null
  myPlayerId: string | null
  roomList: RoomListItem[]
  toasts: ToastItem[]
}

const initialState: HotspotState = {
  profile: loadProfile(),
  soundEnabled: loadSoundEnabled(),
  soloRoom: loadSoloRoom(),
  multiplayerRoom: null,
  myPlayerId: null,
  roomList: [],
  toasts: [],
}

let toastCounter = 0

const gameSlice = createSlice({
  name: 'hotspot',
  initialState,
  reducers: {
    updateProfile(state, action: PayloadAction<Partial<PlayerProfile>>) {
      state.profile = { ...state.profile, ...action.payload }
      saveProfile(state.profile)
    },
    setSoundEnabled(state, action: PayloadAction<boolean>) {
      state.soundEnabled = action.payload
      saveSoundEnabled(action.payload)
    },
    pushToast(state, action: PayloadAction<{ text: string; tone?: ToastTone }>) {
      state.toasts.push({
        id: `toast-${Date.now()}-${++toastCounter}`,
        text: action.payload.text,
        tone: action.payload.tone ?? 'info',
      })
      if (state.toasts.length > 5) {
        state.toasts.splice(0, state.toasts.length - 5)
      }
    },
    dismissToast(state, action: PayloadAction<string>) {
      state.toasts = state.toasts.filter((t) => t.id !== action.payload)
    },
    createSoloGame(
      state,
      action: PayloadAction<{
        squadSize?: number
        mapId?: MapId
        ruleset?: Ruleset
        difficulty?: Difficulty
        scenarios?: ScenarioId[]
        startImmediately?: boolean
      }>,
    ) {
      const ruleset = action.payload.ruleset ?? 'experienced'
      const players = buildSoloPlayers(
        [],
        action.payload.squadSize ?? 2,
        ruleset,
        state.profile,
      )
      const room = createRoomState({
        id: `solo-${Date.now()}`,
        name: 'Solo Mission',
        mode: 'solo',
        mapId: action.payload.mapId ?? 'classic',
        ruleset,
        difficulty: action.payload.difficulty ?? 'recruit',
        scenarios: action.payload.scenarios ?? [],
        players,
        startImmediately: action.payload.startImmediately ?? false,
      })
      state.soloRoom = room
      saveSoloRoom(room)
    },
    loadSoloRoomState(state, action: PayloadAction<RoomState>) {
      state.soloRoom = action.payload
      saveSoloRoom(action.payload)
    },
    setSoloSquadSize(state, action: PayloadAction<number>) {
      if (!state.soloRoom) return
      const nextPlayers = buildSoloPlayers(
        state.soloRoom.players,
        action.payload,
        state.soloRoom.ruleset,
        state.profile,
      )
      state.soloRoom = {
        ...state.soloRoom,
        players: nextPlayers,
        revision: state.soloRoom.revision + 1,
        updatedAt: Date.now(),
      }
      saveSoloRoom(state.soloRoom)
    },
    updateSoloSeat(
      state,
      action: PayloadAction<{ playerId: string; name?: string; avatar?: string }>,
    ) {
      if (!state.soloRoom) return
      const { players, rejectedDuplicate } = updateSoloPlayerSeat(
        state.soloRoom.players,
        action.payload.playerId,
        { name: action.payload.name, avatar: action.payload.avatar },
        state.soloRoom.ruleset,
      )
      if (rejectedDuplicate) {
        state.toasts.push({
          id: `toast-${Date.now()}-${++toastCounter}`,
          text: 'That specialist role is already assigned to another squad member.',
          tone: 'warning',
        })
        return
      }
      state.soloRoom = {
        ...state.soloRoom,
        players,
        revision: state.soloRoom.revision + 1,
        updatedAt: Date.now(),
      }
      saveSoloRoom(state.soloRoom)
    },
    applySoloAction(state, action: PayloadAction<GameAction>) {
      if (!state.soloRoom) return
      const active = state.soloRoom.players[state.soloRoom.currentPlayerIndex]
      const actorId = active?.id ?? 'solo-1'
      const result = applyGameAction(state.soloRoom, action.payload, actorId)
      if (result.error) {
        playSoundCue('error', state.soundEnabled)
        state.toasts.push({
          id: `toast-${Date.now()}-${++toastCounter}`,
          text: result.error,
          tone: 'warning',
        })
        return
      }
      state.soloRoom = result.state
      saveSoloRoom(result.state)
      playSoundCue(result.soundCue, state.soundEnabled)
    },
    setRoomList(state, action: PayloadAction<RoomListItem[]>) {
      state.roomList = action.payload
    },
    setMultiplayerRoom(
      state,
      action: PayloadAction<{ room: RoomState | null; playerId?: string | null }>,
    ) {
      state.multiplayerRoom = action.payload.room
      if (action.payload.playerId !== undefined) {
        state.myPlayerId = action.payload.playerId
      }
    },
  },
})

export const {
  updateProfile,
  setSoundEnabled,
  pushToast,
  dismissToast,
  createSoloGame,
  loadSoloRoomState,
  setSoloSquadSize,
  updateSoloSeat,
  applySoloAction,
  setRoomList,
  setMultiplayerRoom,
} = gameSlice.actions

export default gameSlice.reducer
