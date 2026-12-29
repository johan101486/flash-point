export type ApPipsTone =
  | 'amber'
  | 'amberMuted'
  | 'cyan'
  | 'cyanMuted'
  | 'emerald'
  | 'emeraldMuted'
  | 'violet'
  | 'violetMuted'
  | 'dark'

interface ApPipsProps {
  /** Number of filled pips (remaining AP or action cost). */
  filled: number
  /** Total pips to display (pass >= filled to include hollow spent dots). */
  total?: number
  /** Visual style for filled pips. */
  tone?: ApPipsTone
  /** Dot size preset. */
  size?: 'xs' | 'sm'
  /** Accessible label & hover tooltip. */
  label: string
  /** Optional className for layout wrapping. */
  className?: string
}

const FILLED_CLASSES: Record<ApPipsTone, string> = {
  amber: 'bg-[#F59E0B] shadow-[0_0_6px_rgba(245,158,11,0.35)]',
  amberMuted: 'bg-[#F59E0B]/85',
  cyan: 'bg-[#22D3EE] shadow-[0_0_6px_rgba(34,211,238,0.4)]',
  cyanMuted: 'bg-[#22D3EE]/80',
  emerald: 'bg-[#34D399] shadow-[0_0_6px_rgba(52,211,153,0.4)]',
  emeraldMuted: 'bg-[#34D399]/80',
  violet: 'bg-[#A78BFA] shadow-[0_0_6px_rgba(167,139,250,0.4)]',
  violetMuted: 'bg-[#A78BFA]/80',
  dark: 'bg-[#0E1116] ring-1 ring-[#0E1116]/25',
}

const EMPTY_CLASSES: Record<ApPipsTone, string> = {
  amber: 'border border-slate-400/75 bg-[#0F1319]',
  amberMuted: 'border border-slate-400/60 bg-[#0F1319]',
  cyan: 'border border-cyan-300/65 bg-[#0F1319]',
  cyanMuted: 'border border-cyan-400/55 bg-[#0F1319]',
  emerald: 'border border-emerald-300/65 bg-[#0F1319]',
  emeraldMuted: 'border border-emerald-400/55 bg-[#0F1319]',
  violet: 'border border-violet-300/65 bg-[#0F1319]',
  violetMuted: 'border border-violet-400/55 bg-[#0F1319]',
  dark: 'border border-[#0E1116]/60 bg-transparent',
}

const SHAPE_CLASSES: Record<ApPipsTone, string> = {
  amber: 'rounded-full',
  amberMuted: 'rounded-full',
  cyan: 'rounded-[1px] rotate-45 scale-[0.86]',
  cyanMuted: 'rounded-[1px] rotate-45 scale-[0.86]',
  emerald: 'rounded-[2px]',
  emeraldMuted: 'rounded-[2px]',
  violet: 'rounded-sm scale-x-110',
  violetMuted: 'rounded-sm scale-x-110',
  dark: 'rounded-full',
}

export default function ApPips({
  filled,
  total,
  tone = 'amber',
  size = 'sm',
  label,
  className = '',
}: ApPipsProps) {
  const safeFilled = Math.max(0, Math.round(filled))
  const safeTotal = Math.max(safeFilled, Math.round(total ?? safeFilled))

  const dotSize = size === 'xs' ? 'h-1.5 w-1.5' : 'h-2 w-2'
  const filledClass = FILLED_CLASSES[tone]
  const emptyClass = EMPTY_CLASSES[tone]
  const shapeClass = SHAPE_CLASSES[tone]

  return (
    <span
      role="img"
      aria-label={label}
      title={label}
      className={`inline-flex items-center gap-[3px] ${className}`}
    >
      {Array.from({ length: safeTotal }, (_, i) => (
        <span
          key={i}
          aria-hidden="true"
          className={`shrink-0 ${shapeClass} ${dotSize} ${i < safeFilled ? filledClass : emptyClass}`}
        />
      ))}
    </span>
  )
}
