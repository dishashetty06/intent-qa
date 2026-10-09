import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { DEMO_CREDENTIALS } from '@/api/auth'
import { renderRoute } from '@/test/render-route'

const SIGNED_IN = { signedIn: true }

function mainNav() {
  return screen.getByRole('navigation', { name: 'Main' })
}

describe('routes', () => {
  it('redirects / to the Pipelines page', async () => {
    renderRoute('/', SIGNED_IN)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pipelines' }),
    ).toBeInTheDocument()
  })

  it('marks the current page in the main navigation', async () => {
    renderRoute('/runs', SIGNED_IN)
    await screen.findByRole('heading', { level: 1, name: 'Runs' })

    expect(screen.getByRole('link', { name: 'Runs' })).toHaveAttribute(
      'aria-current',
      'page',
    )
    expect(screen.getByRole('link', { name: 'Pipelines' })).not.toHaveAttribute(
      'aria-current',
    )
  })

  it('navigates between pages from the main navigation', async () => {
    const user = userEvent.setup()
    renderRoute('/pipelines', SIGNED_IN)
    await screen.findByRole('heading', { level: 1, name: 'Pipelines' })

    await user.click(screen.getByRole('link', { name: 'Runs' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Runs' }),
    ).toBeInTheDocument()
    expect(mainNav()).toBeInTheDocument()
  })

  it('shows a not-found page with a way back for unknown URLs', async () => {
    const user = userEvent.setup()
    renderRoute('/does-not-exist', SIGNED_IN)

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Go to Pipelines' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pipelines' }),
    ).toBeInTheDocument()
  })

  it('sets the document title for each page', async () => {
    renderRoute('/runs', SIGNED_IN)

    await waitFor(() => {
      expect(document.title).toBe('Runs · Pipeline Console')
    })
  })
})

describe('route guard', () => {
  it('sends a signed-out user to the login page (AC-1.4)', async () => {
    renderRoute('/runs')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sign in' }),
    ).toBeInTheDocument()
    expect(
      screen.queryByRole('navigation', { name: 'Main' }),
    ).not.toBeInTheDocument()
  })

  it('opens Pipelines after sign in, whatever page was requested (AC-1.1)', async () => {
    const user = userEvent.setup()
    renderRoute('/runs')
    await screen.findByRole('heading', { level: 1, name: 'Sign in' })

    await user.type(screen.getByLabelText('Email'), DEMO_CREDENTIALS.email)
    await user.type(
      screen.getByLabelText('Password'),
      DEMO_CREDENTIALS.password,
    )
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pipelines' }),
    ).toBeInTheDocument()
  })
})

describe('sign out', () => {
  it('shows the signed-in email in the header', async () => {
    renderRoute('/pipelines', SIGNED_IN)

    expect(await screen.findByText(DEMO_CREDENTIALS.email)).toBeInTheDocument()
  })

  it('returns to the login page and ends the session (AC-1.5)', async () => {
    const user = userEvent.setup()
    renderRoute('/runs', SIGNED_IN)
    await screen.findByRole('heading', { level: 1, name: 'Runs' })

    await user.click(screen.getByRole('button', { name: 'Sign out' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Sign in' }),
    ).toBeInTheDocument()
    expect(window.sessionStorage.length).toBe(0)
  })

  it('opens Pipelines on the next sign in, not the page signed out from', async () => {
    const user = userEvent.setup()
    renderRoute('/runs', SIGNED_IN)
    await screen.findByRole('heading', { level: 1, name: 'Runs' })
    await user.click(screen.getByRole('button', { name: 'Sign out' }))
    await screen.findByRole('heading', { level: 1, name: 'Sign in' })

    await user.type(screen.getByLabelText('Email'), DEMO_CREDENTIALS.email)
    await user.type(
      screen.getByLabelText('Password'),
      DEMO_CREDENTIALS.password,
    )
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pipelines' }),
    ).toBeInTheDocument()
  })
})
