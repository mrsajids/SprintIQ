/* eslint-disable react-refresh/only-export-components */
// Issue detail in four interchangeable layouts: drawer, modal, full page, split view.
// The layout is the user's `issueView` preference (saved in the database).
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Dialog as D } from 'radix-ui'
import { AppWindow, ArrowLeft, Columns2, FileText, PanelRight } from 'lucide-react'
import { cn } from '@/lib/utils'
import type { IssueViewMode } from '@/features/app-config'
import { Button, EmptyState } from '@/design/ui'
import { useShell } from '../shell-context'
import { IssueBody } from './IssueBody'

export const ISSUE_VIEWS: { value: IssueViewMode; label: string; icon: typeof PanelRight; hint: string }[] = [
  { value: 'DRAWER', label: 'Drawer', icon: PanelRight, hint: 'Slides in from the right; the page stays visible' },
  { value: 'MODAL', label: 'Modal', icon: AppWindow, hint: 'A large centered dialog over the page' },
  { value: 'PAGE', label: 'Full page', icon: FileText, hint: 'Opens the issue on its own page' },
  { value: 'SPLIT', label: 'Split view', icon: Columns2, hint: 'List and detail side by side on Issues; drawer elsewhere' },
]

/** Mounted once by the shell: shows `?issue=KEY` as a drawer or modal. */
export function IssueOverlay() {
  const { prefs, openIssueKey, closeIssue } = useShell()
  const { pathname } = useLocation()
  const view = prefs?.issueView ?? 'DRAWER'

  // The full page has its own route; split view is drawn inline by the Issues screen.
  const mode: 'drawer' | 'modal' | null =
    !openIssueKey || pathname.startsWith('/issues/') || (view === 'SPLIT' && pathname === '/issues') ? null : view === 'MODAL' ? 'modal' : 'drawer'

  return (
    <D.Root open={!!mode} onOpenChange={(o) => !o && closeIssue()}>
      <D.Portal>
        <D.Overlay
          className={cn(
            'fixed inset-0 z-40 data-[state=open]:animate-fade-in data-[state=closed]:animate-fade-out',
            mode === 'modal' ? 'bg-overlay backdrop-blur-[2px]' : 'bg-overlay/40',
          )}
        />
        <D.Content
          aria-describedby={undefined}
          onOpenAutoFocus={(e) => e.preventDefault()}
          className={cn(
            'app-shell fixed z-50 flex flex-col overflow-hidden border-line bg-surface shadow-app-xl outline-none',
            mode === 'modal'
              ? 'left-1/2 top-[6vh] h-[88vh] w-[calc(100vw-1.5rem)] max-w-4xl -translate-x-1/2 rounded-xl border data-[state=open]:animate-scale-in data-[state=closed]:animate-scale-out'
              : 'inset-y-0 right-0 w-[560px] max-w-full border-l data-[state=open]:animate-[panel-in_260ms_var(--ease-out-expo)] data-[state=closed]:animate-[panel-out_180ms_ease-in_forwards]',
          )}
        >
          {openIssueKey && mode && <IssueBody key={openIssueKey} issueKey={openIssueKey} mode={mode} onClose={closeIssue} />}
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}

/** `/issues/:issueKey` */
export function IssueFullPage() {
  const { issueKey = '' } = useParams()
  const navigate = useNavigate()
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-4 md:px-8">
      <Button variant="ghost" size="sm" className="-ml-2 mb-2" onClick={() => (window.history.length > 1 ? navigate(-1) : navigate('/issues'))}>
        <ArrowLeft />Back
      </Button>
      <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-app-xs">
        <IssueBody key={issueKey} issueKey={issueKey} mode="page" />
      </div>
    </div>
  )
}

/** Right-hand pane of the Issues screen in split view. */
export function IssueSplitPane() {
  const { openIssueKey, closeIssue } = useShell()
  return (
    <aside className="sticky top-4 hidden h-[calc(100vh-8rem)] w-[460px] shrink-0 overflow-hidden rounded-xl border border-line bg-surface shadow-app-xs lg:flex lg:flex-col">
      {openIssueKey ? (
        <IssueBody key={openIssueKey} issueKey={openIssueKey} mode="split" onClose={closeIssue} />
      ) : (
        <EmptyState className="my-auto" icon={<Columns2 />} title="Select an issue" description="Click any row to see its details here. The list stays where it is." />
      )}
    </aside>
  )
}
