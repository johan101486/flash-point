import { Flame } from 'lucide-react'

export default function BrandWordmark() {
  return (
    <span className="inline-flex shrink-0 items-center gap-2 whitespace-nowrap">
      <Flame
        className="h-6 w-6 shrink-0 fill-[#F59E0B]/25 text-[#F59E0B] transition-colors group-hover:text-amber-300"
        aria-hidden="true"
      />
      <span className="flex flex-col leading-none">
        <span className="font-display text-[20px] font-bold uppercase leading-[0.88] tracking-[0.06em] text-[#F59E0B] transition-colors group-hover:text-amber-300">
          Flash Point
        </span>
        <span className="mt-[2px] font-display text-[10px] font-semibold uppercase leading-none tracking-[0.26em] text-slate-400 transition-colors group-hover:text-slate-300">
          Fire Rescue
        </span>
      </span>
    </span>
  )
}
