import http from 'http'
import path from 'path'
import { fileURLToPath } from 'url'
import express from 'express'
import { WebSocket, WebSocketServer } from 'ws'
import { getRoleFromAvatar, MAX_PLAYERS, STARTING_AP } from './src/shared/constants'
import { applyGameAction, createRoomState, initializePlayerForRuleset } from './src/shared/engine'
import { sanitizeRestoredMultiplayerRoom } from './src/shared/sessions'
import type { GameAction, Player, RoomState } from './src/shared/types'
import {
  isValidRoomId,
  MAX_CHAT_LENGTH,
  MAX_NAME_LENGTH,
  MAX_ROOM_NAME_LENGTH,
  sanitizeAvatar,
  sanitizeDifficulty,
  sanitizeMapId,
  sanitizeRuleset,
  sanitizeScenarios,
  sanitizeText,
} from './src/shared/validation'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT ?? 3000)
const IS_PROD = process.env.NODE_ENV === 'production'

const rooms = new Map<string, RoomState>()
const roomClients = new Map<string, Map<WebSocket, string>>()
const socketRoom = new Map<WebSocket, { roomId: string; playerId: string }>()
let playerSeq = 0

function makeRoomId(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
  let id = ''
  for (let i = 0; i < 6; i++) {
    id += chars[Math.floor(Math.random() * chars.length)]
  }
  return id
}

function getRoomList() {
  return Array.from(rooms.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map((r) => ({
      id: r.id,
      name: r.name,
      mapId: r.mapId,
      ruleset: r.ruleset,
      difficulty: r.difficulty,
      phase: r.phase,
      playerCount: r.players.length,
      maxPlayers: MAX_PLAYERS,
    }))
}

function broadcastRoomList(wss: WebSocketServer) {
  const payload = JSON.stringify({ type: 'ROOM_LIST', rooms: getRoomList() })
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) {
      client.send(payload)
    }
  }
}

function broadcastRoomState(roomId: string, soundCue?: string | null) {
  const room = rooms.get(roomId)
  const clients = roomClients.get(roomId)
  if (!room || !clients) return
  for (const [ws, playerId] of clients.entries()) {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({ type: 'ROOM_STATE', room, playerId, soundCue: soundCue ?? null }))
    }
  }
}

