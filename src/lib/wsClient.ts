import type { GameAction, RoomState, SoundCue } from '@/shared/types'

export interface RoomListItem {
  id: string
  name: string
  mapId: RoomState['mapId']
  ruleset: RoomState['ruleset']
  difficulty: RoomState['difficulty']
  phase: RoomState['phase']
  playerCount: number
  maxPlayers: number
}

type ServerMessage =
  | { type: 'ROOM_LIST'; rooms: RoomListItem[] }
  | { type: 'ROOM_STATE'; room: RoomState; playerId?: string; soundCue?: SoundCue | null }
  | { type: 'ERROR'; message: string }

type Listener = (msg: ServerMessage) => void

class RealtimeClient {
  private ws: WebSocket | null = null
  private listeners = new Set<Listener>()
  private pending: string[] = []
  private connectTimer: number | null = null

  private ensureSocket() {
    if (typeof window === 'undefined') return
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return
    }
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
    const url = `${proto}//${window.location.host}/ws`
    try {
      const sock = new WebSocket(url)
      this.ws = sock
      sock.onopen = () => {
        const queued = this.pending.splice(0, this.pending.length)
        for (const msg of queued) {
          sock.send(msg)
        }
      }
      sock.onmessage = (evt) => {
        try {
          const parsed = JSON.parse(String(evt.data)) as ServerMessage
          for (const listener of this.listeners) {
            listener(parsed)
          }
        } catch {
          // Ignore malformed payloads
        }
      }
      sock.onclose = () => {
        this.ws = null
        if (this.listeners.size > 0 && this.connectTimer === null) {
          this.connectTimer = window.setTimeout(() => {
            this.connectTimer = null
            this.ensureSocket()
          }, 2500)
        }
      }
      sock.onerror = () => {
        // Handled by onclose
      }
    } catch {
      // Ignore connection errors
    }
  }

  private send(payload: Record<string, unknown>) {
    const raw = JSON.stringify(payload)
    this.ensureSocket()
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(raw)
    } else {
      this.pending.push(raw)
    }
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener)
    this.ensureSocket()
    return () => {
      this.listeners.delete(listener)
    }
  }

  requestRoomList() {
    this.send({ type: 'LIST_ROOMS' })
  }

  joinRoom(roomId: string, name: string, avatar: string) {
    this.send({ type: 'JOIN_ROOM', roomId, name, avatar })
  }

  leaveRoom(roomId: string) {
    this.send({ type: 'LEAVE_ROOM', roomId })
  }

  sendAction(roomId: string, action: GameAction) {
    this.send({ type: 'GAME_ACTION', roomId, action })
  }

  sendChat(roomId: string, text: string) {
    this.send({ type: 'CHAT_MESSAGE', roomId, text })
  }
}

export const realtimeClient = new RealtimeClient()
