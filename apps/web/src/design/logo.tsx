// Adapted from apps/web/src/components/common/SprintIQLogo.tsx (copied, not imported).
import { cn } from '@/lib/utils'

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        'relative inline-flex size-7 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-indigo-500 via-primary to-violet-600 text-white shadow-app-md shadow-primary/25',
        className,
      )}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="size-[62%]">
        <path d="M13 2L3 14h9l-1 8 10-12h-9l1-8z" fill="currentColor" fillOpacity="0.25" />
        <circle cx="18" cy="6" r="2" fill="white" stroke="none" />
      </svg>
      <span className="absolute inset-0 rounded-lg bg-white/10 ring-1 ring-inset ring-white/20" />
    </span>
  )
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-2', className)}>
      <LogoMark />
      <span className="text-[15px] font-semibold tracking-tight text-fg">
        Sprint<span className="font-extrabold text-primary">IQ</span>
      </span>
    </span>
  )
}
