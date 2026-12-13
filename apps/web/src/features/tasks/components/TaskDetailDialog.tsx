import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { CheckSquare, Loader2 } from 'lucide-react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { Sprint } from '@/features/sprints'
import { KANBAN_COLUMNS } from '../constants'
import { updateTask } from '../services'
import type { Task, TaskStatus } from '../types'

interface TaskDetailDialogProps {
  task: Task | null
  sprints?: Sprint[]
  open: boolean
  onOpenChange: (open: boolean) => void
  onUpdated: (updatedTask: Task, previousStatus: TaskStatus) => void
}

export function TaskDetailDialog({
  task,
  sprints = [],
  open,
  onOpenChange,
  onUpdated,
}: TaskDetailDialogProps) {
  const [title, setTitle] = useState(task?.title ?? '')
  const [description, setDescription] = useState(task?.description ?? '')
  const [status, setStatus] = useState<TaskStatus>(task?.status ?? 'TODO')
  const [sprintId, setSprintId] = useState<string>(task?.sprintId ?? '')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Sync form state when a different task is opened
  const [trackedTaskId, setTrackedTaskId] = useState<string | null>(task?.id ?? null)
  if (task && task.id !== trackedTaskId) {
    setTrackedTaskId(task.id)
    setTitle(task.title)
    setDescription(task.description ?? '')
    setStatus(task.status)
    setSprintId(task.sprintId ?? '')
    setError(null)
  }

  if (!task) return null

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmedTitle = title.trim()
    if (!trimmedTitle) {
      setError('Task title cannot be empty')
      return
    }

    setIsSubmitting(true)
    setError(null)
    try {
      const updated = await updateTask(task.id, {
        title: trimmedTitle,
        description: description.trim() || null,
        status,
        sprintId: sprintId || null,
      })
      toast.success('Task updated')
      onOpenChange(false)
      onUpdated(updated, task.status)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to update task'
      setError(message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CheckSquare className="w-4 h-4 text-primary" />
            Task Details
          </DialogTitle>
          <DialogDescription className="font-mono text-xs">
            ID: {task.id}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="edit-task-title">Title</Label>
            <Input
              id="edit-task-title"
              value={title}
              onChange={(e) => {
                setTitle(e.target.value)
                if (error) setError(null)
              }}
              disabled={isSubmitting}
            />
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="edit-task-status">Status</Label>
              <Select
                value={status}
                onValueChange={(val) => setStatus(val as TaskStatus)}
                disabled={isSubmitting}
              >
                <SelectTrigger id="edit-task-status" className="w-full">
                  <SelectValue placeholder="Select status" />
                </SelectTrigger>
                <SelectContent>
                  {KANBAN_COLUMNS.map((col) => (
                    <SelectItem key={col.status} value={col.status}>
                      <span className="flex items-center gap-2">
                        <span className={`w-2 h-2 rounded-full ${col.dotClass}`} />
                        <span>{col.label}</span>
                      </span>
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="edit-task-sprint">Sprint</Label>
              <Select
                value={sprintId || '__NONE__'}
                onValueChange={(val) => setSprintId(val === '__NONE__' ? '' : val)}
                disabled={isSubmitting}
              >
                <SelectTrigger id="edit-task-sprint" className="w-full">
                  <SelectValue placeholder="No Sprint (Backlog)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="__NONE__">No Sprint (Backlog)</SelectItem>
                  {sprints.length > 0 && <SelectSeparator />}
                  {sprints.map((sprint) => (
                    <SelectItem key={sprint.id} value={sprint.id}>
                      {sprint.name} ({sprint.status})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="edit-task-description">Description</Label>
            <textarea
              id="edit-task-description"
              rows={4}
              placeholder="Add task details..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              disabled={isSubmitting}
              className="w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={isSubmitting} className="gap-1.5">
              {isSubmitting && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Save Changes
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
