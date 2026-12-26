import { useEffect, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Dialog as D } from 'radix-ui'
import {
  Bell, Check, ChevronDown, ChevronsUpDown, FlaskConical, Menu as MenuIcon, Moon, PanelLeftClose, PanelLeft, Plus, Search, Sun, Monitor, LogOut, RotateCcw,
} from 'lucide-react'
import { toast } from 'sonner'
import { cn, modKey, timeAgo } from '@/lib/utils'
import { useStore } from '@/store/store'
import { useUi } from '@/store/ui'
import { useTheme } from './theme'
import { MAIN_NAV, PROJECT_NAV, WORKSPACE_NAV, resolveTo, type NavEntry } from './nav'
import { Logo, LogoMark } from '@/design/logo'
import {
  Avatar, Button, Kbd, Menu, MenuContent, MenuItem, MenuLabel, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuSub, MenuSubContent, MenuSubTrigger,
  MenuTrigger, Popover, PopoverContent, PopoverTrigger, ProjectIcon, SheetContent, Tooltip,
} from '@/design/ui'
import { NewIssueDialog } from './NewIssueDialog'
import { IssueDetail } from './IssueDetail'

/* -------------------------------- Sidebar -------------------------------- */

function NavItem({ entry, projectKey, collapsed, onNavigate }: { entry: NavEntry; projectKey: string; collapsed: boolean; onNavigate?: () => void }) {
  const Icon = entry.icon
  const link = (
    <NavLink
      to={resolveTo(entry, projectKey)}
      onClick={onNavigate}
      className={({ isActive }) =>
        cn(
          'group relative flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] font-medium text-fg-2 transition-colors duration-150 hover:bg-subtle hover:text-fg',
          collapsed && 'justify-center px-0',
          isActive && 'bg-subtle text-fg before:absolute before:-left-2 before:top-1.5 before:bottom-1.5 before:w-[3px] before:rounded-r-full before:bg-primary',
        )
      }
    >
      {({ isActive }) => (
        <>
          <Icon className={cn('size-4 shrink-0 transition-colors', isActive ? 'text-primary' : 'text-fg-3 group-hover:text-fg-2')} />
          {!collapsed && <span className="truncate">{entry.label}</span>}
        </>
      )}
    </NavLink>
  )
  return collapsed ? <Tooltip content={entry.label} side="right">{link}</Tooltip> : link
}

function SectionLabel({ children, collapsed }: { children: ReactNode; collapsed: boolean }) {
  if (collapsed) return <div className="mx-auto my-2 h-px w-5 bg-line" />
  return <div className="px-2 pb-1 pt-4 text-[11px] font-medium uppercase tracking-wider text-fg-3">{children}</div>
}

