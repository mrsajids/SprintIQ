import { createBrowserRouter, Navigate } from 'react-router-dom'
import { PrivateRoute } from './PrivateRoute'
import LandingPage from '@/pages/LandingPage'
import HomePage from '@/pages/HomePage'
import LoginPage from '@/pages/LoginPage'
import SignupPage from '@/pages/SignupPage'
import ProjectBoardPage from '@/pages/ProjectBoardPage'
import { AppShell } from '@/shell/AppShell'
import { PlaceholderPage } from '@/shell/PlaceholderPage'
import { ProjectsPage } from '@/screens/projects/ProjectsPage'
import { IssuesPage } from '@/screens/issues/IssuesPage'
import { IssueFullPage } from '@/shell/issue/IssueDetail'
import { BoardPage } from '@/screens/board/BoardPage'
import { BacklogPage } from '@/screens/backlog/BacklogPage'
import { SprintsPage } from '@/screens/sprints/SprintsPage'

const page = (id: string) => <PlaceholderPage key={id} id={id} />
const projectPages = ['timeline', 'reports', 'members']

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
  {
    // Protected workspace routes
    element: <PrivateRoute />,
    children: [
      {
        path: '/app',
        element: <HomePage />,
      },
      {
        path: '/projects/:projectId',
        element: <ProjectBoardPage />,
      },
      {
        // New app shell (Phase 2). Screens fill in over Phases 3-7.
        element: <AppShell />,
        children: [
          { path: '/dashboard', element: page('dashboard') },
          { path: '/issues', element: <IssuesPage /> },
          { path: '/issues/:issueKey', element: <IssueFullPage /> },
          { path: '/projects', element: <ProjectsPage /> },
          { path: '/p/:key', element: <Navigate to="board" replace /> },
          { path: '/p/:key/board', element: <BoardPage /> },
          { path: '/p/:key/backlog', element: <BacklogPage /> },
          { path: '/p/:key/sprints', element: <SprintsPage /> },
          ...projectPages.map((id) => ({ path: `/p/:key/${id}`, element: page(id) })),
          { path: '/team', element: page('team') },
          { path: '/settings', element: page('settings') },
        ],
      },
    ],
  },
])
