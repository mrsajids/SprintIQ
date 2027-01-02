/**
 * Demo data for a fresh database: `npm run seed --workspace=api`.
 *
 * Creates 4 users, one workspace (bootstrapped with the default statuses,
 * types, priorities and roles), 2 projects, sprints, labels, an epic with
 * stories, subtasks, comments and activity. Runs once: if the demo owner
 * already exists it stops without writing anything.
 *
 * Every demo user's password is "Password123!".
 */
import bcrypt from "bcrypt";
import prisma from "../src/lib/prisma.js";
import { rankBetween } from "../src/lib/rank.js";
import { createWorkspace } from "../src/services/workspace.service.js";
import { createProject } from "../src/services/project.service.js";

const PASSWORD = "Password123!";
const DAY = 86_400_000;
const daysFromNow = (n: number) => new Date(Date.now() + n * DAY);

const USERS = [
    { key: "alex", name: "Alex Morgan", email: "alex@demo.sprintiq.dev", title: "Engineering Manager", avatarColor: "#6366f1", role: "owner" },
    { key: "priya", name: "Priya Shah", email: "priya@demo.sprintiq.dev", title: "Frontend Engineer", avatarColor: "#ec4899", role: "admin" },
    { key: "diego", name: "Diego Alvarez", email: "diego@demo.sprintiq.dev", title: "Backend Engineer", avatarColor: "#14b8a6", role: "member" },
    { key: "mei", name: "Mei Tanaka", email: "mei@demo.sprintiq.dev", title: "Product Designer", avatarColor: "#f59e0b", role: "viewer" },
] as const;
type UserKey = (typeof USERS)[number]["key"];

const LABELS = [
    { name: "frontend", color: "#3b82f6" },
    { name: "backend", color: "#14b8a6" },
    { name: "design", color: "#ec4899" },
    { name: "tech-debt", color: "#f97316" },
];

type Status = "Backlog" | "To Do" | "In Progress" | "In Review" | "Done" | "Canceled";
type Type = "Epic" | "Story" | "Task" | "Bug" | "Subtask";
type Priority = "Urgent" | "High" | "Medium" | "Low";

interface IssueSeed {
    ref: string
    title: string
    type: Type
    status: Status
    priority?: Priority
    assignee?: UserKey
    reporter?: UserKey
    estimate?: number
    sprint?: "active" | "next"
    epic?: string
    parent?: string
    labels?: string[]
    dueInDays?: number
    description?: string
    comments?: [UserKey, string][]
}

const PROJECTS: { name: string; key: string; color: string; icon: string; description: string; favorite?: boolean; issues: IssueSeed[] }[] = [
    {
        name: "Atlas Web App",
        key: "ATL",
        color: "#6366f1",
        icon: "layout-dashboard",
        description: "Customer-facing web app: dashboard, billing and onboarding.",
        favorite: true,
        issues: [
            { ref: "e1", title: "Self-serve onboarding", type: "Epic", status: "In Progress", priority: "High", assignee: "alex", description: "New accounts can sign up, invite a team and create a first project without help." },
            { ref: "s1", title: "Signup flow with email verification", type: "Story", status: "Done", priority: "High", assignee: "priya", estimate: 5, sprint: "active", epic: "e1", labels: ["frontend"] },
            { ref: "s2", title: "Invite teammates step", type: "Story", status: "In Review", priority: "Medium", assignee: "priya", estimate: 3, sprint: "active", epic: "e1", labels: ["frontend"], comments: [["alex", "Can we let people skip this step?"], ["priya", "Yes, there's a 'Skip for now' link."]] },
            { ref: "s3", title: "First-project template picker", type: "Story", status: "In Progress", priority: "Medium", assignee: "mei", estimate: 5, sprint: "active", epic: "e1", labels: ["design"], dueInDays: 4 },
            { ref: "t1", title: "Design the template cards", type: "Subtask", status: "Done", assignee: "mei", parent: "s3" },
            { ref: "t2", title: "Wire the picker to the projects API", type: "Subtask", status: "To Do", assignee: "diego", parent: "s3" },
            { ref: "b1", title: "Dashboard chart overflows on small screens", type: "Bug", status: "To Do", priority: "Urgent", assignee: "priya", estimate: 2, sprint: "active", labels: ["frontend"], reporter: "mei", dueInDays: 2 },
            { ref: "b2", title: "Invoice PDF shows the wrong currency", type: "Bug", status: "In Progress", priority: "High", assignee: "diego", estimate: 3, sprint: "active", labels: ["backend"], comments: [["diego", "Found it: we format with the server locale. Fix in review soon."]] },
            { ref: "k1", title: "Move billing webhooks to a queue", type: "Task", status: "To Do", priority: "Medium", assignee: "diego", estimate: 8, sprint: "next", labels: ["backend", "tech-debt"] },
            { ref: "k2", title: "Audit log page", type: "Story", status: "Backlog", priority: "Low", estimate: 5, labels: ["frontend"] },
            { ref: "k3", title: "Upgrade the charting library", type: "Task", status: "Backlog", priority: "Low", labels: ["tech-debt"] },
            { ref: "k4", title: "Dark-mode pass on settings pages", type: "Task", status: "Canceled", priority: "Low", assignee: "mei", labels: ["design"] },
        ],
    },
    {
        name: "Mobile App",
        key: "MOB",
        color: "#14b8a6",
        icon: "smartphone",
        description: "iOS and Android app for on-the-go issue updates.",
        issues: [
            { ref: "m1", title: "Push notifications for mentions", type: "Story", status: "In Progress", priority: "High", assignee: "diego", estimate: 5, sprint: "active", labels: ["backend"] },
            { ref: "m2", title: "Offline issue drafts", type: "Story", status: "To Do", priority: "Medium", assignee: "priya", estimate: 8, sprint: "active", labels: ["frontend"] },
            { ref: "m3", title: "App crashes when opening a deleted issue", type: "Bug", status: "Done", priority: "Urgent", assignee: "diego", estimate: 1, sprint: "active", reporter: "priya" },
            { ref: "m4", title: "App store screenshots", type: "Task", status: "Backlog", priority: "Low", assignee: "mei", labels: ["design"] },
        ],
    },
];

