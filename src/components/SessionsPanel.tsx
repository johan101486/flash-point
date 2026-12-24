import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Check,
  Cloud,
  CloudOff,
  Download,
  Edit3,
  Eye,
  FolderOpen,
  LogIn,
  LogOut,
  Play,
  Plus,
  RefreshCw,
  Save,
  ShieldCheck,
  Skull,
  Trash2,
  X,
} from 'lucide-react'
import { useSessions } from '@/contexts/SessionsContext'
import { getDifficultyConfig, getMapLabel, WIN_RESCUED } from '@/shared/constants'
import { MAX_SESSION_TITLE_LENGTH, type GameSessionSummary } from '@/shared/sessions'
import { useAppDispatch } from '@/store'
import { createSoloGame, pushToast } from '@/store/gameSlice'

type SessionFilter = 'all' | 'active' | 'finished' | 'solo' | 'multiplayer'

interface SessionsPanelProps {
  variant: 'home' | 'drawer'
  open?: boolean
  onClose?: () => void
  activeSessionId?: string | null
  activeMode?: 'solo' | 'multiplayer'
  onBeforeSwitch?: () => Promise<void>
}

function formatRelativeTime(ms: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000))
  if (diffSec < 60) return 'Just now'
  const diffMin = Math.floor(diffSec / 60)
  if (diffMin < 60) return `${diffMin}m ago`
  const diffHr = Math.floor(diffMin / 60)
  if (diffHr < 24) return `${diffHr}h ago`
  const diffDay = Math.floor(diffHr / 24)
  if (diffDay < 7) return `${diffDay}d ago`
  return new Date(ms).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
}

