import { useState, type DragEvent } from 'react'
import { GripVertical, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { Sprint } from '@/features/sprints'
import { KANBAN_COLUMNS } from '../constants'
import type { ProjectBoard, Task, TaskStatus } from '../types'

interface KanbanBoardProps {
  board: ProjectBoard
  sprints?: Sprint[]
  onMoveTask: (taskId: string, fromStatus: TaskStatus, toStatus: TaskStatus) => void
  onSelectTask: (task: Task) => void
  onOpenCreateTask: () => void
}

export function KanbanBoard({
  board,
  sprints = [],
  onMoveTask,
  onSelectTask,
  onOpenCreateTask,
}: KanbanBoardProps) {
  const sprintNameById = new Map(sprints.map((s) => [s.id, s.name]))
  const [draggedTask, setDraggedTask] = useState<{
    id: string
    fromStatus: TaskStatus
  } | null>(null)
  const [dragOverColumn, setDragOverColumn] = useState<TaskStatus | null>(null)

  const handleDragStart = (e: DragEvent<HTMLDivElement>, task: Task) => {
    setDraggedTask({ id: task.id, fromStatus: task.status })
    e.dataTransfer.effectAllowed = 'move'
    e.dataTransfer.setData('text/plain', task.id)
  }

  const handleDragOver = (e: DragEvent<HTMLDivElement>, status: TaskStatus) => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
    if (dragOverColumn !== status) {
      setDragOverColumn(status)
    }
  }

  const handleDrop = (e: DragEvent<HTMLDivElement>, toStatus: TaskStatus) => {
    e.preventDefault()
    setDragOverColumn(null)

    if (!draggedTask) return
    if (draggedTask.fromStatus !== toStatus) {
      onMoveTask(draggedTask.id, draggedTask.fromStatus, toStatus)
    }
    setDraggedTask(null)
  }

  const handleDragEnd = () => {
    setDraggedTask(null)
    setDragOverColumn(null)
  }

  return (
    <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4 items-start">
      {KANBAN_COLUMNS.map((col) => {
        const tasks = board[col.status] ?? []
        const isDropTarget = dragOverColumn === col.status && draggedTask?.fromStatus !== col.status

        return (
          <div
            key={col.status}
            onDragOver={(e) => handleDragOver(e, col.status)}
            onDragLeave={() => {
              if (dragOverColumn === col.status) setDragOverColumn(null)
            }}
            onDrop={(e) => handleDrop(e, col.status)}
            className={`rounded-xl border bg-muted/30 p-3 min-h-[420px] flex flex-col transition-colors ${
              isDropTarget ? 'border-primary bg-primary/5 ring-2 ring-primary/20' : 'border-border/80'
            }`}
          >
            {/* Column Header */}
            <div className="flex items-center justify-between gap-2 px-1 pb-3 mb-2 border-b border-border/60">
              <div className="flex items-center gap-2">
                <span className={`w-2 h-2 rounded-full ${col.dotClass}`} />
                <h3 className="text-xs font-bold uppercase tracking-wider text-foreground">
                  {col.label}
                </h3>
                <Badge variant="outline" className={`text-[10px] px-1.5 py-0 font-mono ${col.badgeClass}`}>
                  {tasks.length}
                </Badge>
              </div>

              {col.status === 'TODO' && (
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={onOpenCreateTask}
                  className="h-6 px-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                  title="Add task"
                >
                  <Plus className="w-3.5 h-3.5" />
                </Button>
              )}
            </div>

            {/* Tasks */}
            <div className="space-y-2.5 flex-1">
              {tasks.length === 0 ? (
                <div className="h-24 rounded-lg border border-dashed border-border/70 flex items-center justify-center text-xs text-muted-foreground">
                  {isDropTarget ? 'Drop task here' : 'No tasks'}
                </div>
              ) : (
                tasks.map((task) => (
                  <div
                    key={task.id}
                    draggable
                    onDragStart={(e) => handleDragStart(e, task)}
                    onDragEnd={handleDragEnd}
                    onClick={() => onSelectTask(task)}
                    className={`group rounded-lg border border-border bg-card p-3 shadow-xs cursor-pointer transition-all hover:border-primary/50 hover:shadow-sm ${
                      draggedTask?.id === task.id ? 'opacity-50 scale-[0.98]' : ''
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-semibold text-foreground leading-snug">
                        {task.title}
                      </p>
                      <GripVertical className="w-3.5 h-3.5 text-muted-foreground/50 group-hover:text-muted-foreground shrink-0 mt-0.5 cursor-grab" />
                    </div>

                    {task.description && (
                      <p className="text-xs text-muted-foreground line-clamp-2 mt-1.5">
                        {task.description}
                      </p>
                    )}

                    <div className="flex items-center justify-between mt-3 pt-2 border-t border-border/50 text-[10px] font-mono text-muted-foreground">
                      <span>{task.id.slice(0, 8)}</span>
                      {task.sprintId && (
                        <Badge variant="outline" className="text-[10px] py-0 px-1.5 max-w-[140px] truncate">
                          {sprintNameById.get(task.sprintId) ?? 'Sprint'}
                        </Badge>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}
