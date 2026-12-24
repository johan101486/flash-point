import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore'
import {
  buildSessionSummaryPayload,
  compactRoomForStorage,
  hydrateRoomFromSnapshot,
  MAX_SESSIONS_QUERY_LIMIT,
  sanitizeSessionTitle,
  type CompactRoomState,
  type GameSessionSummary,
} from '@/shared/sessions'
import type { RoomState } from '@/shared/types'
import { sanitizeAvatar, sanitizeText, MAX_NAME_LENGTH } from '@/shared/validation'
import { db, handleFirestoreError, OperationType } from './firebase'

function toMs(value: unknown): number {
  if (value instanceof Timestamp) return value.toMillis()
  if (typeof value === 'number') return value
  return Date.now()
}

function mapSummaryDoc(id: string, data: Record<string, unknown>): GameSessionSummary {
  return {
    id,
    ownerId: String(data.ownerId ?? ''),
    title: String(data.title ?? 'Rescue Session'),
    mode: data.mode === 'multiplayer' ? 'multiplayer' : 'solo',
    mapId: (data.mapId as GameSessionSummary['mapId']) ?? 'classic',
    ruleset: data.ruleset === 'experienced' ? 'experienced' : 'family',
    difficulty: (data.difficulty as GameSessionSummary['difficulty']) ?? 'recruit',
    phase: (data.phase as GameSessionSummary['phase']) ?? 'playing',
    outcome: data.outcome === 'won' || data.outcome === 'lost' ? data.outcome : null,
    turnNumber: typeof data.turnNumber === 'number' ? data.turnNumber : 1,
    playerCount: typeof data.playerCount === 'number' ? data.playerCount : 0,
    rescuedCount: typeof data.rescuedCount === 'number' ? data.rescuedCount : 0,
    lostCount: typeof data.lostCount === 'number' ? data.lostCount : 0,
    damageCount: typeof data.damageCount === 'number' ? data.damageCount : 0,
    sourceRoomId: String(data.sourceRoomId ?? 'solo'),
    revision: typeof data.revision === 'number' ? data.revision : 0,
    createdAtMs: toMs(data.createdAt),
    updatedAtMs: toMs(data.updatedAt),
  }
}

export function makeSessionId(prefix: 'solo' | 'mp'): string {
  const rand = Math.random().toString(36).slice(2, 10)
  return `${prefix}-${Date.now().toString(36)}-${rand}`
}

