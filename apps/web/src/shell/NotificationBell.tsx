import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { Bell, CheckCheck, IterationCw } from 'lucide-react'
import { cn, timeAgo } from '@/lib/utils'
import { useNotificationActions, useNotifications, useUnreadCount, type AppNotification } from '@/features/notifications'
import { Avatar, Button, Popover, PopoverContent, PopoverTrigger, Skeleton, StatusIcon, Tabs, TabsList, TabsTrigger, Tooltip } from '@/design/ui'
import { useShell } from './shell-context'

function sentence(n: AppNotification): ReactNode {
  const who = <span className="font-medium text-fg">{n.actor.name}</span>
  switch (n.type) {
    case 'ASSIGNED': return <>{who} assigned you</>
    case 'MENTION': return <>{who} mentioned you</>
    case 'COMMENT': return <>{who} commented</>
    case 'STATUS_CHANGED':
      return <>{who} moved it to {n.status ? <span className="inline-flex items-center gap-1 font-medium text-fg"><StatusIcon category={n.status.category} color={n.status.color} />{n.status.name}</span> : 'another status'}</>
    case 'SPRINT':
      return <>{who} {n.action === 'SPRINT_STARTED' ? 'started' : 'completed'} <span className="font-medium text-fg">{n.sprint?.name}</span></>
  }
}

function Item({ n, onOpen }: { n: AppNotification; onOpen: (n: AppNotification) => void }) {
  return (
    <li>
      <button onClick={() => onOpen(n)} className={cn('flex w-full gap-3 px-3 py-2.5 text-left transition-colors hover:bg-subtle/70', !n.readAt && 'bg-primary-soft/40')}>
        <span className="relative shrink-0">
          {n.type === 'SPRINT' ? <span className="flex size-7 items-center justify-center rounded-full bg-subtle text-fg-2"><IterationCw className="size-3.5" /></span>
            : <Avatar member={n.actor} size="lg" className="size-7" />}
        </span>
        <span className="min-w-0 flex-1 text-[12.5px] text-fg-2">
          <span className="block">{sentence(n)}</span>
          {n.issue && (
            <span className="mt-0.5 block truncate text-fg"><span className="font-mono text-[11px] text-fg-3">{n.issue.key}</span> {n.issue.title}</span>
          )}
          {n.excerpt && <span className="mt-1 line-clamp-2 block rounded-md bg-subtle px-2 py-1 text-fg-2">{n.excerpt}</span>}
          <span className="mt-0.5 block text-[11px] text-fg-3">{n.project?.key && `${n.project.key} · `}{timeAgo(n.createdAt)}</span>
        </span>
        {!n.readAt && <span className="mt-2 size-2 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
      </button>
    </li>
  )
}

/** Top-bar bell: unread badge (polled) and a popover list; opening an item marks it read. */
export function NotificationBell() {
  const { workspace, openIssue } = useShell()
  const ws = workspace?.id
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [tab, setTab] = useState<'all' | 'unread'>('all')
  const unread = useUnreadCount(ws).data ?? 0
  const list = useNotifications(ws, tab === 'unread', open)
  const { read, readAll } = useNotificationActions(ws)
  const items = list.data?.pages.flatMap((p) => p.items) ?? []

  const go = (n: AppNotification) => {
    if (!n.readAt) read.mutate(n.id)
    if (n.issue) openIssue(n.issue.key)
    else if (n.project) navigate(`/p/${n.project.key}/sprints`)
    else return
    setOpen(false)
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip content="Notifications">
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'} className="relative">
            <Bell />
            {unread > 0 && (
              <span className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[9.5px] font-semibold text-white tabular">
                {unread > 99 ? '99+' : unread}
              </span>
            )}
          </Button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent align="end" className="w-[380px] p-0">
        <div className="flex items-center gap-2 border-b border-line px-3 py-2">
          <span className="text-[13px] font-semibold">Notifications</span>
          <Tabs value={tab} onValueChange={(v) => setTab(v as 'all' | 'unread')} className="ml-2">
            <TabsList className="h-7">
              <TabsTrigger value="all">All</TabsTrigger>
              <TabsTrigger value="unread">Unread{unread > 0 && ` (${unread})`}</TabsTrigger>
            </TabsList>
          </Tabs>
          <Tooltip content="Mark all as read">
            <Button variant="ghost" size="icon-xs" className="ml-auto" aria-label="Mark all as read" disabled={!unread || readAll.isPending} onClick={() => readAll.mutate()}>
              <CheckCheck />
            </Button>
          </Tooltip>
        </div>
        <div className="max-h-[440px] overflow-y-auto">
          {list.isLoading ? (
            <div className="space-y-2 p-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-12" />)}</div>
          ) : !items.length ? (
            <div className="px-6 py-10 text-center text-[13px] text-fg-3">
              <Bell className="mx-auto mb-2 size-5" />
              {tab === 'unread' ? "You're all caught up." : 'Nothing yet. Assignments, mentions, comments and status changes on your issues show up here.'}
            </div>
          ) : (
            <ul className="divide-y divide-line">{items.map((n) => <Item key={n.id} n={n} onOpen={go} />)}</ul>
          )}
          {list.hasNextPage && (
            <div className="border-t border-line p-2 text-center">
              <Button variant="ghost" size="xs" onClick={() => list.fetchNextPage()} disabled={list.isFetchingNextPage}>Load more</Button>
            </div>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
