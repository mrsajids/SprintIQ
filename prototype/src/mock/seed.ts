// Deterministic seed generator. All dates are relative to the moment of seeding,
// so the active sprint is always "this week" whenever the prototype is opened fresh.
import type {
  Activity, Comment, DB, Dependency, Issue, IssueType, Milestone, Notification, Priority, Project, Sprint, Workflow,
} from './types'
import { COMMENT_POOL, LABELS, MEMBERS, PROJECTS, ROLES, SUBTASK_POOL, WORKSPACES } from './content'

export const DB_VERSION = 2

const DAY = 86_400_000

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

export const DEFAULT_WORKFLOW: Workflow = {
  id: 'wf-default',
  name: 'Software development',
  statuses: [
    { id: 's-backlog', name: 'Backlog', category: 'backlog', wipLimit: null },
    { id: 's-todo', name: 'To Do', category: 'todo', wipLimit: null },
    { id: 's-progress', name: 'In Progress', category: 'in_progress', wipLimit: 6 },
    { id: 's-review', name: 'In Review', category: 'review', wipLimit: 4 },
    { id: 's-done', name: 'Done', category: 'done', wipLimit: null },
    { id: 's-canceled', name: 'Canceled', category: 'canceled', wipLimit: null },
  ],
  transitions: {
    's-done': ['s-review', 's-progress', 's-todo'],
    's-canceled': ['s-backlog', 's-todo'],
  },
}

