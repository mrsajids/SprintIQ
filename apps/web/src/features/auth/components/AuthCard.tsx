import type { ReactNode } from 'react'
import { Card, CardHeader, CardTitle, CardDescription, CardContent } from '@/components/ui/card'
import { SprintIQLogo } from '@/components/common/SprintIQLogo'

interface AuthCardProps {
  title: string
  description?: ReactNode
  children?: ReactNode
}

/** The card the smaller auth pages share: logo, title, one line of text, then actions. */
export function AuthCard({ title, description, children }: AuthCardProps) {
  return (
    <Card className="border border-border/80 shadow-lg shadow-black/5 dark:shadow-black/30 backdrop-blur-xs">
      <CardHeader className="space-y-3 pb-4 text-center">
        <div className="flex justify-center">
          <SprintIQLogo size="md" linkTo="/" />
        </div>
        <div className="space-y-1">
          <CardTitle className="text-2xl font-bold tracking-tight">{title}</CardTitle>
          {description && <CardDescription className="text-sm">{description}</CardDescription>}
        </div>
      </CardHeader>
      {children && <CardContent className="space-y-3">{children}</CardContent>}
    </Card>
  )
}
