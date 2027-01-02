import { useState } from 'react'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { AuthCard } from './AuthCard'

interface CheckInboxCardProps {
  email: string
  onResend: () => Promise<unknown>
  onChangeEmail: () => void
}

/** Shown after the sign-up form: the account exists once the emailed link is used. */
export function CheckInboxCard({ email, onResend, onChangeEmail }: CheckInboxCardProps) {
  const [isSending, setIsSending] = useState(false)

  const resend = async () => {
    setIsSending(true)
    try {
      await onResend()
      toast.success('Sent again', { description: `Check ${email}.` })
    } catch (err) {
      toast.error("Couldn't send it again", {
        description: err instanceof Error ? err.message : 'Please try again in a few minutes.',
      })
    } finally {
      setIsSending(false)
    }
  }

  return (
    <AuthCard
      title="Check your inbox"
      description={
        <>
          We sent an email to <span className="font-semibold text-foreground">{email}</span>. Open the link in it to
          finish creating your account.
        </>
      }
    >
      <p className="text-center text-xs text-muted-foreground">
        The link works for 24 hours. If it doesn't arrive in a few minutes, check your spam folder.
      </p>
      <Button variant="outline" size="lg" className="w-full h-10 cursor-pointer" onClick={resend} disabled={isSending}>
        {isSending && <Loader2 className="w-4 h-4 animate-spin mr-2" />}
        <span>Send it again</span>
      </Button>
      <Button variant="ghost" size="lg" className="w-full h-10 cursor-pointer" onClick={onChangeEmail} disabled={isSending}>
        Use a different email
      </Button>
    </AuthCard>
  )
}
