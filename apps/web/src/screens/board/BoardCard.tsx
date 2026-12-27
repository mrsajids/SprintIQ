import { forwardRef, type HTMLAttributes } from 'react'
import { CalendarClock, CheckCircle2, Layers, ListChecks, MessageSquare } from 'lucide-react'
import { cn, daysUntil } from '@/lib/utils'
import type { Issue } from '@/features/issues'
import { Avatar, IssueTypeIcon, PriorityIcon } from '@/design/ui'
import { LabelChip } from '../common'

/** One board card. Presentational: drag wiring and click handling come from the caller. */
export const BoardCard = forwardRef<HTMLDivElement, HTMLAttributes<HTMLDivElement> & { issue: Issue; dragging?: boolean; overlay?: boolean }>(
  function BoardCard({ issue, dragging, overlay, className, ...rest }, ref) {
    const done = issue.statusCategory === 'DONE'
    const urgent = issue.priority?.icon === 'alert-octagon'
    const daysLeft = daysUntil(issue.dueDate)
    const dueSoon = !done && daysLeft !== null && daysLeft <= 3

    return (
      <div
        ref={ref}
        {...rest}
        className={cn(
          'group relative cursor-grab touch-manipulation select-none rounded-[10px] border border-line bg-surface p-3 text-left shadow-app-xs outline-none transition-[box-shadow,border-color,opacity] duration-200',
          'hover:border-line-strong hover:shadow-app-md focus-visible:ring-2 focus-visible:ring-primary/50',
          dragging && 'opacity-40',
          overlay && 'rotate-[1.5deg] cursor-grabbing shadow-app-xl ring-1 ring-primary/30',
          urgent && !done && 'before:absolute before:inset-y-2.5 before:left-0 before:w-[3px] before:rounded-r-full before:bg-prio-urgent',
          className,
        )}
      >
        <div className="flex items-center gap-1.5">
          <IssueTypeIcon type={issue.type} size={14} />
          <span className="font-mono text-[11px] text-fg-3">{issue.key}</span>
          {done && <span className="ml-1 inline-flex items-center gap-0.5 text-[11px] font-medium text-success"><CheckCircle2 className="size-3" />Done</span>}
          <span className="ml-auto"><Avatar member={issue.assignee} size="md" tooltip={!overlay} /></span>
        </div>

        <p className={cn('mt-2 line-clamp-2 text-[13.5px] font-medium leading-snug text-fg', done && 'text-fg-2')}>{issue.title}</p>

        {(issue.epic || issue.labels.length > 0) && (
          <div className="mt-2.5 flex flex-wrap items-center gap-1">
            {issue.epic && (
              <span className="inline-flex h-5 max-w-full items-center gap-1 rounded-[5px] bg-[color-mix(in_oklab,var(--type-epic)_12%,transparent)] px-1.5 text-[11px] font-medium text-type-epic">
                <Layers className="size-2.5 shrink-0" /><span className="truncate">{issue.epic.title}</span>
              </span>
            )}
            {issue.labels.map((l) => <LabelChip key={l.id} label={l} />)}
          </div>
        )}

        <div className="mt-3 flex items-center gap-2.5 border-t border-line/70 pt-2.5 text-[11.5px] text-fg-3">
          <span className="flex" title={issue.priority ? `${issue.priority.name} priority` : 'No priority'}><PriorityIcon priority={issue.priority} /></span>
          {issue.subtaskCount > 0 && <span className="flex items-center gap-1 tabular" title="Subtasks"><ListChecks className="size-3.5" />{issue.subtaskCount}</span>}
          {issue.commentCount > 0 && <span className="flex items-center gap-1 tabular" title="Comments"><MessageSquare className="size-3.5" />{issue.commentCount}</span>}
          {dueSoon && (
            <span className={cn('flex items-center gap-1 font-medium', daysLeft! < 0 ? 'text-danger' : 'text-warning')}>
              <CalendarClock className="size-3.5" />{daysLeft! < 0 ? 'Overdue' : daysLeft === 0 ? 'Today' : `${daysLeft}d`}
            </span>
          )}
          <span className="ml-auto inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-subtle px-1.5 text-[11px] font-semibold text-fg-2 tabular" title="Estimate">
            {issue.estimate ?? '–'}
          </span>
        </div>
      </div>
    )
  },
)
