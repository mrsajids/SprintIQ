/* eslint-disable react-refresh/only-export-components */
// Dialog, Sheet, Popover, Tooltip and Dropdown menu, styled on Radix primitives.
import type { ReactNode } from 'react'
import { Dialog as D, DropdownMenu as M, Popover as P, Tooltip as T } from 'radix-ui'
import { Check, ChevronRight, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Kbd } from './primitives'

/* --------------------------------- Dialog --------------------------------- */
export const Dialog = D.Root
export const DialogTrigger = D.Trigger
export const DialogClose = D.Close

const overlayCls = 'fixed inset-0 z-50 bg-overlay backdrop-blur-[2px] data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out'

export function DialogContent({
  title, description, children, className, size = 'md', hideClose, onOpenAutoFocus, ...rest
}: {
  title?: ReactNode
  description?: ReactNode
  children: ReactNode
  className?: string
  size?: 'sm' | 'md' | 'lg' | 'xl'
  hideClose?: boolean
  onOpenAutoFocus?: (e: Event) => void
  'aria-describedby'?: string
}) {
  const w = { sm: 'max-w-sm', md: 'max-w-lg', lg: 'max-w-2xl', xl: 'max-w-4xl' }[size]
  return (
    <D.Portal>
      <D.Overlay className={overlayCls} />
      <D.Content
        onOpenAutoFocus={onOpenAutoFocus}
        className={cn(
          'fixed left-1/2 top-[10vh] z-50 flex max-h-[80vh] w-[calc(100vw-1.5rem)] -translate-x-1/2 flex-col overflow-hidden rounded-xl border border-line bg-raised shadow-app-xl outline-none',
          'data-[state=open]:animate-scale-in data-[state=closed]:animate-scale-out',
          w,
          className,
        )}
        {...(description ? {} : { 'aria-describedby': undefined })}
        {...rest}
      >
        {title ? (
          <div className="flex items-start justify-between gap-4 px-5 pt-4">
            <div>
              <D.Title className="text-[15px] font-semibold tracking-tight text-fg">{title}</D.Title>
              {description && <D.Description className="mt-1 text-[13px] text-fg-2">{description}</D.Description>}
            </div>
            {!hideClose && (
              <D.Close className="-mr-1.5 rounded-md p-1 text-fg-3 transition-colors hover:bg-subtle hover:text-fg" aria-label="Close">
                <X className="size-4" />
              </D.Close>
            )}
          </div>
        ) : (
          <D.Title className="sr-only">Dialog</D.Title>
        )}
        {children}
      </D.Content>
    </D.Portal>
  )
}

export function DialogFooter({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cn('flex items-center justify-end gap-2 border-t border-line bg-surface/60 px-5 py-3', className)}>{children}</div>
}

/* ---------------------------------- Sheet --------------------------------- */
export function SheetContent({ children, className, title = 'Navigation' }: { children: ReactNode; className?: string; title?: string }) {
  return (
    <D.Portal>
      <D.Overlay className={overlayCls} />
      <D.Content
        aria-describedby={undefined}
        className={cn(
          'fixed inset-y-0 left-0 z-50 flex w-[280px] max-w-[85vw] flex-col border-r border-line bg-surface shadow-app-xl outline-none',
          'data-[state=open]:animate-sheet-in data-[state=closed]:animate-sheet-out',
          className,
        )}
      >
        <D.Title className="sr-only">{title}</D.Title>
        {children}
      </D.Content>
    </D.Portal>
  )
}

/* --------------------------------- Tooltip -------------------------------- */
export const TooltipProvider = T.Provider

export function Tooltip({ content, shortcut, children, side = 'bottom', align = 'center', disabled }: {
  content: ReactNode
  shortcut?: string[]
  children: ReactNode
  side?: 'top' | 'bottom' | 'left' | 'right'
  align?: 'start' | 'center' | 'end'
  disabled?: boolean
}) {
  if (disabled) return <>{children}</>
  return (
    <T.Root>
      <T.Trigger asChild>{children}</T.Trigger>
      <T.Portal>
        <T.Content
          side={side}
          align={align}
          sideOffset={6}
          className="z-[60] flex items-center gap-2 rounded-md border border-white/5 bg-[#1b1b20] px-2 py-1 text-xs font-medium text-white shadow-app-lg data-[state=delayed-open]:animate-pop-in dark:bg-[#2a2a31]"
        >
          {content}
          {shortcut && (
            <span className="flex gap-0.5">
              {shortcut.map((k) => (
                <Kbd key={k} className="h-4 min-w-4 border-white/10 bg-white/10 text-[10px] text-white/70 shadow-none">{k}</Kbd>
              ))}
            </span>
          )}
        </T.Content>
      </T.Portal>
    </T.Root>
  )
}

