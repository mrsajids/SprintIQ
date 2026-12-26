/* eslint-disable react-refresh/only-export-components */
import { forwardRef, type HTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react'
import { Switch as SwitchPrimitive, Tabs as TabsPrimitive } from 'radix-ui'
import { cva, type VariantProps } from 'class-variance-authority'
import { cn } from '@/lib/utils'

/* ---------------------------------- Badge --------------------------------- */
export const badgeVariants = cva(
  'inline-flex h-5 shrink-0 items-center gap-1 whitespace-nowrap rounded-[5px] px-1.5 text-[11px] font-medium leading-none [&_svg]:size-3',
  {
    variants: {
      tone: {
        neutral: 'bg-subtle text-fg-2 ring-1 ring-inset ring-line',
        primary: 'bg-primary-soft text-primary',
        success: 'bg-success-soft text-success',
        warning: 'bg-warning-soft text-warning',
        danger: 'bg-danger-soft text-danger',
        info: 'bg-info-soft text-info',
        outline: 'text-fg-2 ring-1 ring-inset ring-line',
      },
    },
    defaultVariants: { tone: 'neutral' },
  },
)
export function Badge({ className, tone, dot, children, ...props }: HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants> & { dot?: string }) {
  return (
    <span className={cn(badgeVariants({ tone }), className)} {...props}>
      {dot && <span className="size-1.5 rounded-full" style={{ background: dot }} />}
      {children}
    </span>
  )
}

/* ----------------------------------- Kbd ---------------------------------- */
export function Kbd({ className, ...props }: HTMLAttributes<HTMLElement>) {
  return (
    <kbd
      className={cn(
        'inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-[4px] border border-line bg-surface px-1 font-sans text-[10.5px] font-medium text-fg-3 shadow-[0_1px_0_var(--line)]',
        className,
      )}
      {...props}
    />
  )
}

/* ---------------------------------- Card ---------------------------------- */
export function Card({ className, interactive, ...props }: HTMLAttributes<HTMLDivElement> & { interactive?: boolean }) {
  return (
    <div
      className={cn(
        'rounded-xl border border-line bg-surface shadow-app-xs',
        interactive && 'transition-[box-shadow,border-color,transform] duration-200 hover:-translate-y-px hover:border-line-strong hover:shadow-app-md',
        className,
      )}
      {...props}
    />
  )
}
export function CardHeader({ className, title, description, actions, ...props }: Omit<HTMLAttributes<HTMLDivElement>, 'title'> & { title?: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <div className={cn('flex items-start justify-between gap-3 px-4 pt-4', className)} {...props}>
      <div className="min-w-0">
        {title && <h3 className="text-[13px] font-semibold text-fg">{title}</h3>}
        {description && <p className="mt-0.5 text-xs text-fg-3">{description}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </div>
  )
}
export function CardBody({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('p-4', className)} {...props} />
}

/* --------------------------------- Inputs --------------------------------- */
const fieldBase =
  'w-full rounded-md border border-line bg-surface text-[13px] text-fg placeholder:text-fg-3 shadow-app-xs transition-[border-color,box-shadow] duration-150 ' +
  'hover:border-line-strong focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/15 disabled:opacity-50'

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement> & { icon?: ReactNode }>(function Input(
  { className, icon, ...props },
  ref,
) {
  if (!icon) return <input ref={ref} className={cn(fieldBase, 'h-8 px-2.5', className)} {...props} />
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-fg-3 [&_svg]:size-4">{icon}</span>
      <input ref={ref} className={cn(fieldBase, 'h-8 pl-8 pr-2.5', className)} {...props} />
    </div>
  )
})

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...props }, ref) {
  return <textarea ref={ref} className={cn(fieldBase, 'min-h-20 resize-y px-2.5 py-2 leading-relaxed', className)} {...props} />
})

export function Label({ className, ...props }: HTMLAttributes<HTMLLabelElement> & { htmlFor?: string }) {
  return <label className={cn('text-xs font-medium text-fg-2', className)} {...props} />
}

export function Field({ label, hint, children, htmlFor }: { label: string; hint?: string; children: ReactNode; htmlFor?: string }) {
  return (
    <div className="grid gap-1.5">
      <Label htmlFor={htmlFor}>{label}</Label>
      {children}
      {hint && <p className="text-[11.5px] text-fg-3">{hint}</p>}
    </div>
  )
}

