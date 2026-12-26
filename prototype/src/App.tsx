import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Toaster } from 'sonner'
import { StoreProvider } from '@/store/store'
import { UiProvider } from '@/store/ui'
import { ThemeProvider, useTheme } from '@/shell/theme'
import { AppShell } from '@/shell/AppShell'
import { TooltipProvider } from '@/design/ui'
import { Dashboard } from '@/screens/Dashboard'
import { Projects } from '@/screens/Projects'
import { Issues } from '@/screens/Issues'
import { Backlog, Board, Reports, Sprints, Timeline } from '@/screens/ProjectScreens'
import { Settings, Team } from '@/screens/Workspace'
import { IssuePage } from '@/shell/IssueDetail'
import { ProjectMembers } from '@/screens/Roles'

function ThemedToaster() {
  const { resolved } = useTheme()
  return <Toaster position="bottom-right" theme={resolved} />
}

export default function App() {
  return (
    <ThemeProvider>
      <StoreProvider>
        <UiProvider>
          <TooltipProvider delayDuration={300}>
            <HashRouter>
              <Routes>
                <Route element={<AppShell />}>
                  <Route index element={<Navigate to="/dashboard" replace />} />
                  <Route path="dashboard" element={<Dashboard />} />
                  <Route path="projects" element={<Projects />} />
                  <Route path="issues" element={<Issues />} />
                  <Route path="issues/:key" element={<IssuePage />} />
                  <Route path="p/:key/board" element={<Board />} />
                  <Route path="p/:key/backlog" element={<Backlog />} />
                  <Route path="p/:key/sprints" element={<Sprints />} />
                  <Route path="p/:key/timeline" element={<Timeline />} />
                  <Route path="p/:key/reports" element={<Reports />} />
                  <Route path="p/:key/members" element={<ProjectMembers />} />
                  <Route path="team" element={<Team />} />
                  <Route path="settings" element={<Settings />} />
                  <Route path="*" element={<Navigate to="/dashboard" replace />} />
                </Route>
              </Routes>
            </HashRouter>
            <ThemedToaster />
          </TooltipProvider>
        </UiProvider>
      </StoreProvider>
    </ThemeProvider>
  )
}
