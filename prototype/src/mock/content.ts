// Hand-written sample content. Kept separate from the generator so it is easy to edit.
import type { IssueType, Member, Project, Label, Workspace, RoleDef, Permission } from './types'

type Child = [IssueType, string]
export interface EpicSeed {
  title: string
  summary: string
  children: Child[]
}
export interface ProjectSeed {
  project: Omit<Project, 'id' | 'startDate' | 'targetDate' | 'createdAt' | 'memberRoles'> & { startIn: number; targetIn: number }
  keyStart: number
  sprintStart: number | null // first sprint number, null = kanban (no sprints)
  goals: string[]
  labels: string[]
  epics: EpicSeed[]
  loose: Child[]
  milestones: Array<[string, number]> // name, days from today
}

export const WORKSPACES: Workspace[] = [
  { id: 'w1', name: 'Lumen Labs', plan: 'Business', color: '#6366f1' },
  { id: 'w2', name: 'Lumen Sandbox', plan: 'Team', color: '#10b981' },
  { id: 'w3', name: 'Side Projects', plan: 'Free', color: '#f59e0b' },
]

export const MEMBERS: Omit<Member, 'joinedAt'>[] = [
  { id: 'm1', name: 'Sam Rivera', email: 'sam@lumenlabs.dev', title: 'Engineering Manager', role: 'Owner', color: '#6366f1', presence: 'online', timezone: 'UTC+1 · Berlin', capacity: 13 },
  { id: 'm2', name: 'Priya Nair', email: 'priya@lumenlabs.dev', title: 'Senior Frontend Engineer', role: 'Admin', color: '#ec4899', presence: 'online', timezone: 'UTC+5:30 · Bengaluru', capacity: 13 },
  { id: 'm3', name: 'Marcus Chen', email: 'marcus@lumenlabs.dev', title: 'Staff Backend Engineer', role: 'Admin', color: '#0ea5e9', presence: 'away', timezone: 'UTC-8 · San Francisco', capacity: 13 },
  { id: 'm4', name: 'Elena Petrova', email: 'elena@lumenlabs.dev', title: 'Lead Product Designer', role: 'Member', color: '#a855f7', presence: 'online', timezone: 'UTC+2 · Sofia', capacity: 10 },
  { id: 'm5', name: 'Jonas Weber', email: 'jonas@lumenlabs.dev', title: 'Mobile Engineer', role: 'Member', color: '#10b981', presence: 'offline', timezone: 'UTC+1 · Hamburg', capacity: 13 },
  { id: 'm6', name: 'Aisha Bello', email: 'aisha@lumenlabs.dev', title: 'Product Manager', role: 'Admin', color: '#f59e0b', presence: 'online', timezone: 'UTC+0 · London', capacity: 5 },
  { id: 'm7', name: 'Diego Alvarez', email: 'diego@lumenlabs.dev', title: 'Backend Engineer', role: 'Member', color: '#ef4444', presence: 'online', timezone: 'UTC-5 · Bogotá', capacity: 13 },
  { id: 'm8', name: 'Hana Kobayashi', email: 'hana@lumenlabs.dev', title: 'QA Engineer', role: 'Member', color: '#14b8a6', presence: 'away', timezone: 'UTC+9 · Tokyo', capacity: 10 },
  { id: 'm9', name: 'Tom Becker', email: 'tom@lumenlabs.dev', title: 'DevOps Engineer', role: 'Member', color: '#64748b', presence: 'offline', timezone: 'UTC+1 · Vienna', capacity: 8 },
  { id: 'm10', name: 'Lina Haddad', email: 'lina@lumenlabs.dev', title: 'Data Engineer', role: 'Member', color: '#06b6d4', presence: 'online', timezone: 'UTC+3 · Amman', capacity: 13 },
  { id: 'm11', name: 'Noah Williams', email: 'noah@lumenlabs.dev', title: 'Frontend Engineer', role: 'Member', color: '#8b5cf6', presence: 'online', timezone: 'UTC-5 · New York', capacity: 13 },
  { id: 'm12', name: 'Ravi Patel', email: 'ravi@lumenlabs.dev', title: 'Head of Sales', role: 'Viewer', color: '#f97316', presence: 'offline', timezone: 'UTC+4 · Dubai', capacity: 0 },
]

