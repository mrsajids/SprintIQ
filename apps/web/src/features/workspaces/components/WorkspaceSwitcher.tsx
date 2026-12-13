import { Building2, Plus, UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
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
      <Select
        value={activeWorkspaceId ?? undefined}
        onValueChange={onSelectWorkspace}
        disabled={isLoading || workspaces.length === 0}
      >
        <SelectTrigger size="sm" aria-label="Select workspace" className="min-w-[180px] bg-card font-semibold">
          <div className="flex items-center gap-2 truncate">
            <Building2 className="w-3.5 h-3.5 text-primary shrink-0" />
            <SelectValue placeholder={workspaces.length === 0 ? 'No workspaces' : 'Select workspace'} />
          </div>
        </SelectTrigger>
        <SelectContent>
          {workspaces.map((ws) => (
            <SelectItem key={ws.id} value={ws.id}>
              <span className="flex items-center justify-between gap-2 w-full">
                <span>{ws.name}</span>
                <Badge variant="outline" className="text-[10px] py-0 px-1.5 font-mono">
                  {ws.role}
                </Badge>
              </span>
            </SelectItem>
          ))}
        </SelectContent>
      </Select>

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
