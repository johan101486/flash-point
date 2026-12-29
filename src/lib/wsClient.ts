import type { ClientMessage, Difficulty, GameAction, MapId, Ruleset, ScenarioId, ServerMessage } from '@/shared/types'
import { store } from '@/store'
import {
  appendMultiplayerChat,
  joinedRoom,
  leaveMultiplayerRoom,
  pushToast,
  setConnectionState,
  setLobbyRooms,
  syncMultiplayerRoom,
} from '@/store/gameSlice'

type JoinIntent = {
  roomId: string
  playerId?: string
  seatToken?: string
  playerName: string
  avatar: string
}

const SEAT_STORAGE_PREFIX = 'hotspot.seat.v1.'
const MAX_PENDING_MESSAGES = 8

function readStoredSeat(roomId: string): { playerId: string; seatToken: string } | null {
  try {
    const raw = window.sessionStorage.getItem(`${SEAT_STORAGE_PREFIX}${roomId}`)
    if (!raw) return null
    const parsed = JSON.parse(raw) as { playerId?: unknown; seatToken?: unknown }
    if (typeof parsed.playerId === 'string' && typeof parsed.seatToken === 'string') {
      return { playerId: parsed.playerId, seatToken: parsed.seatToken }
    }
    return null
  } catch {
    return null
  }
}

function writeStoredSeat(roomId: string, playerId: string, seatToken: string): void {
  try {
    window.sessionStorage.setItem(`${SEAT_STORAGE_PREFIX}${roomId}`, JSON.stringify({ playerId, seatToken }))
  } catch {
    // Ignore sessionStorage restrictions
  }
}

class RealtimeClient {
  private socket: WebSocket | null = null
  private reconnectTimer: number | null = null
  private pingTimer: number | null = null
  private reconnectAttempt = 0
  private pending: ClientMessage[] = []
  private subscribedLobby = false
  private activeJoin: JoinIntent | null = null
  private manualClose = false

  private getWsUrl(): string {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    return `${protocol}//${window.location.host}/ws`
  }