/** Permission catalogue, grouped by where it applies. */
export const PERMISSIONS: { id: Permission; label: string; description: string; scope: 'Workspace' | 'Project' }[] = [
  { id: 'project.create', label: 'Create projects', description: 'Start new projects in the workspace', scope: 'Workspace' },
  { id: 'member.invite', label: 'Invite members', description: 'Send invitations to new people', scope: 'Workspace' },
  { id: 'member.manage', label: 'Manage members & roles', description: 'Change roles, remove members, edit roles', scope: 'Workspace' },
  { id: 'workflow.edit', label: 'Edit workflows', description: 'Add, rename and reorder statuses', scope: 'Workspace' },
  { id: 'settings.billing', label: 'Billing', description: 'Change plan and payment details', scope: 'Workspace' },
  { id: 'project.delete', label: 'Delete project', description: 'Archive or delete the project', scope: 'Project' },
  { id: 'issue.create', label: 'Create issues', description: 'Create issues and subtasks', scope: 'Project' },
  { id: 'issue.edit', label: 'Edit issues', description: 'Change fields, status and assignee', scope: 'Project' },
  { id: 'issue.delete', label: 'Delete issues', description: 'Permanently remove issues', scope: 'Project' },
  { id: 'sprint.manage', label: 'Manage sprints', description: 'Create, start and complete sprints', scope: 'Project' },
]

const ALL: Permission[] = PERMISSIONS.map((p) => p.id)

export const ROLES: RoleDef[] = [
  { id: 'Owner', name: 'Owner', description: 'Full access to everything, including billing. One per workspace.', color: '#6366f1', permissions: ALL, builtIn: true },
  { id: 'Admin', name: 'Admin', description: 'Manages people, projects and workflows. No billing access.', color: '#0ea5e9', permissions: ALL.filter((p) => p !== 'settings.billing'), builtIn: true },
  { id: 'Member', name: 'Member', description: 'Day-to-day work: create and edit issues, run sprints.', color: '#64748b', permissions: ['member.invite', 'issue.create', 'issue.edit', 'sprint.manage'], builtIn: true },
  { id: 'Viewer', name: 'Viewer', description: 'Read-only access. Good for stakeholders.', color: '#a1a1aa', permissions: [], builtIn: true },
  { id: 'project-lead', name: 'Project Lead', description: 'Owns a project: plans sprints, manages its issues and members.', color: '#f59e0b', permissions: ['member.invite', 'project.delete', 'issue.create', 'issue.edit', 'issue.delete', 'sprint.manage'], builtIn: false },
  { id: 'qa', name: 'QA Tester', description: 'Files and updates bugs, but does not plan sprints.', color: '#14b8a6', permissions: ['issue.create', 'issue.edit'], builtIn: false },
]

export const LABELS: Label[] = [
  { id: 'frontend', name: 'frontend', color: '#6366f1' },
  { id: 'backend', name: 'backend', color: '#0ea5e9' },
  { id: 'api', name: 'api', color: '#14b8a6' },
  { id: 'ux', name: 'ux', color: '#a855f7' },
  { id: 'performance', name: 'performance', color: '#f59e0b' },
  { id: 'security', name: 'security', color: '#ef4444' },
  { id: 'tech-debt', name: 'tech-debt', color: '#64748b' },
  { id: 'customer', name: 'customer', color: '#ec4899' },
  { id: 'ios', name: 'ios', color: '#71717a' },
  { id: 'android', name: 'android', color: '#22c55e' },
  { id: 'infra', name: 'infra', color: '#0891b2' },
  { id: 'docs', name: 'docs', color: '#84cc16' },
  { id: 'a11y', name: 'a11y', color: '#8b5cf6' },
  { id: 'data', name: 'data', color: '#06b6d4' },
]

export const SUBTASK_POOL = [
  'Design review',
  'API endpoint & validation',
  'Frontend implementation',
  'Unit and integration tests',
  'QA on staging',
  'Update help center docs',
  'Analytics events',
]

export const COMMENT_POOL = [
  'Shipping this behind a feature flag first so we can roll back quickly.',
  'Could you attach a Loom of the repro? I can’t trigger it locally.',
  'Paired with Marcus on this — root cause is a stale cache key after deploy.',
  'Blocked on the API review, moving the remaining part to next sprint.',
  'QA passed on staging ✅ Ready for release.',
  'Designs are updated in Figma, see the “v3 – final” frame.',
  'Heads up: this also affects the mobile app, cc Jonas.',
  'Added a regression test so this doesn’t come back.',
  'Let’s take this to standup tomorrow, there are a few open questions.',
  'PR is up for review: #1428. Would love a second pair of eyes.',
  'Customer from the enterprise pilot reported this again today.',
  'Estimate feels low to me — there is a migration involved.',
]