function SidebarContent({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const { db, lk } = useStore()
  const ui = useUi()
  const navigate = useNavigate()
  const ws = db.workspaces.find((w) => w.id === db.workspaceId)!
  const current = lk.projectByKey.get(ui.currentProjectKey) ?? db.projects[0]
  const favorites = db.projects.filter((p) => p.favorite)

  return (
    <div className="flex h-full flex-col">
      {/* Workspace switcher */}
      <div className={cn('flex h-12 shrink-0 items-center', collapsed ? 'justify-center' : 'px-2')}>
        <Menu>
          <MenuTrigger asChild>
            <button className={cn('flex items-center gap-2 rounded-md p-1 text-left transition-colors hover:bg-subtle data-[state=open]:bg-subtle', !collapsed && 'w-full')}>
              <LogoMark className="size-6 rounded-md" />
              {!collapsed && (
                <>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-fg">{ws.name}</span>
                  </span>
                  <ChevronsUpDown className="size-3.5 text-fg-3" />
                </>
              )}
            </button>
          </MenuTrigger>
          <MenuContent className="w-60">
            <MenuLabel>Workspaces</MenuLabel>
            {db.workspaces.map((w) => (
              <MenuItem key={w.id} onSelect={() => w.id !== ws.id && toast('Workspace switching is not part of this prototype')}>
                <span className="flex size-5 items-center justify-center rounded-[5px] text-[10px] font-bold text-white" style={{ background: w.color }}>{w.name[0]}</span>
                <span className="flex-1">{w.name}</span>
                <span className="text-[11px] text-fg-3">{w.plan}</span>
                {w.id === ws.id && <Check className="size-3.5 !text-primary" />}
              </MenuItem>
            ))}
            <MenuSeparator />
            <MenuItem onSelect={() => toast('Create workspace — mock only')}><Plus />Create workspace</MenuItem>
          </MenuContent>
        </Menu>
      </div>

      {/* Search */}
      <div className={cn('shrink-0 pb-1', collapsed ? 'flex justify-center' : 'px-2')}>
        {collapsed ? (
          <Tooltip content="Search" side="right"><Button variant="ghost" size="icon-sm" aria-label="Search"><Search /></Button></Tooltip>
        ) : (
          <button className="flex h-8 w-full items-center gap-2 rounded-md border border-line bg-canvas px-2 text-[13px] text-fg-3 transition-colors hover:border-line-strong hover:text-fg-2">
            <Search className="size-3.5" />
            <span className="flex-1 text-left">Search…</span>
            <Kbd>{modKey}</Kbd><Kbd>K</Kbd>
          </button>
        )}
      </div>

      <nav className={cn('flex-1 overflow-y-auto overflow-x-hidden pb-3', collapsed ? 'px-1.5' : 'px-2')}>
        <div className="space-y-px pt-2">
          {MAIN_NAV.map((e) => <NavItem key={e.id} entry={e} projectKey={current.key} collapsed={collapsed} onNavigate={onNavigate} />)}
        </div>

        {/* Current project */}
        {collapsed ? (
          <SectionLabel collapsed>Project</SectionLabel>
        ) : (
          <div className="pb-1 pt-4">
            <Menu>
              <MenuTrigger asChild>
                <button className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left transition-colors hover:bg-subtle data-[state=open]:bg-subtle">
                  <ProjectIcon icon={current.icon} color={current.color} size="sm" />
                  <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-fg">{current.name}</span>
                  <ChevronDown className="size-3.5 text-fg-3" />
                </button>
              </MenuTrigger>
              <MenuContent className="w-60">
                <MenuLabel>Switch project</MenuLabel>
                {db.projects.map((p) => (
                  <MenuItem
                    key={p.id}
                    onSelect={() => {
                      ui.setCurrentProjectKey(p.key)
                      navigate(`/p/${p.key}/board`)
                      onNavigate?.()
                    }}
                  >
                    <ProjectIcon icon={p.icon} color={p.color} size="xs" />
                    <span className="flex-1 truncate">{p.name}</span>
                    <span className="font-mono text-[11px] text-fg-3">{p.key}</span>
                  </MenuItem>
                ))}
              </MenuContent>
            </Menu>
          </div>
        )}
        <div className={cn('space-y-px', !collapsed && 'ml-2.5 border-l border-line pl-2')}>
          {PROJECT_NAV.map((e) => <NavItem key={e.id} entry={e} projectKey={current.key} collapsed={collapsed} onNavigate={onNavigate} />)}
        </div>

        <SectionLabel collapsed={collapsed}>Workspace</SectionLabel>
        <div className="space-y-px">
          {WORKSPACE_NAV.map((e) => <NavItem key={e.id} entry={e} projectKey={current.key} collapsed={collapsed} onNavigate={onNavigate} />)}
        </div>

        {!collapsed && (
          <>
            <SectionLabel collapsed={false}>Favorites</SectionLabel>
            <div className="space-y-px">
              {favorites.map((p) => (
                <Link
                  key={p.id}
                  to={`/p/${p.key}/board`}
                  onClick={() => { ui.setCurrentProjectKey(p.key); onNavigate?.() }}
                  className="flex h-8 items-center gap-2.5 rounded-md px-2 text-[13px] text-fg-2 transition-colors hover:bg-subtle hover:text-fg"
                >
                  <ProjectIcon icon={p.icon} color={p.color} size="xs" />
                  <span className="truncate">{p.name}</span>
                </Link>
              ))}
            </div>
          </>
        )}
      </nav>

      {/* Footer */}
      <div className={cn('shrink-0 border-t border-line p-2', collapsed && 'flex flex-col items-center gap-1')}>
        {!collapsed && (
          <div className="mb-2 flex items-center gap-2 rounded-lg bg-primary-soft px-2.5 py-2 text-[11.5px] leading-snug text-primary">
            <FlaskConical className="size-3.5 shrink-0" />
            <span><span className="font-semibold">Prototype</span> · mock data only</span>
          </div>
        )}
        <div className={cn('flex items-center', collapsed ? 'flex-col gap-1' : 'justify-between')}>
          <span />
          {!onNavigate && (
            <Tooltip content={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} side={collapsed ? 'right' : 'top'}>
              <Button variant="ghost" size="icon-sm" onClick={ui.toggleSidebar} aria-label="Toggle sidebar">
                {collapsed ? <PanelLeft /> : <PanelLeftClose />}
              </Button>
            </Tooltip>
          )}
        </div>
      </div>
    </div>
  )
}

/* -------------------------------- Top bar -------------------------------- */

function useCrumbs(): { label: string; to?: string; icon?: ReactNode }[] {
  const { pathname } = useLocation()
  const { lk } = useStore()
  const parts = pathname.split('/').filter(Boolean)
  const all = [...MAIN_NAV, ...PROJECT_NAV, ...WORKSPACE_NAV]
  if (parts[0] === 'p') {
    const p = lk.projectByKey.get(parts[1])
    const page = PROJECT_NAV.find((n) => n.id === parts[2])
    return [
      { label: 'Projects', to: '/projects' },
      { label: p?.name ?? parts[1], icon: p && <ProjectIcon icon={p.icon} color={p.color} size="xs" /> },
      { label: page?.label ?? '' },
    ]
  }
  if (parts[0] === 'issues' && parts[1]) return [{ label: 'Issues', to: '/issues' }, { label: parts[1] }]
  const entry = all.find((n) => n.to === `/${parts[0]}`)
  return [{ label: entry?.label ?? 'Dashboard' }]
}

function ThemeToggle() {
  const { resolved, toggle } = useTheme()
  return (
    <Tooltip content={resolved === 'dark' ? 'Light theme' : 'Dark theme'}>
      <Button variant="ghost" size="icon-sm" onClick={toggle} aria-label="Toggle theme" className="relative overflow-hidden">
        <Sun className={cn('absolute transition-all duration-300', resolved === 'dark' ? 'rotate-90 scale-0 opacity-0' : 'rotate-0 scale-100')} />
        <Moon className={cn('absolute transition-all duration-300', resolved === 'dark' ? 'rotate-0 scale-100' : '-rotate-90 scale-0 opacity-0')} />
      </Button>
    </Tooltip>
  )
}

function Notifications() {
  const { db, lk, markNotificationsRead } = useStore()
  const unread = db.notifications.filter((n) => !n.read).length
  return (
    <Popover>
      <Tooltip content="Notifications">
        <PopoverTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="Notifications" className="relative">
            <Bell />
            {unread > 0 && (
              <span className="absolute right-1 top-1 flex size-3.5 items-center justify-center rounded-full bg-danger text-[9px] font-bold text-white ring-2 ring-surface">
                {unread}
              </span>
            )}
          </Button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent align="end" className="w-[360px] p-0">
        <div className="flex items-center justify-between border-b border-line px-3.5 py-2.5">
          <span className="text-[13px] font-semibold">Notifications</span>
          <Button variant="link" size="xs" className="text-xs" onClick={() => markNotificationsRead()} disabled={!unread}>Mark all as read</Button>
        </div>
        <div className="max-h-96 overflow-y-auto p-1">
          {db.notifications.map((n) => (
            <button
              key={n.id}
              onClick={() => markNotificationsRead([n.id])}
              className="flex w-full items-start gap-3 rounded-md px-2.5 py-2.5 text-left transition-colors hover:bg-subtle"
            >
              <Avatar member={lk.member.get(n.actorId)} size="lg" />
              <span className="min-w-0 flex-1 text-[13px] leading-snug text-fg-2">
                <span className="font-semibold text-fg">{lk.member.get(n.actorId)?.name}</span> {n.text}
                <span className="mt-0.5 block text-[11.5px] text-fg-3">{timeAgo(n.createdAt)}</span>
              </span>
              {!n.read && <span className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  )
}

function UserMenu() {
  const { me, reset } = useStore()
  const { theme, setTheme } = useTheme()
  return (
    <Menu>
      <MenuTrigger asChild>
        <button className="ml-1 rounded-full transition-transform hover:scale-105 focus-visible:outline-2" aria-label="Account">
          <Avatar member={me} size="lg" presence />
        </button>
      </MenuTrigger>
      <MenuContent align="end" className="w-60">
        <div className="flex items-center gap-2.5 px-2 py-2">
          <Avatar member={me} size="lg" />
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold">{me.name}</div>
            <div className="truncate text-xs text-fg-3">{me.email}</div>
          </div>
        </div>
        <MenuSeparator />
        <MenuSub>
          <MenuSubTrigger><Sun />Theme</MenuSubTrigger>
          <MenuSubContent>
            <MenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as 'light' | 'dark' | 'system')}>
              <MenuRadioItem value="light"><Sun className="size-4 text-fg-3" />Light</MenuRadioItem>
              <MenuRadioItem value="dark"><Moon className="size-4 text-fg-3" />Dark</MenuRadioItem>
              <MenuRadioItem value="system"><Monitor className="size-4 text-fg-3" />System</MenuRadioItem>
            </MenuRadioGroup>
          </MenuSubContent>
        </MenuSub>
        <MenuItem onSelect={() => { reset(); toast.success('Demo data reset') }}><RotateCcw />Reset demo data</MenuItem>
        <MenuSeparator />
        <MenuItem onSelect={() => toast('Sign-out is disabled in the prototype')}><LogOut />Sign out</MenuItem>
      </MenuContent>
    </Menu>
  )
}

function TopBar() {
  const ui = useUi()
  const crumbs = useCrumbs()
  return (
    <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center gap-2 border-b border-line bg-surface/80 px-3 backdrop-blur-md md:px-4">
      <Button variant="ghost" size="icon-sm" className="md:hidden" onClick={() => ui.setMobileNavOpen(true)} aria-label="Open navigation">
        <MenuIcon />
      </Button>
      <Logo className="mr-1 md:hidden [&>span:first-child]:size-6" />
      <ol className="hidden min-w-0 items-center gap-1.5 text-[13px] md:flex">
        {crumbs.map((c, i) => (
          <li key={i} className="flex min-w-0 items-center gap-1.5">
            {i > 0 && <span className="text-fg-3">/</span>}
            {c.to ? (
              <Link to={c.to} className="flex items-center gap-1.5 truncate text-fg-2 transition-colors hover:text-fg">{c.icon}{c.label}</Link>
            ) : (
              <span className={cn('flex items-center gap-1.5 truncate', i === crumbs.length - 1 ? 'font-medium text-fg' : 'text-fg-2')}>{c.icon}{c.label}</span>
            )}
          </li>
        ))}
      </ol>
      <div className="ml-auto flex items-center gap-1">
        <Button variant="primary" size="sm" onClick={() => ui.openCreateIssue()} className="mr-1">
          <Plus /> <span className="hidden sm:inline">New issue</span>
        </Button>
        <Notifications />
        <ThemeToggle />
        <UserMenu />
      </div>
    </header>
  )
}

/* --------------------------------- Shell --------------------------------- */

export function AppShell() {
  const ui = useUi()
  const { pathname, search } = useLocation()
  const { lk } = useStore()

  // Deep links: ?issue=ATL-105 opens an issue, ?view=modal picks the layout.
  useEffect(() => {
    const params = new URLSearchParams(search)
    const view = params.get('view')
    if (view === 'drawer' || view === 'modal' || view === 'page' || view === 'split') ui.setIssueView(view)
    const key = params.get('issue')
    const issue = key ? lk.issueByKey.get(key) : undefined
    if (issue) ui.openIssue(issue.id)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search])

  // Keep the "current project" in sync with project-scoped URLs.
  useEffect(() => {
    const m = pathname.match(/^\/p\/([^/]+)/)
    if (m && lk.projectByKey.has(m[1])) ui.setCurrentProjectKey(m[1])
    ui.setMobileNavOpen(false)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pathname])

  return (
    <div className="flex h-full">
      <aside
        className={cn(
          'hidden shrink-0 border-r border-line bg-surface transition-[width] duration-300 ease-out-expo md:block',
          ui.sidebarCollapsed ? 'w-[52px]' : 'w-[240px]',
        )}
      >
        <SidebarContent collapsed={ui.sidebarCollapsed} />
      </aside>

      <D.Root open={ui.mobileNavOpen} onOpenChange={ui.setMobileNavOpen}>
        <SheetContent>
          <SidebarContent collapsed={false} onNavigate={() => ui.setMobileNavOpen(false)} />
        </SheetContent>
      </D.Root>

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar />
        <main key={pathname} className="min-h-0 flex-1 animate-fade-in overflow-auto">
          <Outlet />
        </main>
      </div>
      <NewIssueDialog />
      <IssueDetail />
    </div>
  )
}
