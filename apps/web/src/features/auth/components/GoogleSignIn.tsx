import { useQuery } from '@tanstack/react-query'
import { Button } from '@/components/ui/button'
import { getAuthProviders, googleSignInUrl } from '../services'

// Official Google 4-Color SVG Icon
function GoogleIcon({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.97 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
      />
    </svg>
  )
}

interface GoogleSignInProps {
  /** Path to open once signed in. */
  next: string
  /** Text of the divider between this and the email form. */
  label: string
  disabled?: boolean
}

/** "Continue with Google" and the divider below it. Hidden when the server has no Google credentials. */
export function GoogleSignIn({ next, label, disabled }: GoogleSignInProps) {
  const providers = useQuery({ queryKey: ['auth-providers'], queryFn: getAuthProviders, staleTime: Infinity })

  if (providers.isError || providers.data?.google === false) return null

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="lg"
        className="w-full font-medium h-10 border-border/80 hover:bg-accent/60 transition-all gap-2.5 cursor-pointer"
        onClick={() => window.location.assign(googleSignInUrl(next))}
        disabled={disabled || !providers.data}
      >
        <GoogleIcon className="w-4 h-4" />
        <span>Continue with Google</span>
      </Button>

      <div className="relative flex py-2 items-center text-xs uppercase">
        <div className="grow border-t border-border" />
        <span className="shrink-0 mx-3 text-muted-foreground font-medium text-[11px] tracking-wider uppercase">
          {label}
        </span>
        <div className="grow border-t border-border" />
      </div>
    </>
  )
}
