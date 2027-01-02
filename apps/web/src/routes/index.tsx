import { createBrowserRouter, Navigate } from 'react-router-dom'
import { PrivateRoute } from './PrivateRoute'
import LandingPage from '@/pages/LandingPage'
import LoginPage from '@/pages/LoginPage'
import SignupPage from '@/pages/SignupPage'
import VerifyEmailPage from '@/pages/VerifyEmailPage'
import ResetPasswordPage from '@/pages/ResetPasswordPage'
import GoogleReturnPage from '@/pages/GoogleReturnPage'
import { AppShell } from '@/shell/AppShell'
import { PlaceholderPage } from '@/shell/PlaceholderPage'
import { ProjectsPage } from '@/screens/projects/ProjectsPage'
import { IssuesPage } from '@/screens/issues/IssuesPage'
import { IssueFullPage } from '@/shell/issue/IssueDetail'
import { BoardPage } from '@/screens/board/BoardPage'
import { BacklogPage } from '@/screens/backlog/BacklogPage'
import { SprintsPage } from '@/screens/sprints/SprintsPage'
import { TeamPage } from '@/screens/team/TeamPage'
import { DashboardPage } from '@/screens/dashboard/DashboardPage'
import { InvitePage } from '@/screens/invite/InvitePage'
import { SettingsPage } from '@/screens/settings/SettingsPage'
import { TimelinePage } from '@/screens/timeline/TimelinePage'
import { ReportsPage } from '@/screens/reports/ReportsPage'
import { ProjectMembersPage } from '@/screens/projects/ProjectMembersPage'

const page = (id: string) => <PlaceholderPage key={id} id={id} />
const projectPages: string[] = []

export const router = createBrowserRouter([
  {
    path: '/',
    element: <LandingPage />,
  },
  {
    path: '/login',
    element: <LoginPage />,
  },
  {
    path: '/signup',
    element: <SignupPage />,
  },
  // Opened from emails; the token is in the URL fragment.
  { path: '/verify-email', element: <VerifyEmailPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  // Where the API sends the browser after signing in with Google.
  { path: '/auth/google', element: <GoogleReturnPage /> },
  // Public: shows the invitation signed out, accepts it signed in.
  { path: '/invite/:token', element: <InvitePage /> },
  {
    // Protected workspace routes
    element: <PrivateRoute />,
    children: [
      // Old links: the classic app was removed in Phase 4.
      { path: '/app', element: <Navigate to="/dashboard" replace /> },
      {
        // App shell. Remaining placeholder screens fill in over Phases 5-7.
        element: <AppShell />,
        children: [
          { path: '/dashboard', element: <DashboardPage /> },
          { path: '/issues', element: <IssuesPage /> },
          { path: '/issues/:issueKey', element: <IssueFullPage /> },
          { path: '/projects', element: <ProjectsPage /> },
          { path: '/p/:key', element: <Navigate to="board" replace /> },
          { path: '/p/:key/board', element: <BoardPage /> },
          { path: '/p/:key/backlog', element: <BacklogPage /> },
          { path: '/p/:key/sprints', element: <SprintsPage /> },
          { path: '/p/:key/reports', element: <ReportsPage /> },
          { path: '/p/:key/timeline', element: <TimelinePage /> },
          { path: '/p/:key/members', element: <ProjectMembersPage /> },
          ...projectPages.map((id) => ({ path: `/p/:key/${id}`, element: page(id) })),
          { path: '/team', element: <TeamPage /> },
          { path: '/settings', element: <SettingsPage /> },
        ],
      },
    ],
  },
])
