import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { Dialog as D } from 'radix-ui'
import { useQueryClient } from '@tanstack/react-query'
import {
  ArrowLeftRight, Check, PanelRight, ChevronDown, ChevronsUpDown, LogOut, Menu as MenuIcon, Monitor, Moon, PanelLeft, PanelLeftClose, Plus, Sun,
} from 'lucide-react'
import { cn, colorFor } from '@/lib/utils'
import { qk } from '@/lib/query'
import { useAuth } from '@/features/auth'
import { useTheme } from '@/components/common/ThemeProvider'
import { CreateWorkspaceDialog } from '@/features/workspaces'
import { NewProjectDialog } from '@/screens/projects/NewProjectDialog'
import type { IssueViewMode, ThemePreference } from '@/features/app-config'
import { Logo, LogoMark } from '@/design/logo'
import {
  Avatar, Button, EmptyState, Menu, MenuContent, MenuItem, MenuLabel, MenuRadioGroup, MenuRadioItem, MenuSeparator, MenuSub,
  MenuSubContent, MenuSubTrigger, MenuTrigger, ProjectIcon, SheetContent, Spinner, Tooltip, TooltipProvider,
} from '@/design/ui'
import { MAIN_NAV, PROJECT_NAV, WORKSPACE_NAV, resolveTo, type NavEntry } from './nav'
import { ShellProvider, useShell } from './shell-context'
import { NewIssueDialog } from './NewIssueDialog'
import { ISSUE_VIEWS, IssueOverlay } from './issue/IssueDetail'

type Dialogs = { workspace: boolean; project: boolean }

/* -------------------------------- Sidebar -------------------------------- */

function WorkspaceBadge({ id, name }: { id: string; name: string }) {
  return (
    <span className="flex size-5 shrink-0 items-center justify-center rounded-[5px] text-[10px] font-bold text-white" style={{ background: colorFor(id) }}>
      {name[0]?.toUpperCase()}
    </span>
  )
}

