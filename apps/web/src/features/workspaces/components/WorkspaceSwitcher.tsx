import { Building2, Plus, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import type { WorkspaceSummary } from '../types'

interface WorkspaceSwitcherProps {
  workspaces: WorkspaceSummary[]
  activeWorkspaceId: string | null
  onSelectWorkspace: (workspaceId: string) => void
  onOpenCreate: () => void
  onOpenInvite: () => void
  isLoading?: boolean
}

export function WorkspaceSwitcher({
  workspaces,
  activeWorkspaceId,
  onSelectWorkspace,
  onOpenCreate,
  onOpenInvite,
  isLoading = false,
}: WorkspaceSwitcherProps) {
  return (
    <div className="flex items-center gap-2">
      <div className="relative flex items-center">
        <Building2 className="w-3.5 h-3.5 text-primary absolute left-2.5 pointer-events-none" />
        <select
          aria-label="Select workspace"
          value={activeWorkspaceId ?? ''}
          onChange={(e) => onSelectWorkspace(e.target.value)}
          disabled={isLoading || workspaces.length === 0}
          className="h-8 pl-8 pr-7 rounded-md border border-border bg-card text-xs font-semibold text-foreground focus:outline-none focus:ring-2 focus:ring-ring disabled:opacity-50 cursor-pointer"
        >
          {workspaces.length === 0 ? (
            <option value="">No workspaces</option>
          ) : (
            workspaces.map((ws) => (
              <option key={ws.id} value={ws.id}>
                {ws.name} ({ws.role})
              </option>
            ))
          )}
        </select>
      </div>

      <Button
        variant="outline"
        size="sm"
        onClick={onOpenCreate}
        className="h-8 text-xs font-medium gap-1 cursor-pointer"
        title="Create workspace"
      >
        <Plus className="w-3.5 h-3.5" />
        <span className="hidden md:inline">New Workspace</span>
      </Button>

      {activeWorkspaceId && (
        <Button
          variant="outline"
          size="sm"
          onClick={onOpenInvite}
          className="h-8 text-xs font-medium gap-1 cursor-pointer"
          title="Invite member to workspace"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span className="hidden md:inline">Invite</span>
        </Button>
      )}
    </div>
  )
}
