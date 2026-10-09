import { NavLink, Outlet } from 'react-router'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth/auth-context'
import { cn } from '@/lib/utils'

const NAV_ITEMS = [
  { to: '/pipelines', label: 'Pipelines', testId: 'nav-pipelines' },
  { to: '/runs', label: 'Runs', testId: 'nav-runs' },
] as const

export function AppLayout() {
  // After sign out, RequireAuth sends the user to the login page.
  const { user, signOut } = useAuth()

  return (
    <div className="min-h-svh">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:rounded-md focus:bg-background focus:px-3 focus:py-2 focus:shadow"
      >
        Skip to main content
      </a>

      <header className="border-b">
        <div className="mx-auto flex max-w-5xl items-center gap-6 px-6 py-3">
          <span className="font-semibold">Pipeline Console</span>
          <nav aria-label="Main">
            <ul className="flex gap-1">
              {NAV_ITEMS.map((item) => (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    data-testid={item.testId}
                    className={({ isActive }) =>
                      cn(
                        'rounded-md px-3 py-1.5 text-sm transition-colors',
                        isActive
                          ? 'bg-muted font-medium text-foreground'
                          : 'text-muted-foreground hover:text-foreground',
                      )
                    }
                  >
                    {item.label}
                  </NavLink>
                </li>
              ))}
            </ul>
          </nav>
          <div className="ml-auto flex items-center gap-3">
            {user && (
              <span
                className="text-sm text-muted-foreground"
                data-testid="signed-in-email"
              >
                {user.email}
              </span>
            )}
            <Button
              variant="outline"
              size="sm"
              onClick={signOut}
              data-testid="sign-out-button"
            >
              Sign out
            </Button>
          </div>
        </div>
      </header>

      <main
        id="main-content"
        tabIndex={-1}
        className="mx-auto max-w-5xl px-6 py-8 outline-none"
      >
        <Outlet />
      </main>
    </div>
  )
}
