import express from 'express'
import http from 'node:http'
import crypto from 'node:crypto'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { WebSocket, WebSocketServer } from 'ws'
import {
  DEFAULT_AVATAR,
  DEFAULT_DIFFICULTY,
  DEFAULT_RULESET,
  getRoleFromAvatar,
  MAX_CHAT_MESSAGES,
  MAX_PLAYERS,
  MIN_MULTIPLAYER_PLAYERS,
  STARTING_AP,
} from './src/shared/constants.ts'
import {
  applyGameAction,
  createInitialRoomState,
  initializePlayerForRuleset,
  rebuildBoardForSettings,
  resetRoomState,
  toRoomSummary,
} from './src/shared/engine.ts'
import { sanitizeRestoredMultiplayerRoom } from './src/shared/sessions.ts'
import type { ChatMessage, ClientMessage, Player, ResolutionSequence, RoomState, ServerMessage, SoundCue } from './src/shared/types.ts'
import { isValidRoomId, parseClientMessage } from './src/shared/validation.ts'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const PORT = Number(process.env.PORT) || 3000
const HOST = '0.0.0.0'
const MAX_ROOMS = 40
const IDLE_ROOM_TTL_MS = 1000 * 60 * 60 * 2 // 2 hours
const MESSAGE_WINDOW_MS = 1000
const MAX_MESSAGES_PER_WINDOW = 20

interface ClientSession {
  socket: WebSocket
  playerId: string | null
  roomId: string | null
  lobbySubscribed: boolean
  rateWindowStart: number
  rateCount: number
}

const rooms = new Map<string, RoomState>()
const sessions = new Set<ClientSession>()
const roomClients = new Map<string, Set<ClientSession>>()
const roomSeatTokens = new Map<string, Map<string, string>>()
const restoreRateByIp = new Map<string, { windowStart: number; count: number }>()
const RESTORE_WINDOW_MS = 60_000
const MAX_RESTORES_PER_WINDOW = 5

function getOrIssueSeatToken(roomId: string, playerId: string): string {
  let tokenMap = roomSeatTokens.get(roomId)
  if (!tokenMap) {
    tokenMap = new Map<string, string>()
    roomSeatTokens.set(roomId, tokenMap)
  }
  const existing = tokenMap.get(playerId)
  if (existing) return existing
  const token = crypto.randomBytes(16).toString('hex')
  tokenMap.set(playerId, token)
  return token
}

function seedDefaultRooms(): void {
  const presets = [
    { id: 'engine-house-1', name: 'Engine House 1', mapId: 'classic' as const },
    { id: 'harbor-station', name: 'Harbor Station', mapId: 'beach' as const },
  ]
  for (const preset of presets) {
    if (!rooms.has(preset.id)) {
      rooms.set(
        preset.id,
        createInitialRoomState(preset.id, preset.name, 'multiplayer', [], Math.random, preset.mapId),
      )
    }
  }
}

function makeShortId(prefix: string): string {
  return `${prefix}-${crypto.randomBytes(4).toString('hex')}`
}

function sendJson(socket: WebSocket, payload: ServerMessage): void {
  if (socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify(payload))
  }
}

function getRoomSummaries() {
  return Array.from(rooms.values())
    .sort((a, b) => b.updatedAt - a.updatedAt)
    .map(toRoomSummary)
}

function broadcastLobby(): void {
  const payload: ServerMessage = { type: 'lobby:update', rooms: getRoomSummaries() }
  for (const session of sessions) {
    if (session.lobbySubscribed) {
      sendJson(session.socket, payload)
    }
  }
}

function broadcastRoomState(
  room: RoomState,
  soundCue?: SoundCue | null,
  resolutionSteps?: ResolutionSequence | null,
): void {
  const members = roomClients.get(room.id)
  if (!members) return
  const payload: ServerMessage = {
    type: 'room:state',
    state: room,
    soundCue: soundCue ?? null,
    resolutionSteps: resolutionSteps ?? null,
  }
  for (const member of members) {
    sendJson(member.socket, payload)
  }
}

function broadcastChatMessage(roomId: string, message: ChatMessage): void {
  const members = roomClients.get(roomId)
  if (!members) return
  const payload: ServerMessage = { type: 'chat:message', roomId, message }
  for (const member of members) {
    sendJson(member.socket, payload)
  }
}