export const PROJECTS: ProjectSeed[] = [
  {
    project: {
      key: 'ATL', name: 'Atlas Web App', description: 'The customer-facing SprintIQ web application: onboarding, billing, collaboration and day-to-day planning.',
      color: '#6366f1', icon: 'layout-dashboard', leadId: 'm2', memberIds: ['m1', 'm2', 'm3', 'm4', 'm6', 'm7', 'm8', 'm11'],
      health: 'on-track', method: 'scrum', category: 'Product', favorite: true, startIn: -120, targetIn: 75,
    },
    keyStart: 101, sprintStart: 22,
    goals: ['Ship guided onboarding to 100% of new workspaces', 'Close the beta feedback gap on billing', 'Real-time presence for all documents', 'Hit the performance budget on the dashboard'],
    labels: ['frontend', 'backend', 'ux', 'performance', 'customer', 'tech-debt', 'a11y'],
    epics: [
      { title: 'Onboarding revamp', summary: 'Cut time-to-first-sprint for new workspaces from 3 days to under 1 hour.', children: [
        ['story', 'Guided setup checklist for new workspaces'], ['story', 'Invite teammates during onboarding'], ['task', 'Track onboarding funnel events'],
        ['bug', 'Welcome email is sent twice for SSO users'], ['story', 'Sample project templates (Scrum, Kanban, Bug tracking)'], ['task', 'Copy review for all empty states'],
      ] },
      { title: 'Billing & invoices', summary: 'Self-serve upgrades, invoices and usage-based billing without contacting support.', children: [
        ['story', 'Self-serve plan upgrades and downgrades'], ['story', 'Downloadable PDF invoices'], ['bug', 'Proration shows a negative amount on downgrade'],
        ['task', 'Migrate billing page to the new table component'], ['story', 'Usage-based billing meter'],
      ] },
      { title: 'Real-time collaboration', summary: 'Presence, live cursors and comment threads so teams can plan together.', children: [
        ['story', 'Live presence avatars on issues and docs'], ['story', 'Comment threads with @mentions'], ['task', 'WebSocket reconnect with exponential backoff'],
        ['bug', 'Cursor jumps when two users edit the same field'], ['story', 'Activity feed in the project sidebar'],
      ] },
      { title: 'Performance budget', summary: 'Dashboard LCP under 2.0s on mid-range devices; JS under 250 kB.', children: [
        ['task', 'Code-split settings routes'], ['task', 'Lazy-load the charting library'], ['bug', 'Dashboard LCP regressed to 4.2s on slow 3G'],
        ['task', 'Add bundle size check to CI'], ['task', 'Virtualize issue list above 500 rows'],
      ] },
    ],
    loose: [
      ['bug', 'Date picker ignores the workspace week start'], ['task', 'Upgrade React Router to v7'], ['bug', 'Dark mode: tooltip text unreadable on hover'],
      ['story', 'Keyboard shortcuts cheat sheet'], ['task', 'Remove legacy feature flags'], ['bug', 'Search results flicker while typing'],
      ['story', 'Export issues to CSV'], ['task', 'Audit ARIA labels on navigation'], ['bug', 'Avatar upload fails for HEIC images'],
    ],
    milestones: [['Public beta', -14], ['Billing GA', 21], ['v2.0 launch', 70]],
  },
  {
    project: {
      key: 'MOB', name: 'Mobile App', description: 'iOS and Android apps built with React Native. Offline-first triage and notifications on the go.',
      color: '#10b981', icon: 'smartphone', leadId: 'm5', memberIds: ['m1', 'm4', 'm5', 'm6', 'm8', 'm11'],
      health: 'at-risk', method: 'scrum', category: 'Product', favorite: true, startIn: -90, targetIn: 40,
    },
    keyStart: 41, sprintStart: 13,
    goals: ['Offline edits sync reliably', 'Push notifications for mentions and assignments', 'Submit 1.0 to the App Store', 'Stabilise crash-free sessions above 99.5%'],
    labels: ['ios', 'android', 'ux', 'performance', 'customer'],
    epics: [
      { title: 'Offline mode', summary: 'Read and edit issues without a connection; sync conflicts resolved clearly.', children: [
        ['story', 'Queue edits while offline and sync on reconnect'], ['task', 'SQLite cache for recently viewed issues'],
        ['bug', 'Sync conflict dialog shows the wrong version'], ['story', 'Offline indicator banner'],
      ] },
      { title: 'Push notifications', summary: 'Timely, configurable notifications that people don’t turn off.', children: [
        ['story', 'Notify on mention and assignment'], ['task', 'APNs token rotation'], ['task', 'FCM topic subscriptions per project'],
        ['bug', 'Notification badge count never clears on Android'], ['story', 'Quiet hours setting'],
      ] },
      { title: 'App Store launch', summary: 'Everything needed to ship 1.0 publicly on both stores.', children: [
        ['task', 'App Store screenshots and preview video'], ['task', 'Privacy nutrition labels'], ['bug', 'Crash on launch on iOS 17.2 with large fonts'],
        ['task', 'TestFlight external beta'], ['story', 'In-app review prompt after the 5th session'],
      ] },
    ],
    loose: [
      ['bug', 'Pull-to-refresh spinner gets stuck on slow networks'], ['task', 'Upgrade to React Native 0.76'], ['story', 'Biometric unlock'],
      ['bug', 'Keyboard covers the comment input on small screens'], ['task', 'Set up Sentry release health'], ['story', 'Home screen widget for “My issues”'],
      ['task', 'Reduce cold start below 1.5s'],
    ],
    milestones: [['TestFlight beta', -5], ['App Store submission', 28]],
  },
  {
    project: {
      key: 'PAY', name: 'Payments Platform', description: 'Checkout, payouts and refunds for marketplace sellers. PCI DSS scope lives here.',
      color: '#f59e0b', icon: 'credit-card', leadId: 'm3', memberIds: ['m1', 'm3', 'm6', 'm7', 'm8', 'm9'],
      health: 'on-track', method: 'scrum', category: 'Platform', favorite: false, startIn: -150, targetIn: 60,
    },
    keyStart: 210, sprintStart: 30,
    goals: ['Cut over 50% of sellers to Stripe Connect', 'Close all open PCI findings', 'Automate low-risk refunds', 'Checkout p95 under 400 ms'],
    labels: ['backend', 'api', 'security', 'infra', 'customer'],
    epics: [
      { title: 'Stripe Connect migration', summary: 'Move all sellers from manual payouts to Stripe Connect Express.', children: [
        ['story', 'Onboard sellers with Connect Express'], ['task', 'Webhook signature verification'], ['task', 'Backfill connected account IDs'],
        ['bug', 'Payout webhook retried without an idempotency key'], ['story', 'Seller payout dashboard'],
      ] },
      { title: 'PCI DSS compliance', summary: 'Pass the annual PCI DSS assessment with zero high findings.', children: [
        ['task', 'Rotate card vault encryption keys'], ['task', 'Quarterly ASV scan remediation'], ['task', 'Restrict production DB access via bastion'],
        ['story', 'Audit log for refunds and chargebacks'],
      ] },
      { title: 'Refunds automation', summary: 'Let support resolve 80% of refund requests without engineering.', children: [
        ['story', 'Auto-approve refunds under $50'], ['story', 'Partial refunds from the admin console'], ['bug', 'Refund rounding error for JPY amounts'],
        ['task', 'Refund reason taxonomy'],
      ] },
    ],
    loose: [
      ['bug', 'Currency formatting is wrong for de-CH'], ['task', 'Load test checkout at 2k RPS'], ['task', 'Deprecate v1 charges endpoint'],
      ['story', '3-D Secure 2 challenge flow'], ['bug', 'Duplicate charge on double-click of “Pay”'], ['task', 'Document payment error codes'],
    ],
    milestones: [['Connect cutover', 14], ['PCI assessment', 45]],
  },
  {
    project: {
      key: 'DS', name: 'Design System', description: 'Prism — shared tokens, components and accessibility guidelines for every SprintIQ surface.',
      color: '#a855f7', icon: 'palette', leadId: 'm4', memberIds: ['m1', 'm2', 'm4', 'm8', 'm11'],
      health: 'on-track', method: 'scrum', category: 'Design', favorite: true, startIn: -200, targetIn: 30,
    },
    keyStart: 61, sprintStart: 8,
    goals: ['Semantic tokens in every app', 'WCAG 2.2 AA on core components', 'Prism v3.0 release candidate', 'Figma ↔ code token sync'],
    labels: ['frontend', 'ux', 'a11y', 'docs'],
    epics: [
      { title: 'Tokens v2', summary: 'Semantic, themeable tokens shared by Figma and code.', children: [
        ['task', 'Define semantic color tokens'], ['task', 'Dark theme contrast pass'], ['story', 'Token export to Figma variables'], ['task', 'Spacing scale audit'],
      ] },
      { title: 'Accessibility audit', summary: 'Fix every WCAG 2.2 AA failure in the core component set.', children: [
        ['bug', 'Focus ring missing on icon buttons'], ['task', 'Screen reader labels for data tables'], ['bug', 'Combobox traps focus in Safari'], ['story', 'Reduced motion support'],
      ] },
    ],
    loose: [
      ['story', 'Command menu component'], ['story', 'Date range picker'], ['task', 'Storybook interaction tests'],
      ['bug', 'Tooltip clipped inside scroll containers'], ['task', 'Publish v3.0 changelog'], ['story', 'Toast stacking and actions'],
    ],
    milestones: [['Prism v3.0', 25]],
  },
  {
    project: {
      key: 'DATA', name: 'Analytics Pipeline', description: 'Event ingestion, warehouse and the metrics layer that powers in-app reports.',
      color: '#06b6d4', icon: 'database', leadId: 'm10', memberIds: ['m1', 'm6', 'm7', 'm9', 'm10'],
      health: 'off-track', method: 'scrum', category: 'Data', favorite: false, startIn: -80, targetIn: 20,
    },
    keyStart: 18, sprintStart: 5,
    goals: ['Ingestion v2 in production for 3 tenants', 'Snowflake cutover dry run', 'Fix DAU double counting', 'Warehouse spend visible per team'],
    labels: ['data', 'backend', 'infra', 'performance'],
    epics: [
      { title: 'Event ingestion v2', summary: 'Tenant-partitioned Kafka ingestion with a schema registry.', children: [
        ['task', 'Kafka topic partitioning per tenant'], ['story', 'Schema registry for tracked events'], ['bug', 'Late events dropped after the 24h window'], ['task', 'Dead-letter queue alerts'],
      ] },
      { title: 'Warehouse migration', summary: 'Move from Postgres replicas to Snowflake with dbt.', children: [
        ['task', 'Migrate dbt models to Snowflake'], ['task', 'Backfill 18 months of events'], ['bug', 'Daily active users double-counted across timezones'], ['story', 'Self-serve SQL workspace for PMs'],
      ] },
    ],
    loose: [
      ['task', 'Cost dashboard for warehouse spend'], ['bug', 'Airflow DAG fails on DST change'], ['task', 'PII redaction in raw event logs'], ['story', 'Retention cohort report'],
    ],
    milestones: [['Snowflake cutover', 10]],
  },
  {
    project: {
      key: 'MKT', name: 'Marketing Website', description: 'sprintiq.dev — homepage, pricing, blog and customer stories.',
      color: '#ec4899', icon: 'globe', leadId: 'm6', memberIds: ['m4', 'm6', 'm11', 'm12'],
      health: 'completed', method: 'kanban', category: 'Marketing', favorite: false, startIn: -140, targetIn: -10,
    },
    keyStart: 77, sprintStart: null,
    goals: [],
    labels: ['frontend', 'ux', 'performance', 'docs'],
    epics: [
      { title: 'Website relaunch', summary: 'New brand, new homepage, faster pages.', children: [
        ['story', 'New homepage with interactive product tour'], ['task', 'Migrate blog to MDX'], ['task', 'Pricing page A/B test'],
        ['bug', 'Hero video doesn’t autoplay on iOS Safari'], ['task', 'Set up privacy-friendly analytics'], ['story', 'Customer stories section'],
        ['task', 'Redirect map for old URLs'], ['bug', 'OG images missing on blog posts'], ['task', 'Lighthouse 95+ on all pages'],
      ] },
    ],
    loose: [],
    milestones: [['Site launch', -12]],
  },
]
