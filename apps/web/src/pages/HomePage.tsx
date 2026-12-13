import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { toast } from 'sonner'
import {
  ArrowLeft,
  Building2,
  Loader2,
  LogOut,
  Plus,
} from 'lucide-react'
import { useAuth } from '@/features/auth'
import {
  CreateWorkspaceDialog,
  InviteMemberDialog,
  WorkspaceSwitcher,
  getWorkspaces,
  type Workspace,
  type WorkspaceSummary,
} from '@/features/workspaces'
import {
  CreateProjectDialog,
  ProjectList,
  getWorkspaceProjects,
  type Project,
} from '@/features/projects'
import { SprintIQLogo } from '@/components/common/SprintIQLogo'
import { ThemeToggle } from '@/components/common/ThemeToggle'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'

const ACTIVE_WORKSPACE_KEY = 'sprintiq_active_workspace_id'

export default function HomePage() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const [workspaces, setWorkspaces] = useState<WorkspaceSummary[]>([])
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null)
  const [isLoadingWorkspaces, setIsLoadingWorkspaces] = useState(true)

  const [projects, setProjects] = useState<Project[]>([])
  const [isLoadingProjects, setIsLoadingProjects] = useState(false)

  const [isCreateWorkspaceOpen, setIsCreateWorkspaceOpen] = useState(false)
  const [isInviteOpen, setIsInviteOpen] = useState(false)
  const [isCreateProjectOpen, setIsCreateProjectOpen] = useState(false)
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  const activeWorkspace = workspaces.find((w) => w.id === activeWorkspaceId) ?? null

  const selectWorkspace = useCallback((workspaceId: string) => {
    setActiveWorkspaceId(workspaceId)
    setIsLoadingProjects(true)
    localStorage.setItem(ACTIVE_WORKSPACE_KEY, workspaceId)
  }, [])

  useEffect(() => {
    let cancelled = false

    getWorkspaces()
      .then((list) => {
        if (cancelled) return
        setWorkspaces(list)

        if (list.length > 0) {
          const savedId = localStorage.getItem(ACTIVE_WORKSPACE_KEY)
          const matched = list.find((w) => w.id === savedId)
          const nextId = matched ? matched.id : list[0].id
          selectWorkspace(nextId)
        } else {
          setActiveWorkspaceId(null)
          localStorage.removeItem(ACTIVE_WORKSPACE_KEY)
        }
      })
      .catch((err) => {
        if (cancelled) return
        const message = err instanceof Error ? err.message : 'Failed to load workspaces'
        toast.error('Workspace Error', { description: message })
      })
      .finally(() => {
        if (!cancelled) setIsLoadingWorkspaces(false)
      })

    return () => {
      cancelled = true
    }
  }, [selectWorkspace])

  useEffect(() => {
    if (!activeWorkspaceId) return
    let cancelled = false

    getWorkspaceProjects(activeWorkspaceId)
      .then((list) => {
        if (!cancelled) setProjects(list)
      })
      .catch((err) => {
        if (cancelled) return
        const message = err instanceof Error ? err.message : 'Failed to load projects'
        toast.error('Projects Error', { description: message })
        setProjects([])
      })
      .finally(() => {
        if (!cancelled) setIsLoadingProjects(false)
      })

    return () => {
      cancelled = true
    }
  }, [activeWorkspaceId])

  const handleWorkspaceCreated = (workspace: Workspace) => {
    const newSummary: WorkspaceSummary = {
      id: workspace.id,
      name: workspace.name,
      role: 'ADMIN',
    }
    setWorkspaces((prev) => [newSummary, ...prev])
    selectWorkspace(workspace.id)
  }

  const handleProjectCreated = (project: Project) => {
    setProjects((prev) => [project, ...prev])
  }

  const handleLogout = async () => {
    setIsLoggingOut(true)
    try {
      await logout()
      toast.info('Logged Out', {
        description: 'Your session has ended.',
      })
      navigate('/login')
    } finally {
      setIsLoggingOut(false)
    }
  }

  return (
    <div className="min-h-screen w-full bg-background text-foreground flex flex-col justify-between">
      {/* Workspace Header */}
      <header className="sticky top-0 z-40 w-full border-b border-border/80 bg-background/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <SprintIQLogo size="md" linkTo="/" />
            <span className="hidden sm:inline-block h-4 w-px bg-border" />
            <WorkspaceSwitcher
              workspaces={workspaces}
              activeWorkspaceId={activeWorkspaceId}
              onSelectWorkspace={selectWorkspace}
              onOpenCreate={() => setIsCreateWorkspaceOpen(true)}
              onOpenInvite={() => setIsInviteOpen(true)}
              isLoading={isLoadingWorkspaces}
            />
          </div>

          <div className="flex items-center gap-3">
            <Link to="/">
              <Button variant="ghost" size="sm" className="text-xs font-medium gap-1 text-muted-foreground hover:text-foreground">
                <ArrowLeft className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Landing Page</span>
              </Button>
            </Link>
            <ThemeToggle variant="minimal" />
            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              disabled={isLoggingOut}
              className="text-xs font-medium gap-1.5 cursor-pointer text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/30"
            >
              {isLoggingOut ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <LogOut className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">Logout</span>
            </Button>
          </div>
        </div>
      </header>

      {/* Main Workspace Dashboard Content */}
      <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 flex-1 space-y-8">
        {/* Welcome Banner */}
        <div className="rounded-2xl border border-border/80 bg-gradient-to-r from-primary/10 via-indigo-500/5 to-transparent p-6 sm:p-8 flex flex-col md:flex-row md:items-center justify-between gap-6">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span>Signed in</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground">
              Welcome back, {user?.name || 'Developer'}!
            </h1>
            <p className="text-sm text-muted-foreground">
              <strong className="text-foreground">{user?.email}</strong>
              {activeWorkspace && (
                <>
                  {' '}
                  &middot; Active workspace: <strong className="text-foreground">{activeWorkspace.name}</strong>
                </>
              )}
            </p>
          </div>

          {activeWorkspace && (
            <div className="flex flex-wrap items-center gap-2">
              <Badge variant="outline" className="text-xs py-1 px-3 bg-card border-border">
                Role: {activeWorkspace.role}
              </Badge>
              <Badge variant="outline" className="text-xs py-1 px-3 bg-card border-border font-mono">
                {projects.length} {projects.length === 1 ? 'Project' : 'Projects'}
              </Badge>
            </div>
          )}
        </div>

        {/* Workspace Onboarding or Projects List */}
        {isLoadingWorkspaces ? (
          <div className="flex items-center justify-center py-16 text-sm text-muted-foreground gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
            <span>Loading your workspaces...</span>
          </div>
        ) : !activeWorkspace ? (
          <Card className="border-dashed">
            <CardContent className="py-14 flex flex-col items-center text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-primary/10 flex items-center justify-center">
                <Building2 className="w-6 h-6 text-primary" />
              </div>
              <div className="space-y-1.5">
                <h2 className="text-lg font-bold text-foreground">Create your first workspace</h2>
                <p className="text-sm text-muted-foreground max-w-md">
                  Workspaces hold your team&apos;s projects, sprints, and tasks. Create one now or ask a teammate to invite you.
                </p>
              </div>
              <Button
                onClick={() => setIsCreateWorkspaceOpen(true)}
                className="gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create Workspace
              </Button>
            </CardContent>
          </Card>
        ) : (
          <ProjectList
            projects={projects}
            isLoading={isLoadingProjects}
            workspaceName={activeWorkspace.name}
            onOpenCreate={() => setIsCreateProjectOpen(true)}
            onSelectProject={(project) => {
              toast.info(`Selected "${project.name}"`, {
                description: 'Kanban board view is coming next in Milestone 09.',
              })
            }}
          />
        )}
      </main>

      {/* Dialogs */}
      <CreateWorkspaceDialog
        open={isCreateWorkspaceOpen}
        onOpenChange={setIsCreateWorkspaceOpen}
        onCreated={handleWorkspaceCreated}
      />

      {activeWorkspace && (
        <>
          <InviteMemberDialog
            open={isInviteOpen}
            onOpenChange={setIsInviteOpen}
            workspaceId={activeWorkspace.id}
            workspaceName={activeWorkspace.name}
          />
          <CreateProjectDialog
            open={isCreateProjectOpen}
            onOpenChange={setIsCreateProjectOpen}
            workspaceId={activeWorkspace.id}
            workspaceName={activeWorkspace.name}
            onCreated={handleProjectCreated}
          />
        </>
      )}

      {/* Footer */}
      <footer className="border-t border-border/60 py-6 text-center text-xs text-muted-foreground">
        <p>SprintIQ &middot; Phase 1 &mdash; Workspace &amp; Project Management</p>
      </footer>
    </div>
  )
}