export default function SessionsPanel({
  variant,
  open = true,
  onClose,
  activeSessionId = null,
  activeMode,
  onBeforeSwitch,
}: SessionsPanelProps) {
  const navigate = useNavigate()
  const dispatch = useAppDispatch()
  const {
    authReady,
    user,
    sessions,
    sessionsLoading,
    sessionsError,
    syncStatus,
    hasUnsavedLocalSolo,
    signIn,
    signOut,
    refreshSessions,
    importLocalSoloToCloud,
    resumeSession,
    renameSession,
    deleteSession,
    flushActiveSave,
    clearActiveSoloSession,
  } = useSessions()

  const [filter, setFilter] = useState<SessionFilter>('all')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [savingNow, setSavingNow] = useState(false)
  const [importing, setImporting] = useState(false)

  const filteredSessions = useMemo(() => {
    return sessions.filter((s) => {
      if (filter === 'active') return s.phase !== 'finished'
      if (filter === 'finished') return s.phase === 'finished'
      if (filter === 'solo') return s.mode === 'solo'
      if (filter === 'multiplayer') return s.mode === 'multiplayer'
      return true
    })
  }, [sessions, filter])

  const counts = useMemo(
    () => ({
      all: sessions.length,
      active: sessions.filter((s) => s.phase !== 'finished').length,
      finished: sessions.filter((s) => s.phase === 'finished').length,
      solo: sessions.filter((s) => s.mode === 'solo').length,
      multiplayer: sessions.filter((s) => s.mode === 'multiplayer').length,
    }),
    [sessions],
  )

  if (variant === 'drawer' && !open) return null

  const handleNewSoloSession = async () => {
    if (onBeforeSwitch) await onBeforeSwitch()
    clearActiveSoloSession()
    dispatch(createSoloGame({ squadSize: 2, startImmediately: false }))
    onClose?.()
    navigate('/solo')
  }

  const handleOpenSession = async (session: GameSessionSummary) => {
    if (busyId) return
    setBusyId(session.id)
    try {
      if (onBeforeSwitch) await onBeforeSwitch()
      const res = await resumeSession(session)
      if (!res.ok || !res.route) {
        dispatch(pushToast({ text: res.error || 'Could not open session.', tone: 'error' }))
        return
      }
      onClose?.()
      navigate(res.route)
    } finally {
      setBusyId(null)
    }
  }

  const beginRename = (session: GameSessionSummary) => {
    setConfirmDeleteId(null)
    setEditingId(session.id)
    setEditTitle(session.title)
  }

  const commitRename = async (session: GameSessionSummary) => {
    const trimmed = editTitle.trim()
    setEditingId(null)
    if (!trimmed || trimmed === session.title) return
    setBusyId(session.id)
    try {
      await renameSession(session.id, trimmed)
    } finally {
      setBusyId(null)
    }
  }

  const handleConfirmDelete = async (sessionId: string) => {
    setConfirmDeleteId(null)
    setBusyId(sessionId)
    try {
      await deleteSession(sessionId)
    } finally {
      setBusyId(null)
    }
  }

  const handleSaveNow = async () => {
    if (!activeMode || savingNow) return
    setSavingNow(true)
    try {
      await flushActiveSave(activeMode)
      dispatch(pushToast({ text: 'Session saved to cloud.', tone: 'success' }))
    } finally {
      setSavingNow(false)
    }
  }

  const handleImportLocal = async () => {
    if (importing) return
    setImporting(true)
    try {
      await importLocalSoloToCloud()
    } finally {
      setImporting(false)
    }
  }

  const filterTabs: Array<{ id: SessionFilter; label: string; count: number }> = [
    { id: 'all', label: 'All', count: counts.all },
    { id: 'active', label: 'Active', count: counts.active },
    { id: 'finished', label: 'Finished', count: counts.finished },
    { id: 'solo', label: 'Solo', count: counts.solo },
    { id: 'multiplayer', label: 'Multiplayer', count: counts.multiplayer },
  ]

  const body = (
    <div className="flex flex-col gap-5">
      {/* Header row */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-4 w-4 shrink-0 text-amber-400" aria-hidden="true" />
            <h2 className="font-display text-2xl font-bold text-slate-50">
              Your Sessions
            </h2>
          </div>
          <p className="mt-1 text-xs text-slate-400">
            {user
              ? `${user.displayName || user.email || 'Signed in'} · ${
                  syncStatus === 'saving'
                    ? 'Saving changes…'
                    : syncStatus === 'error'
                      ? 'Sync error'
                      : 'Cloud sync active'
                }`
              : 'Sign in with Google to save and resume solo and multiplayer games across devices.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {user && activeMode && variant === 'drawer' && (
            <button
              type="button"
              onClick={() => void handleSaveNow()}
              disabled={savingNow || !activeSessionId}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-100 transition-colors hover:border-amber-400/60 hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
            >
              <Save className="h-3.5 w-3.5" aria-hidden="true" />
              {savingNow ? 'Saving…' : 'Save Now'}
            </button>
          )}
          <button
            type="button"
            onClick={() => void handleNewSoloSession()}
            className="inline-flex items-center gap-1.5 rounded-md bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            New Session
          </button>
          {user && (
            <>
              <button
                type="button"
                onClick={() => void refreshSessions()}
                disabled={sessionsLoading}
                aria-label="Refresh saved sessions"
                title="Refresh sessions"
                className="inline-flex items-center justify-center rounded-md border border-slate-700 p-1.5 text-slate-300 transition-colors hover:border-slate-500 hover:bg-slate-800 hover:text-slate-100 disabled:opacity-45"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${sessionsLoading ? 'animate-spin' : ''}`} aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => void signOut()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-700 px-2.5 py-1.5 text-xs font-medium text-slate-300 transition-colors hover:border-slate-500 hover:bg-slate-800 hover:text-slate-100 whitespace-nowrap"
              >
                <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                Sign Out
              </button>
            </>
          )}
          {variant === 'drawer' && onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Close sessions panel"
              className="inline-flex items-center justify-center rounded-md border border-slate-700 p-1.5 text-slate-300 transition-colors hover:bg-slate-800 hover:text-slate-100"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>
      </div>

      {/* Auth states */}
      {!authReady ? (
        <div className="rounded-lg border border-slate-800 bg-slate-900/70 px-4 py-6 text-sm text-slate-400">
          Checking sign-in status…
        </div>
      ) : !user ? (
        <div className="flex flex-col items-start justify-between gap-4 rounded-xl border border-slate-800 bg-slate-900/80 p-5 sm:flex-row sm:items-center">
          <div className="flex items-start gap-3">
            <CloudOff className="mt-0.5 h-5 w-5 shrink-0 text-slate-400" aria-hidden="true" />
            <div>
              <p className="text-sm font-semibold text-slate-100">
                Cloud saves are signed out
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-400">
                Local solo play and live lobbies still work anytime. Sign in with Google to name,
                sync, resume, and keep finished solo and multiplayer sessions across devices.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void signIn()}
            className="inline-flex shrink-0 items-center gap-2 rounded-md border border-amber-400/70 bg-amber-500/15 px-4 py-2 text-xs font-semibold text-amber-100 transition-colors hover:bg-amber-500/25 whitespace-nowrap"
          >
            <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
            Sign in with Google
          </button>
        </div>
      ) : (
        <>
          {/* One-click import prompt if browser has an unsaved local solo game */}
          {hasUnsavedLocalSolo && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-400/45 bg-amber-500/10 px-4 py-3">
              <div className="flex items-center gap-2.5 text-xs text-amber-100">
                <Cloud className="h-4 w-4 shrink-0 text-amber-300" aria-hidden="true" />
                <span>You have an unsaved solo game in this browser.</span>
              </div>
              <button
                type="button"
                onClick={() => void handleImportLocal()}
                disabled={importing}
                className="inline-flex items-center gap-1.5 rounded-md bg-amber-500 px-3 py-1.5 text-xs font-semibold text-slate-950 transition-colors hover:bg-amber-400 disabled:opacity-50 whitespace-nowrap"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                {importing ? 'Saving…' : 'Save Local Game to Cloud'}
              </button>
            </div>
          )}

          {/* Filter tabs */}
          <div className="flex flex-wrap items-center gap-1 rounded-lg bg-slate-900 p-1">
            {filterTabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilter(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  filter === tab.id
                    ? 'bg-slate-800 text-slate-50 shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                <span className="font-mono text-[11px] text-slate-500 tabular-nums">
                  {tab.count}
                </span>
              </button>
            ))}
          </div>

          {sessionsError && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-500/45 bg-red-950/30 px-4 py-3 text-xs text-red-200">
              <span>{sessionsError}</span>
              <button
                type="button"
                onClick={() => void refreshSessions()}
                className="rounded border border-red-400/50 px-2.5 py-1 font-semibold hover:bg-red-500/20 whitespace-nowrap"
              >
                Retry
              </button>
            </div>
          )}

          {/* Session list */}
          {sessionsLoading && sessions.length === 0 ? (
            <div className="flex flex-col gap-2">
              {[0, 1, 2].map((idx) => (
                <div
                  key={idx}
                  className="h-16 animate-pulse rounded-lg border border-slate-800/80 bg-slate-900/60"
                />
              ))}
            </div>
          ) : filteredSessions.length === 0 ? (
            <div className="rounded-lg border border-slate-800/80 bg-slate-900/50 px-5 py-8 text-center">
              <p className="text-sm font-medium text-slate-200">
                {sessions.length === 0
                  ? 'No saved sessions yet'
                  : `No ${filter} sessions`}
              </p>
              <p className="mt-1 text-xs text-slate-400">
                {sessions.length === 0
                  ? 'Start a solo match or join a multiplayer room and it will appear here automatically.'
                  : 'Try another filter tab or start a new session.'}
              </p>
            </div>
          ) : (
            <ul className="divide-y divide-slate-800/90 overflow-hidden rounded-xl border border-slate-800 bg-slate-900/70">
              {filteredSessions.map((session) => {
                const isCurrent = activeSessionId === session.id
                const isFinished = session.phase === 'finished'
                const isEditing = editingId === session.id
                const isConfirmDelete = confirmDeleteId === session.id
                const isBusy = busyId === session.id
                const mapLabel = getMapLabel(session.mapId)
                const rulesLabel =
                  session.ruleset === 'experienced'
                    ? getDifficultyConfig(session.difficulty).label
                    : 'Family'

                return (
                  <li
                    key={session.id}
                    className={`flex flex-col gap-3 px-4 py-3.5 transition-colors sm:flex-row sm:items-center sm:justify-between ${
                      isCurrent ? 'bg-amber-500/8' : 'hover:bg-slate-800/45'
                    }`}
                  >
                    <div className="min-w-0 flex-1">
                      {isEditing ? (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault()
                            void commitRename(session)
                          }}
                          className="flex items-center gap-2"
                        >
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            maxLength={MAX_SESSION_TITLE_LENGTH}
                            autoFocus
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setEditingId(null)
                            }}
                            aria-label="Session title"
                            className="w-full max-w-xs rounded-md border border-amber-400/70 bg-slate-950 px-2.5 py-1 text-sm text-slate-100 focus:outline-none focus:ring-1 focus:ring-amber-400"
                          />
                          <button
                            type="submit"
                            aria-label="Save name"
                            className="inline-flex items-center justify-center rounded-md bg-amber-500 p-1.5 text-slate-950 hover:bg-amber-400"
                          >
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            aria-label="Cancel rename"
                            className="inline-flex items-center justify-center rounded-md border border-slate-700 p-1.5 text-slate-300 hover:bg-slate-800"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </form>
                      ) : (
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="truncate text-sm font-semibold text-slate-50">
                            {session.title}
                          </span>
                          {isCurrent && (
                            <span className="text-[11px] font-semibold text-amber-300">
                              Current
                            </span>
                          )}
                          {isFinished && session.outcome === 'won' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-300">
                              <ShieldCheck className="h-3 w-3" aria-hidden="true" />
                              Victory
                            </span>
                          )}
                          {isFinished && session.outcome === 'lost' && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-300">
                              <Skull className="h-3 w-3" aria-hidden="true" />
                              Defeat
                            </span>
                          )}
                        </div>
                      )}

                      <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-400">
                        <span>{session.mode === 'multiplayer' ? 'Multiplayer' : 'Solo'}</span>
                        <span aria-hidden="true">·</span>
                        <span>{mapLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span>{rulesLabel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          Turn {session.turnNumber}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {session.rescuedCount}/{WIN_RESCUED} rescued
                        </span>
                        {session.lostCount > 0 && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-rose-300 tabular-nums">
                              {session.lostCount} lost
                            </span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeTime(session.updatedAtMs)}</span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      {isConfirmDelete ? (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleConfirmDelete(session.id)}
                            disabled={isBusy}
                            className="rounded-md bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-500 whitespace-nowrap"
                          >
                            Confirm Delete
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="rounded-md border border-slate-700 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-slate-800 whitespace-nowrap"
                          >
                            Cancel
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => void handleOpenSession(session)}
                            disabled={isBusy}
                            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 whitespace-nowrap ${
                              isFinished
                                ? 'border border-slate-600 bg-slate-800 text-slate-100 hover:border-slate-400 hover:bg-slate-700'
                                : 'bg-amber-500 text-slate-950 hover:bg-amber-400'
                            }`}
                          >
                            {isFinished ? (
                              <>
                                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                                {isBusy ? 'Opening…' : 'Review'}
                              </>
                            ) : (
                              <>
                                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                                {isBusy ? 'Loading…' : isCurrent ? 'Active' : 'Resume'}
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => beginRename(session)}
                            disabled={isBusy}
                            aria-label={`Rename ${session.title}`}
                            title="Rename session"
                            className="inline-flex items-center justify-center rounded-md border border-slate-700 p-1.5 text-slate-300 transition-colors hover:border-slate-500 hover:bg-slate-800 hover:text-slate-100"
                          >
                            <Edit3 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(null)
                              setConfirmDeleteId(session.id)
                            }}
                            disabled={isBusy}
                            aria-label={`Delete ${session.title}`}
                            title="Delete session"
                            className="inline-flex items-center justify-center rounded-md border border-slate-700 p-1.5 text-slate-400 transition-colors hover:border-red-400/60 hover:bg-red-500/15 hover:text-red-200"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        </>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
    </div>
  )

  if (variant === 'drawer') {
    return (
      <div
        className="fixed inset-0 z-50 flex justify-end bg-slate-950/70 backdrop-blur-[2px]"
        role="dialog"
        aria-modal="true"
        aria-label="Game sessions"
        onClick={onClose}
      >
        <div
          className="flex h-full w-full max-w-xl flex-col overflow-y-auto border-l border-slate-800 bg-slate-950 p-5 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {body}
        </div>
      </div>
    )
  }

  return (
    <section className="mt-10 border-t border-slate-800/90 pt-8" aria-label="Your saved sessions">
      {body}
    </section>
  )
}