async function startServer() {
  const app = express()
  app.use(express.json({ limit: '512kb' }))

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size })
  })

  app.get('/api/rooms', (_req, res) => {
    res.json({ ok: true, rooms: getRoomList() })
  })

  app.post('/api/rooms', (req, res) => {
    const body = (req.body ?? {}) as Record<string, unknown>
    const id = makeRoomId()
    const room = createRoomState({
      id,
      name: sanitizeText(body.name, MAX_ROOM_NAME_LENGTH) || `Rescue Room ${id}`,
      mode: 'multiplayer',
      mapId: sanitizeMapId(body.mapId),
      ruleset: sanitizeRuleset(body.ruleset),
      difficulty: sanitizeDifficulty(body.difficulty),
      scenarios: sanitizeScenarios(body.scenarios),
      players: [],
      startImmediately: false,
    })
    rooms.set(id, room)
    broadcastRoomList(wss)
    res.json({ ok: true, roomId: id, room })
  })

  app.post('/api/rooms/:roomId/restore', (req, res) => {
    const roomId = req.params.roomId
    if (!isValidRoomId(roomId)) {
      res.status(400).json({ ok: false, error: 'Invalid room ID.' })
      return
    }
    const existing = rooms.get(roomId)
    if (existing) {
      res.json({ ok: true, roomId, restored: false })
      return
    }
    const sanitized = sanitizeRestoredMultiplayerRoom(roomId, req.body?.room)
    if (!sanitized) {
      res.status(400).json({ ok: false, error: 'Saved room data was invalid.' })
      return
    }
    rooms.set(roomId, sanitized)
    broadcastRoomList(wss)
    res.json({ ok: true, roomId, restored: true })
  })

  const server = http.createServer(app)
  const wss = new WebSocketServer({ server, path: '/ws' })

  wss.on('connection', (ws) => {
    ws.send(JSON.stringify({ type: 'ROOM_LIST', rooms: getRoomList() }))

    ws.on('message', (rawData) => {
      let msg: Record<string, unknown>
      try {
        msg = JSON.parse(String(rawData)) as Record<string, unknown>
      } catch {
        return
      }

      if (msg.type === 'LIST_ROOMS') {
        ws.send(JSON.stringify({ type: 'ROOM_LIST', rooms: getRoomList() }))
        return
      }

      if (msg.type === 'JOIN_ROOM') {
        const roomId = typeof msg.roomId === 'string' ? msg.roomId : ''
        if (!isValidRoomId(roomId)) {
          ws.send(JSON.stringify({ type: 'ERROR', message: 'Invalid room ID.' }))
          return
        }
        let room = rooms.get(roomId)
        if (!room) {
          room = createRoomState({
            id: roomId,
            name: `Rescue Room ${roomId}`,
            mode: 'multiplayer',
            ruleset: 'experienced',
            difficulty: 'recruit',
            players: [],
          })
          rooms.set(roomId, room)
        }

        const prev = socketRoom.get(ws)
        if (prev && prev.roomId === roomId) {
          ws.send(JSON.stringify({ type: 'ROOM_STATE', room, playerId: prev.playerId }))
          return
        }

        const name = sanitizeText(msg.name, MAX_NAME_LENGTH) || 'Firefighter'
        const avatar = sanitizeAvatar(msg.avatar)
        const existingSeat = room.players.find((p) => !p.connected && p.name === name)
        let playerId: string
        if (existingSeat) {
          existingSeat.connected = true
          playerId = existingSeat.id
        } else if (room.players.length < MAX_PLAYERS) {
          playerId = `p-${Date.now().toString(36)}-${++playerSeq}`
          const player: Player = initializePlayerForRuleset(
            {
              id: playerId,
              name,
              avatar,
              role: getRoleFromAvatar(avatar),
              location: -1,
              ap: STARTING_AP,
              bonusMoveAp: 0,
              bonusExtinguishAp: 0,
              bonusCommandAp: 0,
              carriedVictimId: null,
              carriedHazmat: false,
              connected: true,
            },
            room.ruleset,
          )
          room.players.push(player)
          room.revision += 1
          room.updatedAt = Date.now()
        } else {
          ws.send(JSON.stringify({ type: 'ERROR', message: 'Room is full (max 6 firefighters).' }))
          return
        }

        let clients = roomClients.get(roomId)
        if (!clients) {
          clients = new Map()
          roomClients.set(roomId, clients)
        }
        clients.set(ws, playerId)
        socketRoom.set(ws, { roomId, playerId })
        broadcastRoomState(roomId)
        broadcastRoomList(wss)
        return
      }

      if (msg.type === 'LEAVE_ROOM') {
        const entry = socketRoom.get(ws)
        if (entry) {
          const r = rooms.get(entry.roomId)
          const p = r?.players.find((x) => x.id === entry.playerId)
          if (p) p.connected = false
          roomClients.get(entry.roomId)?.delete(ws)
          socketRoom.delete(ws)
          broadcastRoomState(entry.roomId)
        }
        return
      }

      if (msg.type === 'GAME_ACTION') {
        const entry = socketRoom.get(ws)
        if (!entry) return
        const room = rooms.get(entry.roomId)
        if (!room) return
        const action = msg.action as GameAction
        const result = applyGameAction(room, action, entry.playerId)
        if (result.error) {
          ws.send(JSON.stringify({ type: 'ERROR', message: result.error }))
          return
        }
        rooms.set(entry.roomId, result.state)
        broadcastRoomState(entry.roomId, result.soundCue)
        broadcastRoomList(wss)
        return
      }

      if (msg.type === 'CHAT_MESSAGE') {
        const entry = socketRoom.get(ws)
        if (!entry) return
        const room = rooms.get(entry.roomId)
        if (!room) return
        const sender = room.players.find((p) => p.id === entry.playerId)
        const text = sanitizeText(msg.text, MAX_CHAT_LENGTH)
        if (!sender || !text) return
        room.chatMessages.push({
          id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          playerId: sender.id,
          senderName: sender.name,
          avatar: sender.avatar,
          text,
          timestamp: Date.now(),
        })
        if (room.chatMessages.length > 80) {
          room.chatMessages.splice(0, room.chatMessages.length - 80)
        }
        room.updatedAt = Date.now()
        broadcastRoomState(entry.roomId)
      }
    })

    ws.on('close', () => {
      const entry = socketRoom.get(ws)
      if (!entry) return
      const room = rooms.get(entry.roomId)
      const p = room?.players.find((x) => x.id === entry.playerId)
      if (p) p.connected = false
      roomClients.get(entry.roomId)?.delete(ws)
      socketRoom.delete(ws)
      broadcastRoomState(entry.roomId)
    })
  })

  if (IS_PROD) {
    const distDir = path.resolve(__dirname, '../dist')
    app.use(express.static(distDir))
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'))
    })
  } else {
    const { createServer: createViteServer } = await import('vite')
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    })
    app.use(vite.middlewares)
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Flash Point server running at http://localhost:${PORT}`)
  })
}

startServer().catch((err) => {
  console.error('Failed to start server:', err)
  process.exit(1)
})
