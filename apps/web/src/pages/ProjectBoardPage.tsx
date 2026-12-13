import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom'
import { toast } from 'sonner'
import {
  ArrowLeft,
  CalendarRange,
  Filter,
  KanbanSquare,
  Loader2,
  LogOut,
  Plus,
} from 'lucide-react'
import { useAuth } from '@/features/auth'
import type { Project } from '@/features/projects'
import {
  CreateSprintDialog,
  getProjectSprints,
  type Sprint,
} from '@/features/sprints'
import {
  CreateTaskDialog,
  KanbanBoard,
  TaskDetailDialog,
  getProjectBoard,
  updateTask,
  type ProjectBoard,
  type Task,
  type TaskStatus,
} from '@/features/tasks'
import { SprintIQLogo } from '@/components/common/SprintIQLogo'
import { ThemeToggle } from '@/components/common/ThemeToggle'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'

const EMPTY_BOARD: ProjectBoard = {
  TODO: [],
  IN_PROGRESS: [],
  IN_REVIEW: [],
  DONE: [],
}

function filterTasksBySprint(tasks: Task[], sprintFilter: string): Task[] {
  if (sprintFilter === 'ALL') return tasks
  if (sprintFilter === 'BACKLOG') return tasks.filter((t) => !t.sprintId)
  return tasks.filter((t) => t.sprintId === sprintFilter)
}