export function createSeed(seed = 42): DB {
  const rnd = mulberry32(seed)
  const now = Date.now()
  const startOfToday = new Date(new Date().setHours(0, 0, 0, 0)).getTime()
  const at = (days: number, hour = 9) => new Date(startOfToday + days * DAY + hour * 3_600_000).toISOString()
  const between = (fromMs: number, toMs: number) => new Date(fromMs + rnd() * Math.max(0, toMs - fromMs)).toISOString()
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rnd() * arr.length)]
  const chance = (p: number) => rnd() < p
  function weighted<T extends string>(w: Record<T, number>): T {
    const entries = Object.entries(w) as [T, number][]
    let r = rnd() * entries.reduce((s, [, v]) => s + v, 0)
    for (const [k, v] of entries) {
      if ((r -= v) <= 0) return k
    }
    return entries[0][0]
  }
  function shuffle<T>(arr: T[]): T[] {
    const a = [...arr]
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1))
      ;[a[i], a[j]] = [a[j], a[i]]
    }
    return a
  }

  const members = MEMBERS.map((m, i) => ({ ...m, joinedAt: at(-400 + i * 23) }))
  const projects: Project[] = []
  const issues: Issue[] = []
  const sprints: Sprint[] = []
  const milestones: Milestone[] = []
  const dependencies: Dependency[] = []
  const comments: Comment[] = []

  const descriptionFor = (type: IssueType, title: string, summary?: string) => {
    const t = title.charAt(0).toLowerCase() + title.slice(1)
    switch (type) {
      case 'epic':
        return `${summary ?? ''}\n\nSuccess metrics\n- Adoption tracked in the product analytics dashboard\n- No increase in support tickets for the affected area\n\nOut of scope\n- Enterprise-only variations (tracked separately)`
      case 'story':
        return `As a team member, I want ${t} so that I spend less time on manual coordination.\n\nAcceptance criteria\n- Works in light and dark themes\n- Keyboard accessible, with visible focus states\n- Covered by an end-to-end test\n- Analytics event fired on success`
      case 'bug':
        return `Steps to reproduce\n1. Sign in as a regular member\n2. Go to the affected screen\n3. ${title}\n\nExpected\nThe screen behaves as specified in the design.\n\nActual\nThe issue above occurs. Seen by 3 customers this week (see linked tickets).\n\nEnvironment\nChrome 131 · macOS 15 · Production`
      case 'subtask':
        return `Part of the parent story. ${title}.`
      default:
        return `Context\n${title} is required before the next release.\n\nDefinition of done\n- Change is merged behind the existing flag\n- Docs and runbook updated\n- Reviewed by one other engineer`
    }
  }

  const statusFor = (bucket: 'doneSprint' | 'active' | 'planned' | 'backlog' | 'kanbanDone'): string => {
    switch (bucket) {
      case 'doneSprint':
        return chance(0.05) ? 's-canceled' : 's-done'
      case 'kanbanDone':
        return 's-done'
      case 'active':
        return weighted({ 's-done': 40, 's-review': 15, 's-progress': 27, 's-todo': 18 })
      case 'planned':
        return 's-todo'
      case 'backlog':
        return weighted({ 's-backlog': 70, 's-todo': 30 })
    }
  }

  const priorityFor = (type: IssueType): Priority =>
    type === 'bug'
      ? weighted<Priority>({ urgent: 18, high: 40, medium: 30, low: 10, none: 2 })
      : weighted<Priority>({ urgent: 3, high: 20, medium: 42, low: 25, none: 10 })

  PROJECTS.forEach((ps, pIndex) => {
    const pid = `p-${ps.project.key.toLowerCase()}`
    const { startIn, targetIn, ...rest } = ps.project
    // Project roles: the lead is Project Lead, the QA engineer is QA Tester; everyone else inherits.
    const memberRoles: Record<string, string> = {}
    if (rest.leadId !== 'm1') memberRoles[rest.leadId] = 'project-lead'
    if (rest.memberIds.includes('m8')) memberRoles.m8 = 'qa'
    if (rest.key === 'PAY' && rest.memberIds.includes('m6')) memberRoles.m6 = 'Viewer'
    const project: Project = { ...rest, id: pid, startDate: at(startIn), targetDate: at(targetIn), createdAt: at(startIn - 7), memberRoles }
    projects.push(project)

    const assignable = project.memberIds.filter((id) => members.find((m) => m.id === id)?.role !== 'Viewer')
    let keyNo = ps.keyStart
    const nextKey = () => `${project.key}-${keyNo++}`

    // Sprints: two completed, one active, one planned. Staggered per project.
    const pSprints: Record<'a' | 'b' | 'active' | 'planned', Sprint | null> = { a: null, b: null, active: null, planned: null }
    if (ps.sprintStart !== null) {
      const off = -pIndex % 4
      const mk = (n: number, startDay: number, state: Sprint['state'], goal: string): Sprint => ({
        id: `sp-${project.key.toLowerCase()}-${n}`,
        projectId: pid,
        name: `${project.key} Sprint ${n}`,
        goal,
        state,
        startDate: at(startDay),
        endDate: at(startDay + 14, 17),
        committedPoints: null,
        completedAt: state === 'completed' ? at(startDay + 14, 17) : null,
      })
      const n = ps.sprintStart
      pSprints.a = mk(n, -35 + off, 'completed', ps.goals[0])
      pSprints.b = mk(n + 1, -21 + off, 'completed', ps.goals[1])
      pSprints.active = mk(n + 2, -7 + off, 'active', ps.goals[2])
      pSprints.planned = mk(n + 3, 7 + off, 'planned', ps.goals[3])
      sprints.push(pSprints.a, pSprints.b, pSprints.active, pSprints.planned)
    }

    const isKanbanDone = project.health === 'completed'

    const makeIssue = (type: IssueType, title: string, extra: Partial<Issue> = {}): Issue => {
      const created = between(startOfToday - 70 * DAY, startOfToday - 2 * DAY)
      return {
        id: `i-${project.key.toLowerCase()}-${keyNo}`,
        key: nextKey(),
        projectId: pid,
        type,
        title,
        description: descriptionFor(type, title),
        statusId: 's-backlog',
        priority: priorityFor(type),
        assigneeId: null,
        reporterId: pick(project.memberIds),
        sprintId: null,
        epicId: null,
        parentId: null,
        labels: shuffle(ps.labels).slice(0, Math.floor(rnd() * 3)),
        estimate: null,
        rank: 0,
        startDate: null,
        dueDate: null,
        createdAt: created,
        updatedAt: between(new Date(created).getTime(), now),
        completedAt: null,
        ...extra,
      }
    }

    // Epics
    const epicIssues = ps.epics.map((e, ei) => {
      const start = -42 + ei * 16 + Math.floor(rnd() * 6) + (isKanbanDone ? -60 : 0)
      const epic = makeIssue('epic', e.title, {
        description: descriptionFor('epic', e.title, e.summary),
        priority: ei === 0 ? 'high' : weighted<Priority>({ urgent: 0, high: 30, medium: 50, low: 20, none: 0 }),
        assigneeId: project.leadId,
        startDate: at(start),
        dueDate: at(start + 34 + Math.floor(rnd() * 22)),
        labels: [],
      })
      issues.push(epic)
      return epic
    })

    // Work items: children of epics + loose items
    const work: Issue[] = []
    ps.epics.forEach((e, ei) => {
      e.children.forEach(([type, title]) => work.push(makeIssue(type, title, { epicId: epicIssues[ei].id })))
    })
    ps.loose.forEach(([type, title]) => work.push(makeIssue(type, title)))

    // Distribute into sprints / backlog
    const order = shuffle(work)
    order.forEach((issue, i) => {
      const frac = i / order.length
      let bucket: 'doneSprint' | 'active' | 'planned' | 'backlog' | 'kanbanDone'
      let sprint: Sprint | null = null
      if (isKanbanDone) bucket = 'kanbanDone'
      else if (frac < 0.18) { bucket = 'doneSprint'; sprint = pSprints.a }
      else if (frac < 0.36) { bucket = 'doneSprint'; sprint = pSprints.b }
      else if (frac < 0.68) { bucket = 'active'; sprint = pSprints.active }
      else if (frac < 0.82) { bucket = 'planned'; sprint = pSprints.planned }
      else bucket = 'backlog'

      issue.sprintId = sprint?.id ?? null
      issue.statusId = statusFor(bucket)
      issue.estimate = bucket === 'backlog' && chance(0.35) ? null : pick([1, 2, 3, 3, 5, 5, 8])
      const currentUserBias = bucket === 'active' && project.memberIds.includes('m1') && chance(0.08)
      issue.assigneeId = currentUserBias ? 'm1' : bucket === 'backlog' && chance(0.4) ? null : pick(assignable)
      if (sprint) {
        issue.startDate = sprint.startDate
        issue.dueDate = sprint.endDate
        const s = new Date(sprint.startDate).getTime()
        issue.createdAt = between(s - 20 * DAY, s - DAY)
        issue.updatedAt = between(s, Math.min(now, new Date(sprint.endDate).getTime()))
      }
      if (issue.statusId === 's-done') {
        const s = sprint ? new Date(sprint.startDate).getTime() : startOfToday - 80 * DAY
        const e = sprint ? Math.min(now - 3_600_000, new Date(sprint.endDate).getTime()) : startOfToday - 14 * DAY
        issue.completedAt = between(s + DAY / 2, e)
        issue.updatedAt = issue.completedAt
      }
    })

    // Subtasks for the first story of each epic (not for the finished project)
    const subtasks: Issue[] = []
    if (!isKanbanDone) {
      ps.epics.forEach((_, ei) => {
        const parent = work.find((w) => w.epicId === epicIssues[ei].id && w.type === 'story')
        if (!parent) return
        const count = 2 + Math.floor(rnd() * 3)
        shuffle(SUBTASK_POOL).slice(0, count).forEach((title) => {
          const done = parent.statusId === 's-done' || (parent.sprintId && chance(0.4))
          const st = done ? 's-done' : parent.statusId === 's-backlog' ? 's-backlog' : pick(['s-todo', 's-progress'])
          subtasks.push(makeIssue('subtask', title, {
            parentId: parent.id,
            epicId: parent.epicId,
            sprintId: parent.sprintId,
            statusId: st,
            priority: parent.priority,
            assigneeId: parent.assigneeId ?? pick(assignable),
            estimate: pick([1, 1, 2]),
            labels: [],
            startDate: parent.startDate,
            dueDate: parent.dueDate,
            createdAt: parent.createdAt,
            updatedAt: parent.updatedAt,
            completedAt: st === 's-done' ? parent.completedAt ?? parent.updatedAt : null,
          }))
        })
      })
    }

    // Ranking: higher priority first, then shuffled
    const pw: Record<Priority, number> = { urgent: 0, high: 1, medium: 2, low: 3, none: 4 }
    ;[...work].sort((x, y) => pw[x.priority] - pw[y.priority] + (rnd() - 0.5) * 2.2).forEach((iss, i) => (iss.rank = (i + 1) * 1000))
    subtasks.forEach((s, i) => (s.rank = (i + 1) * 1000))
    epicIssues.forEach((e, i) => (e.rank = (i + 1) * 1000))

    // Epic status derived from children
    epicIssues.forEach((epic) => {
      const kids = work.filter((w) => w.epicId === epic.id)
      const done = kids.filter((k) => k.statusId === 's-done' || k.statusId === 's-canceled').length
      const started = kids.some((k) => k.statusId !== 's-backlog' && k.statusId !== 's-todo')
      epic.statusId = kids.length && done === kids.length ? 's-done' : started ? 's-progress' : 's-todo'
      if (epic.statusId === 's-done') epic.completedAt = kids.map((k) => k.completedAt ?? '').sort().at(-1) || null
    })

    issues.push(...work, ...subtasks)

    // Committed points for completed sprints (completed + some carried over scope)
    for (const sp of [pSprints.a, pSprints.b]) {
      if (!sp) continue
      const pts = work.filter((w) => w.sprintId === sp.id).reduce((s, w) => s + (w.estimate ?? 0), 0)
      sp.committedPoints = pts + pick([0, 3, 5, 8])
    }
    if (pSprints.active) {
      pSprints.active.committedPoints = work.filter((w) => w.sprintId === pSprints.active!.id).reduce((s, w) => s + (w.estimate ?? 0), 0)
    }

    ps.milestones.forEach(([name, d], mi) => milestones.push({ id: `ms-${project.key.toLowerCase()}-${mi}`, projectId: pid, name, date: at(d), done: d < 0 }))
    if (epicIssues.length > 1) dependencies.push({ id: `dep-${pid}-0`, fromId: epicIssues[0].id, toId: epicIssues[1].id })
    if (epicIssues.length > 2) dependencies.push({ id: `dep-${pid}-1`, fromId: epicIssues[1].id, toId: epicIssues[2].id })
  })

  // Comments on active / recent work
  const activeIds = new Set(sprints.filter((s) => s.state === 'active').map((s) => s.id))
  issues
    .filter((i) => i.sprintId && activeIds.has(i.sprintId) && i.type !== 'subtask')
    .forEach((iss) => {
      if (!chance(0.45)) return
      const n = 1 + Math.floor(rnd() * 3)
      const project = projects.find((p) => p.id === iss.projectId)!
      for (let k = 0; k < n; k++) {
        comments.push({
          id: `c-${iss.id}-${k}`,
          issueId: iss.id,
          authorId: pick(project.memberIds),
          body: pick(COMMENT_POOL),
          createdAt: between(new Date(iss.createdAt).getTime(), now - 3_600_000),
        })
      }
    })

  // Activity feed (last 6 days)
  const statusName = (id: string) => DEFAULT_WORKFLOW.statuses.find((s) => s.id === id)?.name ?? id
  const activity: Activity[] = []
  const recent = shuffle(issues.filter((i) => i.sprintId && activeIds.has(i.sprintId))).slice(0, 48)
  recent.forEach((iss, i) => {
    const actorId = iss.assigneeId ?? iss.reporterId
    const when = between(now - 6 * DAY, now - 10 * 60_000)
    let verb: Activity['verb']
    let detail: string
    if (iss.statusId === 's-done') { verb = 'completed'; detail = 'moved to Done' }
    else if (iss.statusId === 's-review') { verb = 'moved'; detail = 'In Progress → In Review' }
    else if (iss.statusId === 's-progress') { verb = 'moved'; detail = 'To Do → In Progress' }
    else if (i % 3 === 0) { verb = 'commented'; detail = pick(COMMENT_POOL) }
    else if (i % 3 === 1) { verb = 'assigned'; detail = `assigned to ${members.find((m) => m.id === iss.assigneeId)?.name ?? 'nobody'}` }
    else { verb = 'prioritized'; detail = `priority set to ${iss.priority}` }
    activity.push({ id: `a-${i}`, actorId, verb, issueId: iss.id, projectId: iss.projectId, detail: detail ?? statusName(iss.statusId), createdAt: when })
  })
  sprints.filter((s) => s.state === 'active').forEach((s, i) => {
    const p = projects.find((pp) => pp.id === s.projectId)!
    activity.push({ id: `a-sp-${i}`, actorId: p.leadId, verb: 'started_sprint', issueId: null, projectId: p.id, detail: s.name, createdAt: s.startDate })
  })
  activity.sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  // Notifications for the current user
  const mine = issues.filter((i) => i.assigneeId === 'm1' && i.type !== 'epic')
  const n = (k: number) => mine[k % Math.max(1, mine.length)]
  const notifications: Notification[] = [
    { id: 'n1', actorId: 'm2', text: `mentioned you in ${n(0)?.key}: “can you double-check the empty state copy?”`, issueId: n(0)?.id ?? null, createdAt: new Date(now - 14 * 60_000).toISOString(), read: false },
    { id: 'n2', actorId: 'm6', text: `assigned you ${n(1)?.key} · ${n(1)?.title}`, issueId: n(1)?.id ?? null, createdAt: new Date(now - 2 * 3_600_000).toISOString(), read: false },
    { id: 'n3', actorId: 'm8', text: `reopened ${n(2)?.key} — failing on Safari 18`, issueId: n(2)?.id ?? null, createdAt: new Date(now - 5 * 3_600_000).toISOString(), read: false },
    { id: 'n4', actorId: 'm3', text: `approved your PR linked to ${n(3)?.key}`, issueId: n(3)?.id ?? null, createdAt: new Date(now - 26 * 3_600_000).toISOString(), read: true },
    { id: 'n5', actorId: 'm5', text: 'started MOB Sprint 15', issueId: null, createdAt: new Date(now - 50 * 3_600_000).toISOString(), read: true },
    { id: 'n6', actorId: 'm4', text: `commented on ${n(4)?.key}: “Figma is updated, ready for dev.”`, issueId: n(4)?.id ?? null, createdAt: new Date(now - 74 * 3_600_000).toISOString(), read: true },
  ]

  return {
    version: DB_VERSION,
    seededAt: new Date(now).toISOString(),
    currentUserId: 'm1',
    workspaceId: 'w1',
    workspaces: WORKSPACES,
    members,
    projects,
    workflow: DEFAULT_WORKFLOW,
    issues,
    sprints,
    milestones,
    dependencies,
    comments,
    activity,
    notifications,
    labels: LABELS,
    roles: ROLES,
  }
}
