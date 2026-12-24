import { Flame, HelpCircle, Zap } from 'lucide-react'
import { AvatarImg } from './AvatarPicker'

export type PhaseAnnouncement =
  | {
      id: string
      kind: 'turn'
      playerName: string
      avatar: string
      roleLabel?: string | null
      turnNumber: number
      ap: number
    }
  | {
      id: string
      kind: 'fire'
      turnNumber: number
      actorName?: string | null
      hasExplosion: boolean
      eventCount: number
    }
  | {
      id: string
      kind: 'poi'
      subtitle: string
      spawnedCount: number
    }

interface PhaseAnnouncementOverlayProps {
  announcement: PhaseAnnouncement | null
  onSkip: () => void
}

export default function PhaseAnnouncementOverlay({
  announcement,
  onSkip,
}: PhaseAnnouncementOverlayProps) {
  if (!announcement) return null

  const isExplosiveFire = announcement.kind === 'fire' && announcement.hasExplosion

  const containerClass =
    announcement.kind === 'turn'
      ? 'border-amber-400/80 bg-slate-950/92 shadow-[0_18px_48px_rgba(245,158,11,0.22)]'
      : announcement.kind === 'poi'
        ? 'border-cyan-400/80 bg-slate-950/92 shadow-[0_18px_48px_rgba(34,211,238,0.22)]'
        : isExplosiveFire
          ? 'border-red-400/85 bg-slate-950/94 shadow-[0_18px_52px_rgba(239,68,68,0.3)]'
          : 'border-orange-400/80 bg-slate-950/92 shadow-[0_18px_48px_rgba(249,115,22,0.24)]'

  const eyebrowClass =
    announcement.kind === 'turn'
      ? 'text-amber-300'
      : announcement.kind === 'poi'
        ? 'text-cyan-300'
        : isExplosiveFire
          ? 'text-red-300'
          : 'text-orange-300'

  const title =
    announcement.kind === 'turn'
      ? `${announcement.playerName}'s Turn`
      : announcement.kind === 'fire'
        ? 'Fire Phase'
        : 'POI Phase'

  const eyebrow =
    announcement.kind === 'turn'
      ? `Turn ${announcement.turnNumber}`
      : announcement.kind === 'fire'
        ? `End of Turn ${announcement.turnNumber}`
        : 'Replenish Phase'

  const subtitle =
    announcement.kind === 'turn'
      ? [
          announcement.roleLabel ?? null,
          `${announcement.ap} AP ready`,
        ]
          .filter(Boolean)
          .join(' · ')
      : announcement.kind === 'fire'
        ? announcement.actorName
          ? `After ${announcement.actorName} · ${
              announcement.hasExplosion
                ? 'Explosion triggered'
                : announcement.eventCount > 0
                  ? `${announcement.eventCount} hazard event${announcement.eventCount === 1 ? '' : 's'}`
                  : 'Checking fire spread'
            }`
          : announcement.hasExplosion
            ? 'Explosion triggered'
            : announcement.eventCount > 0
              ? `${announcement.eventCount} hazard event${announcement.eventCount === 1 ? '' : 's'}`
              : 'Checking fire spread'
        : announcement.subtitle

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center px-4"
    >
      <button
        key={announcement.id}
        type="button"
        onClick={onSkip}
        className={`animate-phase-banner pointer-events-auto flex w-full max-w-sm cursor-pointer flex-col items-center gap-2 rounded-xl border-2 px-6 py-4 text-center backdrop-blur-sm transition-transform hover:scale-[1.01] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-300 ${containerClass}`}
      >
        <div className="flex items-center gap-2.5">
          {announcement.kind === 'turn' ? (
            <AvatarImg
              src={announcement.avatar}
              alt={announcement.playerName}
              showRim={false}
              className="h-10 w-10 border-2 border-amber-400 ring-2 ring-amber-400/35"
            />
          ) : announcement.kind === 'poi' ? (
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-cyan-400/70 bg-cyan-500/20 text-cyan-200">
              <HelpCircle className="h-5 w-5" aria-hidden="true" />
            </span>
          ) : isExplosiveFire ? (
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-red-400/75 bg-red-500/25 text-red-200">
              <Zap className="h-5 w-5" aria-hidden="true" />
            </span>
          ) : (
            <span className="flex h-10 w-10 items-center justify-center rounded-full border border-orange-400/70 bg-orange-500/20 text-orange-200">
              <Flame className="h-5 w-5" aria-hidden="true" />
            </span>
          )}

          <div className="text-left">
            <p className={`font-mono text-[10px] font-bold uppercase tracking-[0.14em] tabular-nums ${eyebrowClass}`}>
              {eyebrow}
            </p>
            <h3 className="font-display text-2xl font-bold uppercase leading-none tracking-wide text-slate-50 sm:text-3xl">
              {title}
            </h3>
          </div>
        </div>

        <p className="font-mono text-xs font-medium text-slate-200 tabular-nums">
          {subtitle}
        </p>

        <span className="text-[10px] font-medium uppercase tracking-wider text-slate-400">
          Click to skip
        </span>
      </button>
    </div>
  )
}
