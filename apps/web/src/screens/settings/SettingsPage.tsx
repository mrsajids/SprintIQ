import { useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { toast } from 'sonner'
import { Lock } from 'lucide-react'
import { useWorkspaceConfig, type WorkspaceConfig } from '@/features/app-config'
import { useSettingsActions } from '@/features/settings'
import { Button, Field, Input, Skeleton, Tabs, TabsList, TabsTrigger } from '@/design/ui'
import { useShell } from '@/shell/shell-context'
import { Page } from '../common'
import { IssueTypeSettings, LabelSettings, PrioritySettings } from './CatalogSettings'
import { WorkflowSettings } from './WorkflowSettings'
import { Section, fail, selectCls } from './parts'

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const TABS = [
  { id: 'general', label: 'General' }, { id: 'workflow', label: 'Workflow' }, { id: 'types', label: 'Issue types' },
  { id: 'priorities', label: 'Priorities' }, { id: 'labels', label: 'Labels' },
] as const
type TabId = (typeof TABS)[number]['id']

function GeneralSettings({ config, canEdit }: { config: WorkspaceConfig; canEdit: boolean }) {
  const actions = useSettingsActions(config.workspace.id)
  const saved = { name: config.workspace.name, defaultSprintDays: 14, weekStartsOn: 1, timezone: 'UTC', ...config.workspace.settings }
  const [draft, setDraft] = useState(saved)
  const zones = useMemo(() => {
    const list = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : ['UTC']
    return list.includes(draft.timezone) ? list : [draft.timezone, ...list]
  }, [draft.timezone])
  const dirty = (Object.keys(saved) as (keyof typeof saved)[]).some((k) => draft[k] !== saved[k])
  const save = (e: React.FormEvent) => {
    e.preventDefault()
    const patch = Object.fromEntries((Object.keys(saved) as (keyof typeof saved)[]).filter((k) => draft[k] !== saved[k]).map((k) => [k, draft[k]]))
    actions.saveSettings.mutate(patch, { onSuccess: () => toast.success('Settings saved'), onError: fail })
  }
  return (
    <Section title="Workspace" description="The name everyone sees, and the defaults new sprints and calendars use.">
      <form onSubmit={save} className="grid max-w-xl gap-4">
        <fieldset disabled={!canEdit} className="contents">
          <Field label="Workspace name" htmlFor="ws-name">
            <Input id="ws-name" value={draft.name} maxLength={80} onChange={(e) => setDraft({ ...draft, name: e.target.value })} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Default sprint length" hint="Days, used when a sprint is created without dates" htmlFor="ws-sprint">
              <Input id="ws-sprint" type="number" min={1} max={60} value={draft.defaultSprintDays}
                onChange={(e) => setDraft({ ...draft, defaultSprintDays: Math.round(Number(e.target.value)) })} />
            </Field>
            <Field label="Week starts on" htmlFor="ws-week">
              <select id="ws-week" className={`${selectCls} h-9 w-full`} value={draft.weekStartsOn} onChange={(e) => setDraft({ ...draft, weekStartsOn: Number(e.target.value) })}>
                {DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}
              </select>
            </Field>
          </div>
          <Field label="Timezone" htmlFor="ws-tz">
            <select id="ws-tz" className={`${selectCls} h-9 w-full`} value={draft.timezone} onChange={(e) => setDraft({ ...draft, timezone: e.target.value })}>
              {zones.map((z) => <option key={z} value={z}>{z}</option>)}
            </select>
          </Field>
        </fieldset>
        {canEdit && (
          <div className="flex gap-2">
            <Button type="submit" size="sm" disabled={!dirty || !draft.name.trim() || actions.saveSettings.isPending}>Save changes</Button>
            {dirty && <Button type="button" size="sm" variant="ghost" onClick={() => setDraft(saved)}>Discard</Button>}
          </div>
        )}
      </form>
    </Section>
  )
}

export function SettingsPage() {
  const { workspace, can } = useShell()
  const { data: config, isLoading } = useWorkspaceConfig(workspace?.id)
  const [params, setParams] = useSearchParams()
  const tab = (TABS.some((t) => t.id === params.get('tab')) ? params.get('tab') : 'general') as TabId
  const canConfigure = can('workflow.edit')
  const canManage = can('member.manage')
  const locked = tab === 'general' ? !canManage : !canConfigure

  return (
    <Page title="Settings" description={<>Workspace configuration. Roles and permissions live on the <Link to="/team" className="text-primary hover:underline">Team</Link> page.</>}
      toolbar={
        <Tabs value={tab} onValueChange={(v) => setParams(v === 'general' ? {} : { tab: v }, { replace: true })}>
          <TabsList variant="underline">{TABS.map((t) => <TabsTrigger key={t.id} value={t.id}>{t.label}</TabsTrigger>)}</TabsList>
        </Tabs>
      }>
      {locked && (
        <p className="mb-4 flex items-center gap-2 rounded-lg border border-line bg-subtle/60 px-3 py-2 text-[13px] text-fg-2">
          <Lock className="size-3.5 text-fg-3" />
          {tab === 'general' ? 'Only people who can manage members can change these settings.' : 'Only people who can edit workflows can change these settings.'} You can still view them.
        </p>
      )}
      {isLoading || !config ? <Skeleton className="h-64 w-full rounded-xl" /> : (
        <div className="max-w-5xl">
          {tab === 'general' && <GeneralSettings key={config.workspace.id + JSON.stringify(config.workspace.settings) + config.workspace.name} config={config} canEdit={canManage} />}
          {tab === 'workflow' && <WorkflowSettings config={config} canEdit={canConfigure} />}
          {tab === 'types' && <IssueTypeSettings config={config} canEdit={canConfigure} />}
          {tab === 'priorities' && <PrioritySettings config={config} canEdit={canConfigure} />}
          {tab === 'labels' && <LabelSettings config={config} canEdit={canConfigure} canCreate={can('issue.edit')} />}
        </div>
      )}
    </Page>
  )
}