/* ------------------------------- Separators ------------------------------- */
export function Separator({ className, vertical }: { className?: string; vertical?: boolean }) {
  return <div role="separator" className={cn('shrink-0 bg-line', vertical ? 'h-full w-px' : 'h-px w-full', className)} />
}

/* -------------------------------- Feedback -------------------------------- */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn('skeleton rounded-md', className)} />
}

export function Progress({ value, className, color, size = 'md' }: { value: number; className?: string; color?: string; size?: 'sm' | 'md' }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100)
  return (
    <div
      role="progressbar"
      aria-valuenow={pct}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn('w-full overflow-hidden rounded-full bg-muted', size === 'sm' ? 'h-1' : 'h-1.5', className)}
    >
      <div className="h-full rounded-full transition-[width] duration-700 ease-out-expo" style={{ width: `${pct}%`, background: color ?? 'var(--primary)' }} />
    </div>
  )
}

export function Spinner({ className }: { className?: string }) {
  return <span className={cn('inline-block size-4 animate-spin rounded-full border-2 border-current border-r-transparent', className)} />
}

export function EmptyState({ icon, title, description, action, className }: { icon?: ReactNode; title: string; description?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn('flex flex-col items-center justify-center px-6 py-14 text-center', className)}>
      {icon && (
        <div className="mb-4 flex size-11 items-center justify-center rounded-xl border border-line bg-surface text-fg-3 shadow-app-sm [&_svg]:size-5">{icon}</div>
      )}
      <h3 className="text-sm font-semibold text-fg">{title}</h3>
      {description && <p className="mt-1 max-w-sm text-[13px] text-fg-2">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

/* --------------------------------- Switch --------------------------------- */
export function Switch({ className, ...props }: SwitchPrimitive.SwitchProps) {
  return (
    <SwitchPrimitive.Root
      className={cn(
        'peer inline-flex h-[18px] w-8 shrink-0 items-center rounded-full border border-transparent bg-muted p-px transition-colors duration-200',
        'data-[state=checked]:bg-primary focus-visible:outline-2 disabled:opacity-50',
        className,
      )}
      {...props}
    >
      <SwitchPrimitive.Thumb className="block size-3.5 rounded-full bg-white shadow-app-sm transition-transform duration-200 ease-spring data-[state=checked]:translate-x-3.5" />
    </SwitchPrimitive.Root>
  )
}

/* ---------------------------------- Tabs ---------------------------------- */
export const Tabs = TabsPrimitive.Root
export function TabsList({ className, variant = 'segmented', ...props }: TabsPrimitive.TabsListProps & { variant?: 'segmented' | 'underline' }) {
  return (
    <TabsPrimitive.List
      data-variant={variant}
      className={cn(
        'group/tabs inline-flex items-center',
        variant === 'segmented' ? 'h-8 gap-0.5 rounded-lg bg-subtle p-0.5 ring-1 ring-inset ring-line' : 'h-9 gap-4 border-b border-line',
        className,
      )}
      {...props}
    />
  )
}
export function TabsTrigger({ className, ...props }: TabsPrimitive.TabsTriggerProps) {
  return (
    <TabsPrimitive.Trigger
      className={cn(
        'inline-flex items-center gap-1.5 whitespace-nowrap text-[13px] font-medium text-fg-2 transition-all duration-150 hover:text-fg [&_svg]:size-3.5',
        'group-data-[variant=segmented]/tabs:h-full group-data-[variant=segmented]/tabs:rounded-md group-data-[variant=segmented]/tabs:px-2.5',
        'group-data-[variant=segmented]/tabs:data-[state=active]:bg-surface group-data-[variant=segmented]/tabs:data-[state=active]:text-fg group-data-[variant=segmented]/tabs:data-[state=active]:shadow-app-sm',
        'group-data-[variant=underline]/tabs:relative group-data-[variant=underline]/tabs:h-full group-data-[variant=underline]/tabs:data-[state=active]:text-fg',
        'group-data-[variant=underline]/tabs:after:absolute group-data-[variant=underline]/tabs:after:inset-x-0 group-data-[variant=underline]/tabs:after:-bottom-px group-data-[variant=underline]/tabs:after:h-0.5 group-data-[variant=underline]/tabs:after:rounded-full group-data-[variant=underline]/tabs:data-[state=active]:after:bg-primary',
        className,
      )}
      {...props}
    />
  )
}
export function TabsContent({ className, ...props }: TabsPrimitive.TabsContentProps) {
  return <TabsPrimitive.Content className={cn('animate-fade-in outline-none', className)} {...props} />
}