  public connect(): void {
    if (this.socket && (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)) {
      return
    }
    this.manualClose = false
    store.dispatch(setConnectionState(this.reconnectAttempt > 0 ? 'reconnecting' : 'connecting'))

    const socket = new WebSocket(this.getWsUrl())
    this.socket = socket

    socket.addEventListener('open', () => {
      this.reconnectAttempt = 0
      store.dispatch(setConnectionState('connected'))
      this.startPing()

      if (this.subscribedLobby) {
        this.sendRaw({ type: 'lobby:subscribe' })
      }
      if (this.activeJoin) {
        this.sendRaw({ type: 'room:join', ...this.activeJoin })
      }

      const queued = this.pending.splice(0)
      for (const msg of queued) {
        this.sendRaw(msg)
      }
    })

    socket.addEventListener('message', (event) => {
      if (typeof event.data !== 'string') return
      let msg: ServerMessage
      try {
        msg = JSON.parse(event.data) as ServerMessage
      } catch {
        return
      }
      this.handleMessage(msg)
    })

    socket.addEventListener('close', () => {
      this.stopPing()
      this.socket = null
      if (this.manualClose) {
        store.dispatch(setConnectionState('idle'))
        return
      }
      store.dispatch(setConnectionState('reconnecting'))
      this.scheduleReconnect()
    })

    socket.addEventListener('error', () => {
      // Close event handles reconnect cleanly
    })
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer !== null) return
    const delay = Math.min(8000, 700 * Math.pow(1.6, this.reconnectAttempt))
    this.reconnectAttempt += 1
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null
      this.connect()
    }, delay)
  }

  private startPing(): void {
    this.stopPing()
    this.pingTimer = window.setInterval(() => {
      if (this.socket && this.socket.readyState === WebSocket.OPEN) {
        this.sendRaw({ type: 'ping' })
      }
    }, 25000)
  }

  private stopPing(): void {
    if (this.pingTimer !== null) {
      window.clearInterval(this.pingTimer)
      this.pingTimer = null
    }
  }

  private handleMessage(msg: ServerMessage): void {
    switch (msg.type) {
      case 'pong':
        return
      case 'lobby:update':
        store.dispatch(setLobbyRooms(msg.rooms))
        return
      case 'room:joined':
        if (this.activeJoin && this.activeJoin.roomId === msg.roomId) {
          this.activeJoin.playerId = msg.playerId
          if (msg.seatToken) {
            this.activeJoin.seatToken = msg.seatToken
            writeStoredSeat(msg.roomId, msg.playerId, msg.seatToken)
          }
        }
        store.dispatch(joinedRoom({ playerId: msg.playerId, room: msg.state }))
        return
      case 'room:state':
        store.dispatch(
          syncMultiplayerRoom({
            room: msg.state,
            soundCue: msg.soundCue,
            resolutionSteps: msg.resolutionSteps ?? null,
          }),
        )
        return
      case 'chat:message':
        store.dispatch(appendMultiplayerChat({ roomId: msg.roomId, message: msg.message }))
        return
      case 'room:error':
        store.dispatch(pushToast({ text: msg.message, tone: 'error' }))
        return
    }
  }

  private sendRaw(msg: ClientMessage): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.socket.send(JSON.stringify(msg))
    }
  }

  private send(msg: ClientMessage): void {
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.sendRaw(msg)
    } else {
      if (this.pending.length >= MAX_PENDING_MESSAGES) {
        this.pending.shift()
      }
      this.pending.push(msg)
      this.connect()
    }
  }

  public subscribeLobby(): void {
    this.subscribedLobby = true
    this.send({ type: 'lobby:subscribe' })
  }

  public createRoom(
    name: string,
    playerName: string,
    avatar: string,
    mapId: MapId,
    ruleset?: Ruleset,
    difficulty?: Difficulty,
    scenarios?: ScenarioId[],
  ): void {
    this.send({ type: 'lobby:create', name, playerName, avatar, mapId, ruleset, difficulty, scenarios })
  }

  public joinRoom(roomId: string, playerName: string, avatar: string): void {
    const stored = readStoredSeat(roomId)
    const existing = stored?.playerId ?? (
      store.getState().hotspot.multiplayerRoom?.id === roomId
        ? store.getState().hotspot.myPlayerId ?? undefined
        : undefined
    )
    const seatToken = stored?.seatToken
    this.activeJoin = { roomId, playerId: existing, seatToken, playerName, avatar }
    this.send({ type: 'room:join', roomId, playerId: existing, ...(seatToken ? { seatToken } : {}), playerName, avatar })
  }

  public leaveRoom(): void {
    this.activeJoin = null
    if (this.socket && this.socket.readyState === WebSocket.OPEN) {
      this.sendRaw({ type: 'room:leave' })
    }
    store.dispatch(leaveMultiplayerRoom())
  }

  public updateProfile(playerName: string, avatar: string): void {
    if (this.activeJoin) {
      this.activeJoin.playerName = playerName
      this.activeJoin.avatar = avatar
    }
    this.send({ type: 'room:updateProfile', playerName, avatar })
  }

  public setRoomMap(mapId: MapId): void {
    this.send({ type: 'room:setMap', mapId })
  }

  public setRoomRuleset(ruleset: Ruleset, difficulty: Difficulty): void {
    this.send({ type: 'room:setRuleset', ruleset, difficulty })
  }

  public setRoomScenarios(scenarios: ScenarioId[]): void {
    this.send({ type: 'room:setScenarios', scenarios })
  }

  public startGame(): void {
    this.send({ type: 'room:start' })
  }

  public resetGame(): void {
    this.send({ type: 'room:reset' })
  }

  public sendGameAction(action: GameAction): void {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      store.dispatch(pushToast({ text: 'Reconnecting — action not sent.', tone: 'error' }))
      this.connect()
      return
    }
    this.sendRaw({ type: 'game:action', action })
  }

  public sendChat(text: string): void {
    this.send({ type: 'chat:send', text })
  }
}

export const realtimeClient = new RealtimeClient()
