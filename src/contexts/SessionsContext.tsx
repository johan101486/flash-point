import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { onAuthStateChanged, type User } from 'firebase/auth'
import {
  auth,
  signInWithGoogle,
  signOutAccount,
  testConnection,
} from '@/lib/firebase'
import {
  createCloudSession,
  deleteCloudSession,
  ensureUserProfile,
  listUserSessions,
  loadCloudSessionRoom,
  makeSessionId,
  renameCloudSession,
  saveCloudSessionProgress,
} from '@/lib/sessionsService'
import { loadSoloRoom } from '@/lib/storage'
import type { GameSessionSummary } from '@/shared/sessions'
import type { RoomState } from '@/shared/types'
import { useAppDispatch, useAppSelector } from '@/store'
import { loadSoloRoomState, pushToast } from '@/store/gameSlice'

export type SessionSyncStatus = 'idle' | 'saving' | 'saved' | 'error'

interface SessionsContextValue {
  authReady: boolean
  user: User | null
  sessions: GameSessionSummary[]
  sessionsLoading: boolean
  sessionsError: string | null
  activeSoloSessionId: string | null
  activeMpSessionId: string | null
  syncStatus: SessionSyncStatus
  hasUnsavedLocalSolo: boolean
  signIn: () => Promise<void>
  signOut: () => Promise<void>
  refreshSessions: () => Promise<void>
  startNewSoloSession: (room: RoomState, title?: string) => Promise<string | null>
  importLocalSoloToCloud: () => Promise<GameSessionSummary | null>
  resumeSession: (session: GameSessionSummary) => Promise<{ ok: boolean; route?: string; error?: string }>
  renameSession: (sessionId: string, title: string) => Promise<boolean>
  deleteSession: (sessionId: string) => Promise<boolean>
  flushActiveSave: (mode: 'solo' | 'multiplayer') => Promise<void>
  clearActiveSoloSession: () => void
  bindActiveSoloSession: (sessionId: string | null) => void
  bindActiveMpSession: (sessionId: string | null) => void
}

const SessionsContext = createContext<SessionsContextValue | null>(null)

function extractFriendlyError(err: unknown): string {
  if (err instanceof Error) {
    if (err.message.includes('popup-closed-by-user')) return 'Sign-in window closed.'
    if (err.message.includes('Quota exceeded')) {
      return 'Daily cloud save quota reached. Local play still works.'
    }
    try {
      const parsed = JSON.parse(err.message) as { error?: string }
      if (parsed.error) return parsed.error
    } catch {
      return err.message
    }
  }
  return 'Cloud sync failed. Please try again.'
}

