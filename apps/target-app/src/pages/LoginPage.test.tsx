import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { DEMO_CREDENTIALS } from '@/api/auth'
import { renderRoute } from '@/test/render-route'

async function openLoginPage() {
  const user = userEvent.setup()
  renderRoute('/login')
  await screen.findByRole('heading', { level: 1, name: 'Sign in' })
  return user
}

describe('LoginPage', () => {
  it('signs in with valid credentials and opens Pipelines (AC-1.1)', async () => {
    const user = await openLoginPage()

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

  it('shows an error and stays on the page for wrong credentials (AC-1.2)', async () => {
    const user = await openLoginPage()

    await user.type(screen.getByLabelText('Email'), DEMO_CREDENTIALS.email)
    await user.type(screen.getByLabelText('Password'), 'wrong-password')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Invalid email or password',
    )
    expect(
      screen.getByRole('heading', { level: 1, name: 'Sign in' }),
    ).toBeInTheDocument()
  })

  it('marks empty fields as required and focuses the first one (AC-1.3)', async () => {
    const user = await openLoginPage()

    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    const email = screen.getByLabelText('Email')
    const password = screen.getByLabelText('Password')
    expect(email).toHaveAttribute('aria-invalid', 'true')
    expect(email).toHaveAccessibleDescription('Email is required')
    expect(password).toHaveAttribute('aria-invalid', 'true')
    expect(password).toHaveAccessibleDescription('Password is required')
    expect(email).toHaveFocus()
  })

  it('sends a signed-in user straight to Pipelines', async () => {
    renderRoute('/login', { signedIn: true })

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pipelines' }),
    ).toBeInTheDocument()
  })
})