function detachFromRoom(session: ClientSession): void {
  if (!session.roomId) return
  const roomId = session.roomId
  const playerId = session.playerId
  session.roomId = null

  const members = roomClients.get(roomId)
  if (members) {
    members.delete(session)
    if (members.size === 0) {
      roomClients.delete(roomId)
    }
  }

  const room = rooms.get(roomId)
  if (room && playerId) {
    const player = room.players.find((p) => p.id === playerId)
    if (player) {
      // Only mark disconnected if no other socket holds this player ID
      const stillConnected = Array.from(members ?? []).some((m) => m.playerId === playerId)
      if (!stillConnected) {
        player.connected = false
        room.revision += 1
        room.updatedAt = Date.now()
        broadcastRoomState(room)
        broadcastLobby()
      }
    }
  }
}

function attachToRoom(
  session: ClientSession,
  room: RoomState,
  requestedPlayerId: string | undefined,
  seatToken: string | undefined,
  playerName: string,
  avatar: string,
): void {
  detachFromRoom(session)

  const tokenMap = roomSeatTokens.get(room.id)
  let player: Player | undefined
  if (requestedPlayerId) {
    const candidate = room.players.find((p) => p.id === requestedPlayerId)
    if (candidate) {
      const expectedToken = tokenMap?.get(candidate.id)
      if (!expectedToken || (seatToken && seatToken === expectedToken)) {
        player = candidate
      } else {
        sendJson(session.socket, {
          type: 'room:error',
          message: 'Unable to reclaim that firefighter seat. Rejoin with a new seat or restore your session.',
        })
        return
      }
    }
  }

  if (!player && room.phase !== 'waiting' && playerName) {
    const lowerName = playerName.trim().toLowerCase()
    const candidate = room.players.find(
      (p) => !p.connected && p.name.trim().toLowerCase() === lowerName,
    )
    if (candidate) {
      const expectedToken = tokenMap?.get(candidate.id)
      if (!expectedToken || (seatToken && seatToken === expectedToken)) {
        player = candidate
      }
    }
  }

  if (player) {
    player.connected = true
    player.name = playerName || player.name
    player.avatar = avatar || player.avatar
  } else {
    if (room.players.length >= MAX_PLAYERS) {
      sendJson(session.socket, { type: 'room:error', message: 'This room is full (6 players maximum).' })
      return
    }
    if (room.phase !== 'waiting') {
      // Allow rejoining only when seat exists, otherwise reject new players mid-game
      sendJson(session.socket, { type: 'room:error', message: 'This game is already in progress. Try another lobby or reset it.' })
      return
    }
    const chosenAvatar = avatar || DEFAULT_AVATAR
    const newPlayer: Player = initializePlayerForRuleset(
      {
        id: requestedPlayerId && requestedPlayerId.startsWith('p-') ? requestedPlayerId : makeShortId('p'),
        name: playerName || 'Firefighter',
        avatar: chosenAvatar,
        role: getRoleFromAvatar(chosenAvatar),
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
    room.players.push(newPlayer)
    player = newPlayer
  }

  room.revision += 1
  room.updatedAt = Date.now()

  session.roomId = room.id
  session.playerId = player.id

  let members = roomClients.get(room.id)
  if (!members) {
    members = new Set<ClientSession>()
    roomClients.set(room.id, members)
  }
  members.add(session)

  const issuedSeatToken = getOrIssueSeatToken(room.id, player.id)

  sendJson(session.socket, {
    type: 'room:joined',
    roomId: room.id,
    playerId: player.id,
    seatToken: issuedSeatToken,
    state: room,
  })
  broadcastRoomState(room)
  broadcastLobby()
}

function pruneIdleRooms(): void {
  const now = Date.now()
  let changed = false
  for (const [id, room] of rooms.entries()) {
    if (id === 'engine-house-1' || id === 'harbor-station') continue
    const activeMembers = roomClients.get(id)?.size ?? 0
    if (activeMembers === 0 && now - room.updatedAt > IDLE_ROOM_TTL_MS) {
      rooms.delete(id)
      roomSeatTokens.delete(id)
      changed = true
    }
  }
  for (const [ip, bucket] of restoreRateByIp.entries()) {
    if (now - bucket.windowStart > RESTORE_WINDOW_MS * 2) {
      restoreRateByIp.delete(ip)
    }
  }
  if (changed) broadcastLobby()
}

function handleClientMessage(session: ClientSession, msg: ClientMessage): void {
  switch (msg.type) {
    case 'ping': {
      sendJson(session.socket, { type: 'pong' })
      return
    }

    case 'lobby:subscribe': {
      session.lobbySubscribed = true
      sendJson(session.socket, { type: 'lobby:update', rooms: getRoomSummaries() })
      return
    }

    case 'lobby:create': {
      if (rooms.size >= MAX_ROOMS) {
        sendJson(session.socket, { type: 'room:error', message: 'Server room limit reached. Join an existing room.' })
        return
      }
      const id = makeShortId('room')
      const room = createInitialRoomState(
        id,
        msg.name,
        'multiplayer',
        [],
        Math.random,
        msg.mapId ?? 'classic',
        msg.ruleset ?? DEFAULT_RULESET,
        msg.difficulty ?? DEFAULT_DIFFICULTY,
        undefined,
        msg.scenarios ?? [],
      )
      rooms.set(id, room)
      attachToRoom(session, room, undefined, undefined, msg.playerName, msg.avatar)
      return
    }

    case 'room:join': {
      const room = rooms.get(msg.roomId)
      if (!room) {
        sendJson(session.socket, {
          type: 'room:error',
          message: 'Room not found. It may have expired or been cleared — create a new room from the lobby.',
        })
        return
      }
      attachToRoom(session, room, msg.playerId, msg.seatToken, msg.playerName, msg.avatar)
      return
    }

    case 'room:leave': {
      detachFromRoom(session)
      return
    }

    case 'room:updateProfile': {
      if (!session.roomId || !session.playerId) return
      const room = rooms.get(session.roomId)
      if (!room) return
      const player = room.players.find((p) => p.id === session.playerId)
      if (!player) return
      player.name = msg.playerName
      player.avatar = msg.avatar
      if (room.phase === 'waiting') {
        player.role = getRoleFromAvatar(msg.avatar)
        const updated = initializePlayerForRuleset(player, room.ruleset)
        Object.assign(player, updated)
      }
      room.revision += 1
      room.updatedAt = Date.now()
      broadcastRoomState(room)
      return
    }

    case 'room:setMap': {
      if (!session.roomId || !session.playerId) return
      const room = rooms.get(session.roomId)
      if (!room || room.phase !== 'waiting') return
      const isMember = room.players.some((p) => p.id === session.playerId)
      if (!isMember) return
      if (room.mapId === msg.mapId) return
      room.mapId = msg.mapId
      rebuildBoardForSettings(room)
      broadcastRoomState(room)
      broadcastLobby()
      return
    }

    case 'room:setRuleset': {
      if (!session.roomId || !session.playerId) return
      const room = rooms.get(session.roomId)
      if (!room || room.phase !== 'waiting') return
      const isMember = room.players.some((p) => p.id === session.playerId)
      if (!isMember) return
      if (room.ruleset === msg.ruleset && room.difficulty === msg.difficulty) return
      room.ruleset = msg.ruleset
      room.difficulty = msg.difficulty
      rebuildBoardForSettings(room)
      broadcastRoomState(room)
      broadcastLobby()
      return
    }

    case 'room:setScenarios': {
      if (!session.roomId || !session.playerId) return
      const room = rooms.get(session.roomId)
      if (!room || room.phase !== 'waiting') return
      const isMember = room.players.some((p) => p.id === session.playerId)
      if (!isMember) return
      room.scenarios = msg.scenarios
      rebuildBoardForSettings(room)
      broadcastRoomState(room)
      broadcastLobby()
      return
    }

    case 'room:start': {
      if (!session.roomId || !session.playerId) return
      const room = rooms.get(session.roomId)
      if (!room) return
      if (room.phase !== 'waiting') return
      if (room.players.length < MIN_MULTIPLAYER_PLAYERS) {
        sendJson(session.socket, {
          type: 'room:error',
          message: `Wait for at least ${MIN_MULTIPLAYER_PLAYERS} firefighters to start multiplayer.`,
        })
        return
      }
      room.phase = 'playing'
      room.revision += 1
      room.updatedAt = Date.now()
      broadcastRoomState(room, 'turn')
      broadcastLobby()
      return
    }

    case 'room:reset': {
      if (!session.roomId || !session.playerId) return
      const room = rooms.get(session.roomId)
      if (!room) return
      const isMember = room.players.some((p) => p.id === session.playerId)
      if (!isMember) return
      const reset = resetRoomState(room)
      rooms.set(room.id, reset)
      broadcastRoomState(reset, 'turn')
      broadcastLobby()
      return
    }

    case 'game:action': {
      if (!session.roomId || !session.playerId) {
        sendJson(session.socket, { type: 'room:error', message: 'Join a room first.' })
        return
      }
      const room = rooms.get(session.roomId)
      if (!room) {
        sendJson(session.socket, { type: 'room:error', message: 'Room no longer exists.' })
        return
      }
      const result = applyGameAction(room, msg.action, session.playerId)
      if (result.error) {
        sendJson(session.socket, { type: 'room:error', message: result.error })
        return
      }
      rooms.set(room.id, result.state)
      broadcastRoomState(result.state, result.soundCue, result.resolutionSteps)
      if (result.state.phase !== room.phase || result.state.turnNumber !== room.turnNumber) {
        broadcastLobby()
      }
      return
    }

    case 'chat:send': {
      if (!session.roomId || !session.playerId) return
      const room = rooms.get(session.roomId)
      if (!room) return
      const player = room.players.find((p) => p.id === session.playerId)
      if (!player) return
      const message: ChatMessage = {
        id: makeShortId('msg'),
        playerId: player.id,
        senderName: player.name,
        avatar: player.avatar,
        text: msg.text,
        timestamp: Date.now(),
      }
      room.chatMessages.push(message)
      if (room.chatMessages.length > MAX_CHAT_MESSAGES) {
        room.chatMessages.splice(0, room.chatMessages.length - MAX_CHAT_MESSAGES)
      }
      room.updatedAt = Date.now()
      broadcastChatMessage(room.id, message)
      return
    }
  }
}

async function startServer(): Promise<void> {
  seedDefaultRooms()

  const app = express()
  app.disable('x-powered-by')
  app.use(express.json({ limit: '160kb' }))

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size })
  })

  app.get('/api/rooms', (_req, res) => {
    res.json({ rooms: getRoomSummaries() })
  })

  app.post('/api/rooms/:roomId/restore', (req, res) => {
    const ip = req.ip || req.socket.remoteAddress || 'unknown'
    const now = Date.now()
    const bucket = restoreRateByIp.get(ip)
    if (!bucket || now - bucket.windowStart > RESTORE_WINDOW_MS) {
      restoreRateByIp.set(ip, { windowStart: now, count: 1 })
    } else {
      bucket.count += 1
      if (bucket.count > MAX_RESTORES_PER_WINDOW) {
        res.status(429).json({ ok: false, error: 'Too many restore requests. Please wait a minute.' })
        return
      }
    }
    const { roomId } = req.params
    if (!isValidRoomId(roomId)) {
      res.status(400).json({ ok: false, error: 'Invalid room ID.' })
      return
    }
    const existing = rooms.get(roomId)
    if (existing) {
      res.json({ ok: true, restored: false, alreadyExists: true, roomId })
      return
    }
    if (rooms.size >= MAX_ROOMS) {
      res.status(429).json({ ok: false, error: 'Server room limit reached. Try again later.' })
      return
    }
    const restored = sanitizeRestoredMultiplayerRoom(roomId, req.body?.room)
    if (!restored) {
      res.status(400).json({ ok: false, error: 'Invalid saved multiplayer room snapshot.' })
      return
    }
    rooms.set(roomId, restored)
    broadcastLobby()
    res.json({ ok: true, restored: true, alreadyExists: false, roomId })
  })

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ ok: false, error: 'Not found' })
  })

  const isProd = process.env.NODE_ENV === 'production'
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite')
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    })
    app.use(vite.middlewares)
  } else {
    const resolvedDist =
      path.basename(__dirname) === 'dist-server'
        ? path.resolve(__dirname, '..', 'dist')
        : path.resolve(process.cwd(), 'dist')
    app.use(express.static(resolvedDist))
    app.get('*', (_req, res) => {
      res.sendFile(path.join(resolvedDist, 'index.html'))
    })
  }

  const httpServer = http.createServer(app)
  const wss = new WebSocketServer({ server: httpServer, path: '/ws', maxPayload: 8192 })

  wss.on('connection', (socket) => {
    const session: ClientSession = {
      socket,
      playerId: null,
      roomId: null,
      lobbySubscribed: false,
      rateWindowStart: Date.now(),
      rateCount: 0,
    }
    sessions.add(session)

    socket.on('message', (data) => {
      const now = Date.now()
      if (now - session.rateWindowStart > MESSAGE_WINDOW_MS) {
        session.rateWindowStart = now
        session.rateCount = 0
      }
      session.rateCount += 1
      if (session.rateCount > MAX_MESSAGES_PER_WINDOW) {
        sendJson(socket, { type: 'room:error', message: 'Sending actions too quickly. Please pause briefly.' })
        return
      }

      const raw = typeof data === 'string' ? data : data.toString('utf8')
      const parsed = parseClientMessage(raw)
      if (!parsed) {
        sendJson(socket, { type: 'room:error', message: 'Invalid request payload.' })
        return
      }
      handleClientMessage(session, parsed)
    })

    socket.on('close', () => {
      detachFromRoom(session)
      sessions.delete(session)
    })

    socket.on('error', () => {
      detachFromRoom(session)
      sessions.delete(session)
    })
  })

  const pruneTimer = setInterval(pruneIdleRooms, 1000 * 60 * 10)
  pruneTimer.unref?.()

  httpServer.listen(PORT, HOST, () => {
    console.log(`Flash Point server listening on http://${HOST}:${PORT}`)
  })
}

startServer().catch((err) => {
  console.error('Failed to start server:', err)
  process.exit(1)
})