export async function ensureUserProfile(
  uid: string,
  profile: { displayName: string; avatar: string },
): Promise<void> {
  const path = `users/${uid}`
  const ref = doc(db, 'users', uid)
  const displayName = sanitizeText(profile.displayName, MAX_NAME_LENGTH) || 'Firefighter'
  const avatar = sanitizeAvatar(profile.avatar)
  try {
    const snap = await getDoc(ref)
    if (!snap.exists()) {
      await setDoc(ref, {
        ownerId: uid,
        displayName,
        avatar,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    } else {
      const existing = snap.data()
      if (existing.displayName !== displayName || existing.avatar !== avatar) {
        await updateDoc(ref, {
          displayName,
          avatar,
          updatedAt: serverTimestamp(),
        })
      }
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path)
  }
}

export async function listUserSessions(uid: string): Promise<GameSessionSummary[]> {
  const path = `users/${uid}/sessions`
  try {
    const q = query(
      collection(db, 'users', uid, 'sessions'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(MAX_SESSIONS_QUERY_LIMIT),
    )
    const snap = await getDocs(q)
    return snap.docs.map((d) => mapSummaryDoc(d.id, d.data() as Record<string, unknown>))
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path)
  }
}

export async function createCloudSession(
  uid: string,
  sessionId: string,
  room: RoomState,
  title?: string,
): Promise<GameSessionSummary> {
  const summaryPath = `users/${uid}/sessions/${sessionId}`
  const summaryRef = doc(db, 'users', uid, 'sessions', sessionId)
  const stateRef = doc(db, 'users', uid, 'sessions', sessionId, 'state', 'current')
  const payload = buildSessionSummaryPayload(room, uid, title)
  const compact = compactRoomForStorage(room)

  try {
    const batch = writeBatch(db)
    batch.set(summaryRef, {
      ...payload,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    batch.set(stateRef, {
      ownerId: uid,
      sessionId,
      room: compact,
      updatedAt: serverTimestamp(),
    })
    await batch.commit()
    const now = Date.now()
    return {
      id: sessionId,
      ...payload,
      createdAtMs: now,
      updatedAtMs: now,
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, summaryPath)
  }
}

export async function saveCloudSessionProgress(
  uid: string,
  sessionId: string,
  room: RoomState,
  previousSummary: GameSessionSummary,
): Promise<GameSessionSummary> {
  const summaryPath = `users/${uid}/sessions/${sessionId}`
  const summaryRef = doc(db, 'users', uid, 'sessions', sessionId)
  const stateRef = doc(db, 'users', uid, 'sessions', sessionId, 'state', 'current')
  const next = buildSessionSummaryPayload(room, uid, previousSummary.title)
  const compact = compactRoomForStorage(room)

  // Finished sessions are immutable historical records (only rename/delete allowed)
  if (previousSummary.phase === 'finished') {
    return previousSummary
  }

  const summaryUpdate: Record<string, unknown> = {
    title: next.title,
    phase: previousSummary.phase === 'playing' && next.phase === 'waiting' ? 'playing' : next.phase,
    outcome: next.outcome,
    turnNumber: next.turnNumber,
    playerCount: next.playerCount,
    rescuedCount: next.rescuedCount,
    lostCount: next.lostCount,
    damageCount: next.damageCount,
    revision: next.revision,
    updatedAt: serverTimestamp(),
  }

  if (previousSummary.phase === 'waiting') {
    summaryUpdate.mapId = next.mapId
    summaryUpdate.ruleset = next.ruleset
    summaryUpdate.difficulty = next.difficulty
  }

  try {
    const batch = writeBatch(db)
    batch.update(summaryRef, summaryUpdate)
    batch.update(stateRef, {
      room: compact,
      updatedAt: serverTimestamp(),
    })
    await batch.commit()
    return {
      ...previousSummary,
      ...next,
      mapId: previousSummary.phase === 'waiting' ? next.mapId : previousSummary.mapId,
      ruleset: previousSummary.phase === 'waiting' ? next.ruleset : previousSummary.ruleset,
      difficulty: previousSummary.phase === 'waiting' ? next.difficulty : previousSummary.difficulty,
      phase: summaryUpdate.phase as GameSessionSummary['phase'],
      updatedAtMs: Date.now(),
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, summaryPath)
  }
}

export async function renameCloudSession(
  uid: string,
  sessionId: string,
  newTitle: string,
): Promise<string> {
  const path = `users/${uid}/sessions/${sessionId}`
  const title = sanitizeSessionTitle(newTitle)
  try {
    await updateDoc(doc(db, 'users', uid, 'sessions', sessionId), {
      title,
      updatedAt: serverTimestamp(),
    })
    return title
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path)
  }
}

export async function loadCloudSessionRoom(
  uid: string,
  sessionId: string,
): Promise<RoomState | null> {
  const path = `users/${uid}/sessions/${sessionId}/state/current`
  try {
    const snap = await getDoc(doc(db, 'users', uid, 'sessions', sessionId, 'state', 'current'))
    if (!snap.exists()) return null
    const data = snap.data() as { room?: CompactRoomState }
    if (!data.room) return null
    return hydrateRoomFromSnapshot(data.room)
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path)
  }
}

export async function deleteCloudSession(uid: string, sessionId: string): Promise<void> {
  const summaryPath = `users/${uid}/sessions/${sessionId}`
  try {
    await deleteDoc(doc(db, 'users', uid, 'sessions', sessionId, 'state', 'current'))
  } catch {
    // Proceed to delete summary even if snapshot was already removed
  }
  try {
    await deleteDoc(doc(db, 'users', uid, 'sessions', sessionId))
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, summaryPath)
  }
}
