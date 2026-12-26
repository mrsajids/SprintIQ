// Issue detail in four interchangeable layouts: drawer, modal, full page, split view.
// The mode is chosen in Settings → General (<IssueViewSetting />) and remembered in UI state.
import { useEffect } from 'react'
import { useLocation, useNavigate, useParams } from 'react-router-dom'
import { Dialog as D } from 'radix-ui'
import { AppWindow, ArrowLeft, Columns2, FileText, PanelRight } from 'lucide-react'
import { useStore } from '@/store/store'
import { useUi, type IssueView } from '@/store/ui'
import { cn } from '@/lib/utils'
import { IssueBody } from './IssueBody'
import { Button, EmptyState } from '@/design/ui'

/* ------------------------------ Mode switch ------------------------------ */

const MODES: { value: IssueView; label: string; icon: typeof PanelRight; hint: string }[] = [
  { value: 'drawer', label: 'Drawer', icon: PanelRight, hint: 'Slides in from the right, page stays visible' },
  { value: 'modal', label: 'Modal', icon: AppWindow, hint: 'A large centered dialog over the page' },
  { value: 'page', label: 'Full page', icon: FileText, hint: 'Opens the issue on its own page with a Back button' },
  { value: 'split', label: 'Split view', icon: Columns2, hint: 'List and detail side by side on the Issues screen; drawer elsewhere' },
]

/** Settings control: pick how issues open. */
export function IssueViewSetting() {
  const { issueView, setIssueView } = useUi()
  return (
    <div role="radiogroup" aria-label="Open issues as" className="grid gap-2 sm:grid-cols-2">
      {MODES.map((m) => {
        const on = issueView === m.value
        return (
          <button
            key={m.value}
            role="radio"
            aria-checked={on}
            onClick={() => setIssueView(m.value)}
            className={cn(
              'flex items-start gap-3 rounded-lg border p-3 text-left transition-all',
              on ? 'border-primary bg-primary-soft ring-1 ring-primary' : 'border-line hover:border-line-strong hover:bg-subtle/50',
            )}
          >
            <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-md border', on ? 'border-primary/30 bg-surface text-primary' : 'border-line text-fg-3')}>
              <m.icon className="size-4" />
            </span>
            <span className="min-w-0">
              <span className="block text-[13px] font-semibold">{m.label}</span>
              <span className="block text-xs text-fg-2">{m.hint}</span>
            </span>
          </button>
        )
      })}
    </div>
  )
}

/* --------------------------- Global controller --------------------------- */

/** Renders the drawer / modal, or redirects to the full page, for the issue in UI state. */
export function IssueDetail() {
  const { lk } = useStore()
  const { issueId, openIssue, issueView } = useUi()
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const issue = issueId ? lk.issue.get(issueId) : undefined
  const onIssuesList = pathname === '/issues'

  useEffect(() => {
    if (issue && issueView === 'page') {
      navigate(`/issues/${issue.key}`)
      openIssue(null)
    }
  }, [issue, issueView, navigate, openIssue])

  // Split view is rendered inline by the Issues screen; elsewhere it falls back to the drawer.
  const mode: 'drawer' | 'modal' | null =
    !issue || issueView === 'page' || (issueView === 'split' && onIssuesList) ? null : issueView === 'modal' ? 'modal' : 'drawer'

  return (
    <D.Root open={!!mode} onOpenChange={(o) => !o && openIssue(null)}>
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
            'fixed z-50 flex flex-col overflow-hidden border-line bg-surface shadow-xl outline-none',
            mode === 'modal'
              ? 'left-1/2 top-[6vh] h-[88vh] w-[calc(100vw-1.5rem)] max-w-4xl -translate-x-1/2 rounded-xl border data-[state=open]:animate-scale-in data-[state=closed]:animate-scale-out'
              : 'inset-y-0 right-0 w-[560px] max-w-full border-l data-[state=open]:animate-[panel-in_260ms_var(--ease-out-expo)] data-[state=closed]:animate-[panel-out_180ms_ease-in_forwards]',
          )}
        >
          {issue && mode && <IssueBody issue={issue} mode={mode} onClose={() => openIssue(null)} />}
        </D.Content>
      </D.Portal>
    </D.Root>
  )
}

/* ------------------------------ Full page ------------------------------- */

export function IssuePage() {
  const { key } = useParams()
  const { lk } = useStore()
  const navigate = useNavigate()
  const issue = key ? lk.issueByKey.get(key) : undefined
  if (!issue) return <EmptyState title="Issue not found" description={`There is no issue with key ${key}.`} />
  return (
    <div className="mx-auto w-full max-w-6xl px-4 pb-10 pt-4 md:px-8">
      <Button variant="ghost" size="sm" className="-ml-2 mb-2" onClick={() => navigate(-1)}><ArrowLeft />Back</Button>
      <div className="overflow-hidden rounded-xl border border-line bg-surface shadow-xs">
        <IssueBody issue={issue} mode="page" />
      </div>
    </div>
  )
}

/* ---------------------------- Split view pane ---------------------------- */

export function IssueSplitPane() {
  const { lk } = useStore()
  const { issueId, openIssue } = useUi()
  const issue = issueId ? lk.issue.get(issueId) : undefined
  return (
    <aside className="sticky top-4 hidden h-[calc(100vh-8rem)] w-[460px] shrink-0 overflow-hidden rounded-xl border border-line bg-surface shadow-xs lg:flex lg:flex-col">
      {issue ? (
        <IssueBody key={issue.id} issue={issue} mode="split" onClose={() => openIssue(null)} />
      ) : (
        <EmptyState className="my-auto" icon={<Columns2 />} title="Select an issue" description="Click any row to see its details here. The list stays where it is." />
      )}
    </aside>
  )
}
