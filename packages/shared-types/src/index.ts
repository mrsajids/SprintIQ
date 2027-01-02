// ==========================================
// 1. Shared Enums
// ==========================================

export type WorkspaceRole = 'ADMIN' | 'MEMBER';
export const WorkspaceRole = {
    ADMIN: 'ADMIN',
    MEMBER: 'MEMBER',
} as const;

export type TaskStatus = 'TODO' | 'IN_PROGRESS' | 'IN_REVIEW' | 'DONE';
export const TaskStatus = {
    TODO: 'TODO',
    IN_PROGRESS: 'IN_PROGRESS',
    IN_REVIEW: 'IN_REVIEW',
    DONE: 'DONE',
} as const;

export type SprintStatus = 'PLANNED' | 'ACTIVE' | 'COMPLETED';
export const SprintStatus = {
    PLANNED: 'PLANNED',
    ACTIVE: 'ACTIVE',
    COMPLETED: 'COMPLETED',
} as const;

// ==========================================
// 2. Shared Domain Models
// ==========================================

export interface User {
    id: string;
    name: string;
    email: string;
    createdAt?: string | Date;
    updatedAt?: string | Date;
}

// Alias for AuthUser used in auth feature
export type AuthUser = User;

export interface Workspace {
    id: string;
    name: string;
    createdAt?: string | Date;
    updatedAt?: string | Date;
}

export interface WorkspaceMember {
    id: string;
    /** Legacy role: Owner/Admin -> ADMIN, any other role -> MEMBER. */
    role: WorkspaceRole;
    roleId?: string;
    roleName?: string;
    userId: string;
    workspaceId: string;
    user?: User;
    createdAt?: string | Date;
}

export interface Project {
    id: string;
    /** Prefix for issue keys, unique per workspace. */
    key?: string;
    /** Hex colour and icon name for the project badge. */
    color?: string;
    icon?: string;
    name: string;
    description?: string | null;
    workspaceId: string;
    createdById: string;
    createdAt?: string | Date;
    updatedAt?: string | Date;
}

export interface Sprint {
    id: string;
    name: string;
    goal?: string | null;
    status: SprintStatus;
    startDate?: string | Date | null;
    endDate?: string | Date | null;
    projectId: string;
    createdAt?: string | Date;
    updatedAt?: string | Date;
}

export interface Task {
    id: string;
    title: string;
    description?: string | null;
    /** Legacy status name, derived from the configurable status's category. */
    status: TaskStatus;
    /** Issue key, e.g. "ATL-105". */
    key?: string;
    number?: number;
    rank?: string;
    statusId?: string;
    statusName?: string;
    statusCategory?: 'BACKLOG' | 'TODO' | 'IN_PROGRESS' | 'REVIEW' | 'DONE' | 'CANCELED';
    statusColor?: string;
    typeId?: string;
    priorityId?: string | null;
    assigneeId?: string | null;
    projectId: string;
    createdById: string;
    sprintId?: string | null;
    createdAt?: string | Date;
    updatedAt?: string | Date;
}

// ==========================================
// 3. Shared API Requests & Responses
// ==========================================

// Generic API response
export interface ApiResponse<T = unknown> {
    data?: T;
    message?: string;
}

export interface ApiErrorResponse {
    message: string;
    status?: number;
    error?: string;
}

// Auth API
export interface RegisterRequest {
    name: string;
    email: string;
    password: string;
    /** Path in the web app to open after the email is confirmed. */
    next?: string;
}
export type RegisterPayload = RegisterRequest;

/** The account is created once the emailed link is used. */
export interface RegisterResponse {
    message: string;
}

/** A new session from an email link or Google, and where to go next. */
export interface SignInResult extends LoginResponse {
    next: string | null;
}

export interface AuthProvidersResponse {
    google: boolean;
}

export interface LoginRequest {
    email: string;
    password: string;
}
export type LoginPayload = LoginRequest;

export interface LoginResponse {
    user: User;
    accessToken: string;
    refreshToken: string;
}

export interface RefreshTokenRequest {
    refreshToken: string;
}

export interface RefreshResponse {
    accessToken: string;
}
export type RefreshTokenResponse = RefreshResponse;

export interface LogoutRequest {
    refreshToken: string;
}

export interface LogoutResponse {
    message: string;
}

export interface AuthTokens {
    accessToken: string;
    refreshToken: string;
}

// Workspace API
export interface CreateWorkspaceRequest {
    name: string;
}

export interface InviteWorkspaceMemberRequest {
    email: string;
}

export interface InviteWorkspaceMemberResponse {
    message: string;
    member: WorkspaceMember;
}

// Project API
export interface CreateProjectRequest {
    workspaceId: string;
    name: string;
    description?: string | null;
}
export type CreateProjectInput = CreateProjectRequest;

// Sprint API
export interface CreateSprintRequest {
    name: string;
    goal?: string | null;
    status?: SprintStatus;
    startDate?: string | Date | null;
    endDate?: string | Date | null;
}
export type CreateSprintInput = CreateSprintRequest;

export interface UpdateSprintRequest {
    name?: string;
    goal?: string | null;
    status?: SprintStatus;
    startDate?: string | Date | null;
    endDate?: string | Date | null;
}
export type UpdateSprintInput = UpdateSprintRequest;

// Task API
export interface CreateTaskRequest {
    title: string;
    description?: string | null;
}
export type CreateTaskInput = CreateTaskRequest;

export interface UpdateTaskRequest {
    title?: string;
    description?: string | null;
    status?: TaskStatus;
    sprintId?: string | null;
}
export type UpdateTaskInput = UpdateTaskRequest;