export function SessionsProvider({ children }: { children: ReactNode }) {
  const dispatch = useAppDispatch()
  const profile = useAppSelector((s) => s.hotspot.profile)
  const soloRoom = useAppSelector((s) => s.hotspot.soloRoom)
  const mpRoom = useAppSelector((s) => s.hotspot.multiplayerRoom)

  const [authReady, setAuthReady] = useState(false)
  const [user, setUser] = useState<User | null>(null)
  const [sessions, setSessions] = useState<GameSessionSummary[]>([])
  const [sessionsLoading, setSessionsLoading] = useState(false)
  const [sessionsError, setSessionsError] = useState<string | null>(null)
  const [activeSoloSessionId, setActiveSoloSessionId] = useState<string | null>(null)
  const [activeMpSessionId, setActiveMpSessionId] = useState<string | null>(null)
  const [syncStatus, setSyncStatus] = useState<SessionSyncStatus>('idle')

  const sessionsRef = useRef<GameSessionSummary[]>([])
  sessionsRef.current = sessions
  const lastSavedRevisionRef = useRef<Map<string, number>>(new Map())
  const saveTimerRef = useRef<number | null>(null)
  const pendingSaveRef = useRef<{ sessionId: string; room: RoomState } | null>(null)
  const inFlightCreateRef = useRef<Set<string>>(new Set())

  useEffect(() => {
    void testConnection()
    const unsub = onAuthStateChanged(auth, (nextUser) => {
      setUser(nextUser)
      setAuthReady(true)
      if (!nextUser) {
        setSessions([])
        setSessionsError(null)
        setActiveSoloSessionId(null)
        setActiveMpSessionId(null)
        setSyncStatus('idle')
        lastSavedRevisionRef.current.clear()
      }
    })
    return unsub
  }, [])

  const refreshSessions = useCallback(async () => {
    if (!user) return
    setSessionsLoading(true)
    setSessionsError(null)
    try {
      const list = await listUserSessions(user.uid)
      setSessions(list)
      for (const s of list) {
        lastSavedRevisionRef.current.set(s.id, s.revision)
      }
    } catch (err) {
      setSessionsError(extractFriendlyError(err))
    } finally {
      setSessionsLoading(false)
    }
  }, [user])

  useEffect(() => {
    if (!authReady || !user) return
    void (async () => {
      try {
        await ensureUserProfile(user.uid, profile)
      } catch {
        // Non-fatal; session list load will surface any permissions issue
      }
      await refreshSessions()
    })()
  }, [authReady, user?.uid]) // eslint-disable-line react-hooks/exhaustive-deps

  const commitSave = useCallback(
    async (sessionId: string, room: RoomState) => {
      if (!user) return
      const existingSummary = sessionsRef.current.find((s) => s.id === sessionId)
      if (!existingSummary || existingSummary.phase === 'finished') return
      const prevRev = lastSavedRevisionRef.current.get(sessionId)
      if (prevRev !== undefined && prevRev === room.revision && existingSummary.phase === room.phase) {
        return
      }
      setSyncStatus('saving')
      try {
        const updated = await saveCloudSessionProgress(user.uid, sessionId, room, existingSummary)
        lastSavedRevisionRef.current.set(sessionId, updated.revision)
        setSessions((prev) => {
          const next = prev.map((s) => (s.id === updated.id ? updated : s))
          next.sort((a, b) => b.updatedAtMs - a.updatedAtMs)
          return next
        })
        setSyncStatus('saved')
      } catch (err) {
        setSyncStatus('error')
        dispatch(pushToast({ text: extractFriendlyError(err), tone: 'error' }))
      }
    },
    [user, dispatch],
  )

  const scheduleDebouncedSave = useCallback(
    (sessionId: string, room: RoomState) => {
      pendingSaveRef.current = { sessionId, room }
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current)
      }
      saveTimerRef.current = window.setTimeout(() => {
        saveTimerRef.current = null
        const payload = pendingSaveRef.current
        pendingSaveRef.current = null
        if (payload) {
          void commitSave(payload.sessionId, payload.room)
        }
      }, 1250)
    },
    [commitSave],
  )

  const flushActiveSave = useCallback(
    async (mode: 'solo' | 'multiplayer') => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current)
        saveTimerRef.current = null
      }
      const pending = pendingSaveRef.current
      pendingSaveRef.current = null
      if (pending) {
        await commitSave(pending.sessionId, pending.room)
        return
      }
      if (!user) return
      const sid = mode === 'solo' ? activeSoloSessionId : activeMpSessionId
      const room = mode === 'solo' ? soloRoom : mpRoom
      if (sid && room) {
        await commitSave(sid, room)
      }
    },
    [user, activeSoloSessionId, activeMpSessionId, soloRoom, mpRoom, commitSave],
  )

  useEffect(() => {
    return () => {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current)
      }
    }
  }, [])

  // Auto-save active Solo session when revision or phase changes
  useEffect(() => {
    if (!user || !soloRoom || !activeSoloSessionId) return
    const summary = sessionsRef.current.find((s) => s.id === activeSoloSessionId)
    if (!summary || summary.phase === 'finished') return
    const lastRev = lastSavedRevisionRef.current.get(activeSoloSessionId)
    if (lastRev === soloRoom.revision && summary.phase === soloRoom.phase) return

    // Save immediately when finishing a match; debounce routine moves
    if (soloRoom.phase === 'finished') {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current)
        saveTimerRef.current = null
      }
      pendingSaveRef.current = null
      void commitSave(activeSoloSessionId, soloRoom)
    } else {
      scheduleDebouncedSave(activeSoloSessionId, soloRoom)
    }
  }, [user, soloRoom?.revision, soloRoom?.phase, activeSoloSessionId]) // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-mirror active Multiplayer room into the signed-in player's session library
  useEffect(() => {
    if (!user || !mpRoom || mpRoom.mode !== 'multiplayer') return
    const roomId = mpRoom.id
    const activeMatch = sessionsRef.current.find(
      (s) => s.mode === 'multiplayer' && s.sourceRoomId === roomId && s.phase !== 'finished',
    )

    if (!activeMatch) {
      // Only auto-create if we are actively playing/waiting in this room and haven't already started creating
      const finishedMatch = sessionsRef.current.find(
        (s) => s.mode === 'multiplayer' && s.sourceRoomId === roomId && s.phase === 'finished',
      )
      // Do not recreate if the room is still finished and we already recorded it
      if (finishedMatch && mpRoom.phase === 'finished') {
        setActiveMpSessionId(finishedMatch.id)
        return
      }
      if (inFlightCreateRef.current.has(roomId) || sessionsLoading) return
      inFlightCreateRef.current.add(roomId)
      const sid = makeSessionId('mp')
      void createCloudSession(user.uid, sid, mpRoom)
        .then((created) => {
          lastSavedRevisionRef.current.set(created.id, created.revision)
          setSessions((prev) => [created, ...prev.filter((s) => s.id !== created.id)])
          setActiveMpSessionId(created.id)
          setSyncStatus('saved')
        })
        .catch((err) => {
          setSyncStatus('error')
          dispatch(pushToast({ text: extractFriendlyError(err), tone: 'error' }))
        })
        .finally(() => {
          inFlightCreateRef.current.delete(roomId)
        })
      return
    }

    if (activeMpSessionId !== activeMatch.id) {
      setActiveMpSessionId(activeMatch.id)
    }

    const lastRev = lastSavedRevisionRef.current.get(activeMatch.id)
    if (lastRev === mpRoom.revision && activeMatch.phase === mpRoom.phase) return

    if (mpRoom.phase === 'finished') {
      if (saveTimerRef.current !== null) {
        window.clearTimeout(saveTimerRef.current)
        saveTimerRef.current = null
      }
      pendingSaveRef.current = null
      void commitSave(activeMatch.id, mpRoom)
    } else {
      scheduleDebouncedSave(activeMatch.id, mpRoom)
    }
  }, [user, mpRoom?.id, mpRoom?.revision, mpRoom?.phase, sessionsLoading]) // eslint-disable-line react-hooks/exhaustive-deps

  const startNewSoloSession = useCallback(
    async (room: RoomState, title?: string): Promise<string | null> => {
      if (!user) return null
      const sid = makeSessionId('solo')
      setSyncStatus('saving')
      try {
        const created = await createCloudSession(user.uid, sid, room, title)
        lastSavedRevisionRef.current.set(created.id, created.revision)
        setSessions((prev) => [created, ...prev])
        setActiveSoloSessionId(created.id)
        setSyncStatus('saved')
        return created.id
      } catch (err) {
        setSyncStatus('error')
        dispatch(pushToast({ text: extractFriendlyError(err), tone: 'error' }))
        return null
      }
    },
    [user, dispatch],
  )

  const importLocalSoloToCloud = useCallback(async (): Promise<GameSessionSummary | null> => {
    if (!user) return null
    const local = loadSoloRoom()
    if (!local) return null
    const sid = makeSessionId('solo')
    setSyncStatus('saving')
    try {
      const created = await createCloudSession(user.uid, sid, local)
      lastSavedRevisionRef.current.set(created.id, created.revision)
      setSessions((prev) => [created, ...prev])
      setActiveSoloSessionId(created.id)
      setSyncStatus('saved')
      dispatch(pushToast({ text: 'Saved your local solo game to the cloud.', tone: 'success' }))
      return created
    } catch (err) {
      setSyncStatus('error')
      dispatch(pushToast({ text: extractFriendlyError(err), tone: 'error' }))
      return null
    }
  }, [user, dispatch])

  const hasUnsavedLocalSolo = useMemo(() => {
    if (!user || sessionsLoading) return false
    const local = soloRoom ?? loadSoloRoom()
    if (!local || local.mode !== 'solo') return false
    if (local.turnNumber <= 1 && !local.turnActionTaken && local.eventLog.length <= 4) {
      return false
    }
    return !sessions.some(
      (s) =>
        s.id === activeSoloSessionId ||
        (s.mode === 'solo' && s.revision === local.revision && s.turnNumber === local.turnNumber && s.mapId === local.mapId),
    )
  }, [user, sessionsLoading, soloRoom, sessions, activeSoloSessionId])

  const resumeSession = useCallback(
    async (
      session: GameSessionSummary,
    ): Promise<{ ok: boolean; route?: string; error?: string }> => {
      if (!user) return { ok: false, error: 'Sign in first to resume cloud sessions.' }
      try {
        const loaded = await loadCloudSessionRoom(user.uid, session.id)
        if (!loaded) {
          return { ok: false, error: 'Saved board snapshot not found.' }
        }
        if (session.mode === 'solo') {
          dispatch(loadSoloRoomState(loaded))
          setActiveSoloSessionId(session.id)
          lastSavedRevisionRef.current.set(session.id, session.revision)
          return { ok: true, route: '/solo' }
        }
        // Multiplayer: restore expired room on server before navigating
        const res = await fetch(`/api/rooms/${encodeURIComponent(session.sourceRoomId)}/restore`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ room: loaded }),
        })
        const json = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string }
        if (!res.ok || !json.ok) {
          return { ok: false, error: json.error || 'Could not restore multiplayer room.' }
        }
        setActiveMpSessionId(session.id)
        lastSavedRevisionRef.current.set(session.id, session.revision)
        return { ok: true, route: `/game/${encodeURIComponent(session.sourceRoomId)}` }
      } catch (err) {
        return { ok: false, error: extractFriendlyError(err) }
      }
    },
    [user, dispatch],
  )

  const renameSession = useCallback(
    async (sessionId: string, title: string): Promise<boolean> => {
      if (!user) return false
      try {
        const finalTitle = await renameCloudSession(user.uid, sessionId, title)
        setSessions((prev) =>
          prev
            .map((s) => (s.id === sessionId ? { ...s, title: finalTitle, updatedAtMs: Date.now() } : s))
            .sort((a, b) => b.updatedAtMs - a.updatedAtMs),
        )
        return true
      } catch (err) {
        dispatch(pushToast({ text: extractFriendlyError(err), tone: 'error' }))
        return false
      }
    },
    [user, dispatch],
  )

  const deleteSession = useCallback(
    async (sessionId: string): Promise<boolean> => {
      if (!user) return false
      try {
        await deleteCloudSession(user.uid, sessionId)
        setSessions((prev) => prev.filter((s) => s.id !== sessionId))
        lastSavedRevisionRef.current.delete(sessionId)
        if (activeSoloSessionId === sessionId) setActiveSoloSessionId(null)
        if (activeMpSessionId === sessionId) setActiveMpSessionId(null)
        dispatch(pushToast({ text: 'Session deleted.', tone: 'info' }))
        return true
      } catch (err) {
        dispatch(pushToast({ text: extractFriendlyError(err), tone: 'error' }))
        return false
      }
    },
    [user, activeSoloSessionId, activeMpSessionId, dispatch],
  )

  const signIn = useCallback(async () => {
    try {
      await signInWithGoogle()
    } catch (err) {
      const msg = extractFriendlyError(err)
      if (msg !== 'Sign-in window closed.') {
        dispatch(pushToast({ text: msg, tone: 'error' }))
      }
    }
  }, [dispatch])

  const signOut = useCallback(async () => {
    await signOutAccount()
  }, [])

  const value = useMemo<SessionsContextValue>(
    () => ({
      authReady,
      user,
      sessions,
      sessionsLoading,
      sessionsError,
      activeSoloSessionId,
      activeMpSessionId,
      syncStatus,
      hasUnsavedLocalSolo,
      signIn,
      signOut,
      refreshSessions,
      startNewSoloSession,
      importLocalSoloToCloud,
      resumeSession,
      renameSession,
      deleteSession,
      flushActiveSave,
      clearActiveSoloSession: () => setActiveSoloSessionId(null),
      bindActiveSoloSession: setActiveSoloSessionId,
      bindActiveMpSession: setActiveMpSessionId,
    }),
    [
      authReady,
      user,
      sessions,
      sessionsLoading,
      sessionsError,
      activeSoloSessionId,
      activeMpSessionId,
      syncStatus,
      hasUnsavedLocalSolo,
      signIn,
      signOut,
      refreshSessions,
      startNewSoloSession,
      importLocalSoloToCloud,
      resumeSession,
      renameSession,
      deleteSession,
      flushActiveSave,
    ],
  )

  return <SessionsContext.Provider value={value}>{children}</SessionsContext.Provider>
}

export function useSessions(): SessionsContextValue {
  const ctx = useContext(SessionsContext)
  if (!ctx) throw new Error('useSessions must be used inside SessionsProvider')
  return ctx
}
