import { RouterProvider } from 'react-router-dom'
import { QueryClientProvider } from '@tanstack/react-query'
import { router } from '@/routes'
import { queryClient } from '@/lib/query'
import { ThemeProvider } from '@/components/common/ThemeProvider'
import { AuthProvider } from '@/features/auth'
import { Toaster } from '@/components/ui/sonner'

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="system" storageKey="sprintiq-theme">
        <AuthProvider>
          <RouterProvider router={router} />
          <Toaster position="top-right" closeButton />
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  )
}