/* --------------------------------- Popover -------------------------------- */
export const Popover = P.Root
export const PopoverTrigger = P.Trigger
export const PopoverClose = P.Close
export function PopoverContent({ className, align = 'start', sideOffset = 6, ...props }: P.PopoverContentProps) {
  return (
    <P.Portal>
      <P.Content
        align={align}
        sideOffset={sideOffset}
        className={cn(
          'z-50 origin-[var(--radix-popover-content-transform-origin)] rounded-lg border border-line bg-raised shadow-app-lg outline-none',
          'data-[state=open]:animate-pop-in data-[state=closed]:animate-fade-out',
          className,
        )}
        {...props}
      />
    </P.Portal>
  )
}

/* ------------------------------ Dropdown menu ----------------------------- */
export const Menu = M.Root
export const MenuTrigger = M.Trigger
export const MenuGroup = M.Group
export const MenuSub = M.Sub
export const MenuRadioGroup = M.RadioGroup

const menuContentCls =
  'z-50 min-w-[200px] origin-[var(--radix-dropdown-menu-content-transform-origin)] rounded-lg border border-line bg-raised p-1 shadow-app-lg outline-none ' +
  'data-[state=open]:animate-pop-in data-[state=closed]:animate-fade-out'
const menuItemCls =
  'relative flex h-8 cursor-default select-none items-center gap-2 rounded-md px-2 text-[13px] text-fg outline-none transition-colors ' +
  'data-[highlighted]:bg-subtle data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&>svg]:size-4 [&>svg]:shrink-0 [&>svg]:text-fg-3'

export function MenuContent({ className, align = 'start', sideOffset = 6, ...props }: M.DropdownMenuContentProps) {
  return (
    <M.Portal>
      <M.Content align={align} sideOffset={sideOffset} className={cn(menuContentCls, className)} {...props} />
    </M.Portal>
  )
}

export function MenuItem({ className, shortcut, danger, children, ...props }: M.DropdownMenuItemProps & { shortcut?: string; danger?: boolean }) {
  return (
    <M.Item className={cn(menuItemCls, danger && 'text-danger data-[highlighted]:bg-danger-soft [&>svg]:text-danger', className)} {...props}>
      {children}
      {shortcut && <span className="ml-auto pl-4 text-[11px] tracking-wide text-fg-3">{shortcut}</span>}
    </M.Item>
  )
}

export function MenuCheckboxItem({ className, children, ...props }: M.DropdownMenuCheckboxItemProps) {
  return (
    <M.CheckboxItem className={cn(menuItemCls, 'pr-7', className)} {...props}>
      {children}
      <M.ItemIndicator className="absolute right-2 text-primary">
        <Check className="size-3.5" />
      </M.ItemIndicator>
    </M.CheckboxItem>
  )
}

export function MenuRadioItem({ className, children, ...props }: M.DropdownMenuRadioItemProps) {
  return (
    <M.RadioItem className={cn(menuItemCls, 'pr-7', className)} {...props}>
      {children}
      <M.ItemIndicator className="absolute right-2 text-primary">
        <Check className="size-3.5" />
      </M.ItemIndicator>
    </M.RadioItem>
  )
}

export function MenuLabel({ className, ...props }: M.DropdownMenuLabelProps) {
  return <M.Label className={cn('px-2 pb-1 pt-1.5 text-[11px] font-medium uppercase tracking-wider text-fg-3', className)} {...props} />
}

export function MenuSeparator({ className }: { className?: string }) {
  return <M.Separator className={cn('-mx-1 my-1 h-px bg-line', className)} />
}

export function MenuSubTrigger({ className, children, ...props }: M.DropdownMenuSubTriggerProps) {
  return (
    <M.SubTrigger className={cn(menuItemCls, 'data-[state=open]:bg-subtle', className)} {...props}>
      {children}
      <ChevronRight className="ml-auto size-3.5 text-fg-3" />
    </M.SubTrigger>
  )
}

export function MenuSubContent({ className, ...props }: M.DropdownMenuSubContentProps) {
  return (
    <M.Portal>
      <M.SubContent sideOffset={6} className={cn(menuContentCls, className)} {...props} />
    </M.Portal>
  )
}