async function main() {
    const url = new URL(process.env.DATABASE_URL ?? "postgresql://unset");
    console.log(`[seed] database: ${url.hostname}:${url.port}${url.pathname}`);

    if (await prisma.user.findUnique({ where: { email: USERS[0].email } })) {
        console.log("[seed] demo data already present; nothing to do.");
        return;
    }

    const passwordHash = await bcrypt.hash(PASSWORD, 10);
    const users = {} as Record<UserKey, string>;
    for (const u of USERS) {
        const row = await prisma.user.create({
            data: { name: u.name, email: u.email, title: u.title, avatarColor: u.avatarColor, passwordHash, emailVerifiedAt: new Date() },
        });
        users[u.key] = row.id;
    }

    // Owner creates the workspace, which also bootstraps statuses, types, priorities and roles.
    const workspace = await createWorkspace(users.alex, "Acme Demo");
    const roles = await prisma.role.findMany({ where: { workspaceId: workspace.id }, select: { id: true, systemKey: true } });
    const roleId = (key: string) => roles.find((r) => r.systemKey === key)!.id;
    for (const u of USERS.slice(1)) {
        await prisma.workspaceMember.create({ data: { workspaceId: workspace.id, userId: users[u.key], roleId: roleId(u.role) } });
    }

    const [types, priorities] = await Promise.all([
        prisma.issueType.findMany({ where: { workspaceId: workspace.id } }),
        prisma.priority.findMany({ where: { workspaceId: workspace.id } }),
    ]);
    const labels = new Map<string, string>();
    for (const l of LABELS) {
        labels.set(l.name, (await prisma.label.create({ data: { ...l, workspaceId: workspace.id } })).id);
    }

    let issueTotal = 0;
    for (const p of PROJECTS) {
        const project = await createProject(users.alex, {
            workspaceId: workspace.id,
            name: p.name,
            key: p.key,
            color: p.color,
            icon: p.icon,
            description: p.description,
        });
        if (p.favorite) {
            for (const id of Object.values(users)) await prisma.projectFavorite.create({ data: { userId: id, projectId: project.id } });
        }

        const statuses = await prisma.workflowStatus.findMany({ where: { workflowId: project.workflowId } });
        const sprints = {
            active: await prisma.sprint.create({
                data: { projectId: project.id, name: `${p.key} Sprint 1`, goal: "Ship the first slice", status: "ACTIVE", startDate: daysFromNow(-5), endDate: daysFromNow(9) },
            }),
            next: await prisma.sprint.create({
                data: { projectId: project.id, name: `${p.key} Sprint 2`, status: "PLANNED", startDate: daysFromNow(9), endDate: daysFromNow(23) },
            }),
        };

        const ids = new Map<string, string>();
        let rank: string | null = null;
        let number = 0;
        for (const issue of p.issues) {
            number += 1;
            rank = rankBetween(rank, null);
            const status = statuses.find((s) => s.name === issue.status)!;
            const reporter = users[issue.reporter ?? "alex"];
            const task = await prisma.task.create({
                data: {
                    projectId: project.id,
                    number,
                    rank,
                    title: issue.title,
                    description: issue.description ?? null,
                    estimate: issue.estimate ?? null,
                    typeId: types.find((t) => t.name === issue.type)!.id,
                    statusId: status.id,
                    priorityId: issue.priority ? priorities.find((x) => x.name === issue.priority)!.id : null,
                    createdById: reporter,
                    assigneeId: issue.assignee ? users[issue.assignee] : null,
                    sprintId: issue.sprint ? sprints[issue.sprint].id : null,
                    epicId: issue.epic ? ids.get(issue.epic) : null,
                    parentId: issue.parent ? ids.get(issue.parent) : null,
                    dueDate: issue.dueInDays ? daysFromNow(issue.dueInDays) : null,
                    completedAt: status.category === "DONE" ? daysFromNow(-1) : null,
                    labels: issue.labels ? { create: issue.labels.map((l) => ({ labelId: labels.get(l)! })) } : undefined,
                },
            });
            ids.set(issue.ref, task.id);

            await prisma.activity.create({
                data: { workspaceId: workspace.id, projectId: project.id, taskId: task.id, actorId: reporter, action: "CREATED" },
            });
            for (const [author, body] of issue.comments ?? []) {
                await prisma.comment.create({ data: { taskId: task.id, authorId: users[author], body } });
                await prisma.activity.create({
                    data: { workspaceId: workspace.id, projectId: project.id, taskId: task.id, actorId: users[author], action: "COMMENTED" },
                });
            }
        }
        // Keep the counter in step so the next issue created through the API gets the next number.
        await prisma.project.update({ where: { id: project.id }, data: { issueCounter: number } });
        issueTotal += number;
    }

    console.log(`[seed] done: ${USERS.length} users, 1 workspace, ${PROJECTS.length} projects, ${issueTotal} issues.`);
    console.log(`[seed] log in as ${USERS[0].email} / ${PASSWORD}`);
}

main()
    .catch((error) => {
        console.error("[seed] failed:", error);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
