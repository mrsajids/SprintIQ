import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { CalendarRange, Loader2 } from 'lucide-react'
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
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { createSprint } from '../services'
import type { Sprint, SprintStatus } from '../types'

interface CreateSprintDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  projectId: string
  onCreated: (sprint: Sprint) => void
}

export function CreateSprintDialog({
  open,
  onOpenChange,
  projectId,
  onCreated,
}: CreateSprintDialogProps) {
  const [name, setName] = useState('')
  const [goal, setGoal] = useState('')
  const [status, setStatus] = useState<SprintStatus>('PLANNED')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmedName = name.trim()
    if (!trimmedName) {
      setError('Sprint name is required')
      return
    }

    if (startDate && endDate && endDate < startDate) {
      setError('End date cannot be earlier than start date')
      return
    }

    setIsSubmitting(true)
    setError(null)
    try {
      const sprint = await createSprint(projectId, {
        name: trimmedName,
        goal: goal.trim() || null,
        status,
        startDate: startDate || null,
        endDate: endDate || null,
      })
      toast.success('Sprint created', {
        description: `"${sprint.name}" is ready for task assignment.`,
      })
      setName('')
      setGoal('')
      setStatus('PLANNED')
      setStartDate('')
      setEndDate('')
      onOpenChange(false)
      onCreated(sprint)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Failed to create sprint'
      setError(message)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarRange className="w-4 h-4 text-primary" />
            Create Sprint
          </DialogTitle>
          <DialogDescription>
            Plan a sprint with a goal and optional timeframe for this project.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="sprint-name">Sprint Name</Label>
            <Input
              id="sprint-name"
              placeholder="e.g. Sprint 1 — Core Loop"
              value={name}
              onChange={(e) => {
                setName(e.target.value)
                if (error) setError(null)
              }}
              disabled={isSubmitting}
              autoFocus
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="sprint-status">Status</Label>
            <Select
              value={status}
              onValueChange={(val) => setStatus(val as SprintStatus)}
              disabled={isSubmitting}
            >
              <SelectTrigger id="sprint-status" className="w-full">
                <SelectValue placeholder="Select status" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="PLANNED">Planned</SelectItem>
                <SelectItem value="ACTIVE">Active</SelectItem>
                <SelectItem value="COMPLETED">Completed</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="sprint-start">Start Date</Label>
              <Input
                id="sprint-start"
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value)
                  if (error) setError(null)
                }}
                disabled={isSubmitting}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="sprint-end">End Date</Label>
              <Input
                id="sprint-end"
                type="date"
                value={endDate}
                onChange={(e) => {
                  setEndDate(e.target.value)
                  if (error) setError(null)
                }}
                disabled={isSubmitting}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="sprint-goal">
              Goal <span className="text-muted-foreground font-normal">(optional)</span>
            </Label>
            <textarea
              id="sprint-goal"
              rows={2}
              placeholder="What should be shipped by the end of this sprint?"
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              disabled={isSubmitting}
              className="w-full rounded-lg border border-input bg-transparent px-3 py-2 text-sm shadow-xs placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
            />
          </div>

          {error && <p className="text-xs text-destructive">{error}</p>}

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
              Create Sprint
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
