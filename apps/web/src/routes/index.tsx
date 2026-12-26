import { createBrowserRouter, Navigate } from 'react-router-dom'
import { PrivateRoute } from './PrivateRoute'
import LandingPage from '@/pages/LandingPage'
import HomePage from '@/pages/HomePage'
import LoginPage from '@/pages/LoginPage'
import SignupPage from '@/pages/SignupPage'
import ProjectBoardPage from '@/pages/ProjectBoardPage'
import { AppShell } from '@/shell/AppShell'
import { PlaceholderPage } from '@/shell/PlaceholderPage'

const page = (id: string) => <PlaceholderPage key={id} id={id} />
const projectPages = ['board', 'backlog', 'sprints', 'timeline', 'reports', 'members']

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
          { path: '/issues', element: page('issues') },
          { path: '/issues/:issueKey', element: page('issue') },
          { path: '/projects', element: page('projects') },
          { path: '/p/:key', element: <Navigate to="board" replace /> },
          ...projectPages.map((id) => ({ path: `/p/:key/${id}`, element: page(id) })),
          { path: '/team', element: page('team') },
          { path: '/settings', element: page('settings') },
        ],
      },
    ],
  },
])