export default function ProjectBoardPage() {
  const { projectId } = useParams<{ projectId: string }>()
  const location = useLocation()
  const navigate = useNavigate()
  const { logout } = useAuth()

  const projectFromState = (location.state as { project?: Project } | null)?.project

  const [board, setBoard] = useState<ProjectBoard>(EMPTY_BOARD)
  const [sprints, setSprints] = useState<Sprint[]>([])
  const [sprintFilter, setSprintFilter] = useState<string>('ALL')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [isCreateTaskOpen, setIsCreateTaskOpen] = useState(false)
  const [isCreateSprintOpen, setIsCreateSprintOpen] = useState(false)
  const [selectedTask, setSelectedTask] = useState<Task | null>(null)
  const [isLoggingOut, setIsLoggingOut] = useState(false)

  useEffect(() => {
    if (!projectId) return
    let cancelled = false

    Promise.all([getProjectBoard(projectId), getProjectSprints(projectId)])
      .then(([boardData, sprintList]) => {
        if (!cancelled) {
          setBoard(boardData)
          setSprints(sprintList)
          setError(null)
        }
      })
      .catch((err) => {
        if (cancelled) return
        const message = err instanceof Error ? err.message : 'Failed to load project board'
        setError(message)
        toast.error('Board Error', { description: message })
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false)
      })

    return () => {
      cancelled = true
    }
  }, [projectId])

  const filteredBoard = useMemo<ProjectBoard>(
    () => ({
      TODO: filterTasksBySprint(board.TODO, sprintFilter),
      IN_PROGRESS: filterTasksBySprint(board.IN_PROGRESS, sprintFilter),
      IN_REVIEW: filterTasksBySprint(board.IN_REVIEW, sprintFilter),
      DONE: filterTasksBySprint(board.DONE, sprintFilter),
    }),
    [board, sprintFilter]
  )

  const handleTaskCreated = (task: Task) => {
    setBoard((prev) => ({
      ...prev,
      [task.status]: [...prev[task.status], task],
    }))
  }

  const handleSprintCreated = (sprint: Sprint) => {
    setSprints((prev) => [sprint, ...prev])
  }

  const handleTaskUpdated = (updatedTask: Task, previousStatus: TaskStatus) => {
    setBoard((prev) => {
      const next: ProjectBoard = {
        TODO: [...prev.TODO],
        IN_PROGRESS: [...prev.IN_PROGRESS],
        IN_REVIEW: [...prev.IN_REVIEW],
        DONE: [...prev.DONE],
      }

      if (previousStatus === updatedTask.status) {
        next[updatedTask.status] = next[updatedTask.status].map((t) =>
          t.id === updatedTask.id ? updatedTask : t
        )
      } else {
        next[previousStatus] = next[previousStatus].filter((t) => t.id !== updatedTask.id)
        next[updatedTask.status] = [...next[updatedTask.status], updatedTask]
      }

      return next
    })
  }

  const handleMoveTask = async (
    taskId: string,
    fromStatus: TaskStatus,
    toStatus: TaskStatus
  ) => {
    const movingTask = board[fromStatus].find((t) => t.id === taskId)
    if (!movingTask) return

    const previousBoard = board

    setBoard((prev) => ({
      ...prev,
      [fromStatus]: prev[fromStatus].filter((t) => t.id !== taskId),
      [toStatus]: [...prev[toStatus], { ...movingTask, status: toStatus }],
    }))

    try {
      await updateTask(taskId, { status: toStatus })
    } catch (err) {
      setBoard(previousBoard)
      const message = err instanceof Error ? err.message : 'Failed to move task'
      toast.error('Move Failed', { description: message })
    }
  }

  const handleLogout = async () => {
    setIsLoggingOut(true)
    try {
      await logout()
      navigate('/login')
    } finally {
      setIsLoggingOut(false)
    }
  }

  const visibleTasksCount =
    filteredBoard.TODO.length +
    filteredBoard.IN_PROGRESS.length +
    filteredBoard.IN_REVIEW.length +
    filteredBoard.DONE.length

  return (
    <div className="min-h-screen w-full bg-background text-foreground flex flex-col justify-between">
      <header className="sticky top-0 z-40 w-full border-b border-border/80 bg-background/80 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            <SprintIQLogo size="md" linkTo="/app" />
            <span className="hidden sm:inline-block h-4 w-px bg-border" />
            <Link to="/app">
              <Button variant="ghost" size="sm" className="text-xs font-medium gap-1.5 text-muted-foreground hover:text-foreground">
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Projects</span>
              </Button>
            </Link>
          </div>

          <div className="flex items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsCreateSprintOpen(true)}
              disabled={!projectId}
              className="text-xs font-medium gap-1.5 cursor-pointer"
            >
              <CalendarRange className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">New Sprint</span>
            </Button>
            <Button
              size="sm"
              onClick={() => setIsCreateTaskOpen(true)}
              disabled={!projectId}
              className="text-xs font-semibold gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>New Task</span>
            </Button>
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

      <main className="max-w-7xl mx-auto w-full px-4 sm:px-6 lg:px-8 py-8 flex-1 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-semibold text-primary mb-1">
              <KanbanSquare className="w-4 h-4" />
              <span>Kanban Board</span>
            </div>
            <h1 className="text-2xl font-extrabold tracking-tight text-foreground">
              {projectFromState?.name ?? 'Project Board'}
            </h1>
            {projectFromState?.description ? (
              <p className="text-sm text-muted-foreground mt-0.5">{projectFromState.description}</p>
            ) : (
              <p className="text-xs font-mono text-muted-foreground mt-0.5">Project ID: {projectId}</p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <Select value={sprintFilter} onValueChange={setSprintFilter}>
              <SelectTrigger size="sm" aria-label="Filter board by sprint" className="min-w-[190px] bg-card font-medium">
                <div className="flex items-center gap-2 truncate">
                  <Filter className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                  <SelectValue placeholder="Filter by sprint" />
                </div>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">All Sprints ({sprints.length})</SelectItem>
                <SelectItem value="BACKLOG">Backlog (No Sprint)</SelectItem>
                {sprints.length > 0 && <SelectSeparator />}
                {sprints.map((sprint) => (
                  <SelectItem key={sprint.id} value={sprint.id}>
                    {sprint.name} ({sprint.status})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <span className="text-xs text-muted-foreground font-mono">
              {visibleTasksCount} {visibleTasksCount === 1 ? 'task' : 'tasks'}
            </span>
          </div>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-20 text-sm text-muted-foreground gap-2">
            <Loader2 className="w-5 h-5 animate-spin text-primary" />
            <span>Loading board...</span>
          </div>
        ) : error ? (
          <div className="rounded-xl border border-destructive/30 bg-destructive/10 p-6 text-center space-y-3">
            <p className="text-sm font-semibold text-destructive">{error}</p>
            <Link to="/app">
              <Button variant="outline" size="sm">
                Back to Projects
              </Button>
            </Link>
          </div>
        ) : (
          <KanbanBoard
            board={filteredBoard}
            sprints={sprints}
            onMoveTask={handleMoveTask}
            onSelectTask={(task) => setSelectedTask(task)}
            onOpenCreateTask={() => setIsCreateTaskOpen(true)}
          />
        )}
      </main>

      {projectId && (
        <>
          <CreateTaskDialog
            open={isCreateTaskOpen}
            onOpenChange={setIsCreateTaskOpen}
            projectId={projectId}
            onCreated={handleTaskCreated}
          />
          <CreateSprintDialog
            open={isCreateSprintOpen}
            onOpenChange={setIsCreateSprintOpen}
            projectId={projectId}
            onCreated={handleSprintCreated}
          />
        </>
      )}

      <TaskDetailDialog
        task={selectedTask}
        sprints={sprints}
        open={selectedTask !== null}
        onOpenChange={(open) => {
          if (!open) setSelectedTask(null)
        }}
        onUpdated={handleTaskUpdated}
      />

      <footer className="border-t border-border/60 py-6 text-center text-xs text-muted-foreground">
        <p>SprintIQ &middot; Phase 1 &mdash; Kanban &amp; Sprint Management</p>
      </footer>
    </div>
  )
}