function NavItem({ entry, projectKey, collapsed, onNavigate }: { entry: NavEntry; projectKey?: string; collapsed: boolean; onNavigate?: () => void }) {
  const Icon = entry.icon
  const link = (
    <NavLink
      to={resolveTo(entry, projectKey)}
      end={entry.to === '/projects'}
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

function SidebarContent({ collapsed, onNavigate, openDialog }: { collapsed: boolean; onNavigate?: () => void; openDialog: (d: keyof Dialogs) => void }) {
  const { workspaces, workspace, projects, project, switchWorkspace, savePrefs } = useShell()
  const navigate = useNavigate()
  const favorites = projects.filter((p) => p.isFavorite)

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
                  <span className="min-w-0 flex-1 truncate text-[13px] font-semibold text-fg">{workspace?.name ?? 'SprintIQ'}</span>
                  <ChevronsUpDown className="size-3.5 text-fg-3" />
                </>
              )}
            </button>
          </MenuTrigger>
          <MenuContent className="w-60">
            <MenuLabel>Workspaces</MenuLabel>
            {workspaces.map((w) => (
              <MenuItem key={w.id} onSelect={() => w.id !== workspace?.id && switchWorkspace(w.id)}>
                <WorkspaceBadge id={w.id} name={w.name} />
                <span className="flex-1 truncate">{w.name}</span>
                <span className="text-[11px] text-fg-3">{w.role === 'ADMIN' ? 'Admin' : 'Member'}</span>
                {w.id === workspace?.id && <Check className="size-3.5 !text-primary" />}
              </MenuItem>
            ))}
            <MenuSeparator />
            <MenuItem onSelect={() => openDialog('workspace')}><Plus />Create workspace</MenuItem>
          </MenuContent>
        </Menu>
      </div>

      <nav className={cn('flex-1 overflow-y-auto overflow-x-hidden pb-3', collapsed ? 'px-1.5' : 'px-2')}>
        <div className="space-y-px pt-2">
          {MAIN_NAV.map((e) => <NavItem key={e.id} entry={e} projectKey={project?.key} collapsed={collapsed} onNavigate={onNavigate} />)}
        </div>

        {workspace && (
          <>
            {/* Current project */}
            {collapsed ? (
              <SectionLabel collapsed>Project</SectionLabel>
            ) : (
              <div className="pb-1 pt-4">
                <Menu>
                  <MenuTrigger asChild>
                    <button className="flex w-full items-center gap-2 rounded-md px-2 py-1 text-left transition-colors hover:bg-subtle data-[state=open]:bg-subtle">
                      {project ? (
                        <ProjectIcon icon={project.icon ?? 'box'} color={project.color ?? colorFor(project.id)} size="sm" />
                      ) : (
                        <span className="size-5" />
                      )}
                      <span className="min-w-0 flex-1 truncate text-[12.5px] font-semibold text-fg">{project?.name ?? 'No projects yet'}</span>
                      <ChevronDown className="size-3.5 text-fg-3" />
                    </button>
                  </MenuTrigger>
                  <MenuContent className="w-60">
                    <MenuLabel>Switch project</MenuLabel>
                    {projects.map((p) => (
                      <MenuItem
                        key={p.id}
                        onSelect={() => {
                          savePrefs({ lastProjectId: p.id })
                          navigate(`/p/${p.key}/board`)
                          onNavigate?.()
                        }}
                      >
                        <ProjectIcon icon={p.icon ?? 'box'} color={p.color ?? colorFor(p.id)} size="xs" />
                        <span className="flex-1 truncate">{p.name}</span>
                        <span className="font-mono text-[11px] text-fg-3">{p.key}</span>
                      </MenuItem>
                    ))}
                    {projects.length > 0 && <MenuSeparator />}
                    <MenuItem onSelect={() => openDialog('project')}><Plus />Create project</MenuItem>
                  </MenuContent>
                </Menu>
              </div>
            )}
            {project && (
              <div className={cn('space-y-px', !collapsed && 'ml-2.5 border-l border-line pl-2')}>
                {PROJECT_NAV.map((e) => <NavItem key={e.id} entry={e} projectKey={project.key} collapsed={collapsed} onNavigate={onNavigate} />)}
              </div>
            )}
          </>
        )}

        <SectionLabel collapsed={collapsed}>Workspace</SectionLabel>
        <div className="space-y-px">
          {WORKSPACE_NAV.map((e) => <NavItem key={e.id} entry={e} projectKey={project?.key} collapsed={collapsed} onNavigate={onNavigate} />)}
        </div>

        {!collapsed && favorites.length > 0 && (
          <>
            <SectionLabel collapsed={false}>Favorites</SectionLabel>
            <div className="space-y-px">
              {favorites.map((p) => (
                <Link
                  key={p.id}
                  to={`/p/${p.key}/board`}
                  onClick={onNavigate}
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
      <div className={cn('flex shrink-0 items-center border-t border-line p-2', collapsed ? 'flex-col gap-1' : 'justify-between')}>
        <Tooltip content="Classic view (until Phase 4)" side={collapsed ? 'right' : 'top'}>
          <Link to="/app" className={cn('flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-fg-3 transition-colors hover:bg-subtle hover:text-fg-2', collapsed && 'px-1.5')}>
            <ArrowLeftRight className="size-3.5" />
            {!collapsed && 'Classic view'}
          </Link>
        </Tooltip>
        {!onNavigate && (
          <Tooltip content={collapsed ? 'Expand sidebar' : 'Collapse sidebar'} side={collapsed ? 'right' : 'top'}>
            <Button variant="ghost" size="icon-sm" onClick={() => savePrefs({ sidebarCollapsed: !collapsed })} aria-label="Toggle sidebar">
              {collapsed ? <PanelLeft /> : <PanelLeftClose />}
            </Button>
          </Tooltip>
        )}
      </div>
    </div>
  )
}

/* -------------------------------- Top bar -------------------------------- */

function useCrumbs(): { label: string; to?: string; icon?: ReactNode }[] {
  const { pathname } = useLocation()
  const { projects } = useShell()
  const parts = pathname.split('/').filter(Boolean)
  if (parts[0] === 'p') {
    const p = projects.find((x) => x.key === parts[1])
    const page = PROJECT_NAV.find((n) => n.id === parts[2])
    return [
      { label: 'Projects', to: '/projects' },
      { label: p?.name ?? parts[1], icon: p && <ProjectIcon icon={p.icon ?? 'box'} color={p.color ?? colorFor(p.id)} size="xs" /> },
      { label: page?.label ?? '' },
    ]
  }
  if (parts[0] === 'issues' && parts[1]) return [{ label: 'Issues', to: '/issues' }, { label: parts[1] }]
  const entry = [...MAIN_NAV, ...WORKSPACE_NAV].find((n) => n.to === `/${parts[0]}`)
  return [{ label: entry?.label ?? 'Dashboard' }]
}

/** Applies the saved theme once preferences load; menu changes save it back. */
function useThemePreference() {
  const { prefs, savePrefs } = useShell()
  const { theme, setTheme } = useTheme()
  const applied = useRef<ThemePreference | null>(null)
  const saved = prefs?.theme
  useEffect(() => {
    if (!saved || applied.current === saved) return
    applied.current = saved
    setTheme(saved.toLowerCase() as 'light' | 'dark' | 'system')
  }, [saved, setTheme])
  const change = (next: 'light' | 'dark' | 'system') => {
    setTheme(next)
    savePrefs({ theme: next.toUpperCase() as ThemePreference })
  }
  return { theme, change }
}

function resolvedDark(theme: string) {
  return theme === 'dark' || (theme === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
}

function ThemeToggle({ theme, change }: ReturnType<typeof useThemePreference>) {
  const dark = resolvedDark(theme)
  return (
    <Tooltip content={dark ? 'Light theme' : 'Dark theme'}>
      <Button variant="ghost" size="icon-sm" onClick={() => change(dark ? 'light' : 'dark')} aria-label="Toggle theme" className="relative overflow-hidden">
        <Sun className={cn('absolute transition-all duration-300', dark ? 'rotate-90 scale-0 opacity-0' : 'rotate-0 scale-100')} />
        <Moon className={cn('absolute transition-all duration-300', dark ? 'rotate-0 scale-100' : '-rotate-90 scale-0 opacity-0')} />
      </Button>
    </Tooltip>
  )
}

function UserMenu({ theme, change }: ReturnType<typeof useThemePreference>) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const client = useQueryClient()
  const { prefs, savePrefs } = useShell()
  if (!user) return null
  const me = { id: user.id, name: user.name }
  return (
    <Menu>
      <MenuTrigger asChild>
        <button className="ml-1 rounded-full transition-transform hover:scale-105 focus-visible:outline-2" aria-label="Account">
          <Avatar member={me} size="lg" />
        </button>
      </MenuTrigger>
      <MenuContent align="end" className="w-60">
        <div className="flex items-center gap-2.5 px-2 py-2">
          <Avatar member={me} size="lg" />
          <div className="min-w-0">
            <div className="truncate text-[13px] font-semibold">{user.name}</div>
            <div className="truncate text-xs text-fg-3">{user.email}</div>
          </div>
        </div>
        <MenuSeparator />
        <MenuSub>
          <MenuSubTrigger><Sun />Theme</MenuSubTrigger>
          <MenuSubContent>
            <MenuRadioGroup value={theme} onValueChange={(v) => change(v as 'light' | 'dark' | 'system')}>
              <MenuRadioItem value="light"><Sun className="size-4 text-fg-3" />Light</MenuRadioItem>
              <MenuRadioItem value="dark"><Moon className="size-4 text-fg-3" />Dark</MenuRadioItem>
              <MenuRadioItem value="system"><Monitor className="size-4 text-fg-3" />System</MenuRadioItem>
            </MenuRadioGroup>
          </MenuSubContent>
        </MenuSub>
        <MenuSub>
          <MenuSubTrigger><PanelRight />Open issues as</MenuSubTrigger>
          <MenuSubContent className="w-64">
            <MenuRadioGroup value={prefs?.issueView ?? 'DRAWER'} onValueChange={(v) => savePrefs({ issueView: v as IssueViewMode })}>
              {ISSUE_VIEWS.map((m) => (
                <MenuRadioItem key={m.value} value={m.value}>
                  <m.icon className="size-4 text-fg-3" />
                  <span className="min-w-0"><span className="block">{m.label}</span><span className="block text-[11px] text-fg-3">{m.hint}</span></span>
                </MenuRadioItem>
              ))}
            </MenuRadioGroup>
          </MenuSubContent>
        </MenuSub>
        <MenuSeparator />
        <MenuItem
          onSelect={async () => {
            await logout()
            client.clear()
            navigate('/login', { replace: true })
          }}
        >
          <LogOut />Sign out
        </MenuItem>
      </MenuContent>
    </Menu>
  )
}

function TopBar({ onOpenNav }: { onOpenNav: () => void }) {
  const crumbs = useCrumbs()
  const themePref = useThemePreference()
  const { projects, openNewIssue } = useShell()
  return (
    <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center gap-2 border-b border-line bg-surface/80 px-3 backdrop-blur-md md:px-4">
      <Button variant="ghost" size="icon-sm" className="md:hidden" onClick={onOpenNav} aria-label="Open navigation">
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
        {projects.length > 0 && (
          <Tooltip content="New issue" shortcut={['C']}>
            <Button variant="primary" size="sm" onClick={() => openNewIssue()} className="mr-1">
              <Plus /> <span className="hidden sm:inline">New issue</span>
            </Button>
          </Tooltip>
        )}
        <ThemeToggle {...themePref} />
        <UserMenu {...themePref} />
      </div>
    </header>
  )
}

/* --------------------------------- Shell --------------------------------- */

function ShellLayout() {
  const { pathname } = useLocation()
  const client = useQueryClient()
  const { prefs, workspace, projects, loading, switchWorkspace, openNewIssue } = useShell()

  // "C" opens the new-issue dialog, unless the user is typing somewhere.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.key.toLowerCase() !== 'c' || e.metaKey || e.ctrlKey || e.altKey || !projects.length) return
      if (el.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || document.querySelector('[role="dialog"]')) return
      e.preventDefault()
      openNewIssue()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [projects.length, openNewIssue])
  const [mobileNav, setMobileNav] = useState(false)
  const [dialogs, setDialogs] = useState<Dialogs>({ workspace: false, project: false })
  const collapsed = prefs?.sidebarCollapsed ?? false
  const openDialog = (d: keyof Dialogs) => setDialogs((s) => ({ ...s, [d]: true }))
  const setDialog = (d: keyof Dialogs) => (open: boolean) => setDialogs((s) => ({ ...s, [d]: open }))

  let content: ReactNode = <Outlet />
  if (loading) content = <div className="flex h-full items-center justify-center"><Spinner className="size-5 text-fg-3" /></div>
  else if (!workspace)
    content = (
      <EmptyState
        className="h-full"
        icon={<Plus />}
        title="Create your first workspace"
        description="A workspace holds your projects, team and settings."
        action={<Button variant="primary" size="sm" onClick={() => openDialog('workspace')}><Plus />Create workspace</Button>}
      />
    )

  return (
    <div className="app-shell flex h-screen">
      <aside className={cn('hidden shrink-0 border-r border-line bg-surface transition-[width] duration-300 ease-out-expo md:block', collapsed ? 'w-[52px]' : 'w-[240px]')}>
        <SidebarContent collapsed={collapsed} openDialog={openDialog} />
      </aside>

      <D.Root open={mobileNav} onOpenChange={setMobileNav}>
        <SheetContent>
          <SidebarContent collapsed={false} onNavigate={() => setMobileNav(false)} openDialog={openDialog} />
        </SheetContent>
      </D.Root>

      <div className="flex min-w-0 flex-1 flex-col">
        <TopBar onOpenNav={() => setMobileNav(true)} />
        <main key={pathname} className="min-h-0 flex-1 animate-fade-in overflow-auto">{content}</main>
      </div>

      <CreateWorkspaceDialog
        open={dialogs.workspace}
        onOpenChange={setDialog('workspace')}
        onCreated={(ws) => {
          client.invalidateQueries({ queryKey: qk.workspaces })
          switchWorkspace(ws.id)
        }}
      />
      {workspace && <NewProjectDialog open={dialogs.project} onOpenChange={setDialog('project')} workspaceId={workspace.id} />}
      <NewIssueDialog />
      <IssueOverlay />
    </div>
  )
}

export function AppShell() {
  return (
    <TooltipProvider delayDuration={300}>
      <ShellProvider>
        <ShellLayout />
      </ShellProvider>
    </TooltipProvider>
  )
}
