import { FolderKanban, Plus, Loader2, ArrowRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import type { Project } from '../types'

interface ProjectListProps {
  projects: Project[]
  isLoading: boolean
  workspaceName: string
  onOpenCreate: () => void
  onSelectProject?: (project: Project) => void
}

export function ProjectList({
  projects,
  isLoading,
  workspaceName,
  onOpenCreate,
  onSelectProject,
}: ProjectListProps) {
  return (
    <section className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
            <FolderKanban className="w-5 h-5 text-primary" />
            Projects in {workspaceName}
          </h2>
          <p className="text-xs text-muted-foreground mt-0.5">
            Select a project to manage tasks and sprints, or create a new one.
          </p>
        </div>

        <Button
          onClick={onOpenCreate}
          size="sm"
          className="text-xs font-semibold gap-1.5 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          New Project
        </Button>
      </div>

      {isLoading ? (
        <div className="flex items-center justify-center py-12 border border-dashed border-border rounded-xl text-sm text-muted-foreground gap-2">
          <Loader2 className="w-4 h-4 animate-spin text-primary" />
          <span>Loading projects...</span>
        </div>
      ) : projects.length === 0 ? (
        <Card className="border-dashed">
          <CardContent className="py-12 flex flex-col items-center text-center space-y-3">
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
              <FolderKanban className="w-5 h-5 text-primary" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-foreground">No projects yet</p>
              <p className="text-xs text-muted-foreground max-w-sm">
                Create your first project in <strong className="text-foreground">{workspaceName}</strong> to start organizing sprints and Kanban tasks.
              </p>
            </div>
            <Button onClick={onOpenCreate} size="sm" className="gap-1.5 text-xs cursor-pointer">
              <Plus className="w-3.5 h-3.5" />
              Create First Project
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {projects.map((project) => (
            <Card
              key={project.id}
              onClick={() => onSelectProject?.(project)}
              className={`flex flex-col justify-between transition-colors ${
                onSelectProject ? 'cursor-pointer hover:border-primary/50' : ''
              }`}
            >
              <CardHeader className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <Badge variant="outline" className="text-[10px] font-mono">
                    {project.id.slice(0, 8)}
                  </Badge>
                  {project.createdAt && (
                    <span className="text-[11px] text-muted-foreground">
                      {new Date(project.createdAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
                <CardTitle className="text-base font-bold">{project.name}</CardTitle>
                <CardDescription className="text-xs line-clamp-2">
                  {project.description || 'No description provided.'}
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-0 flex items-center justify-between text-xs text-primary font-medium">
                <span>Open Board (Milestone 09)</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </section>
  )
}
