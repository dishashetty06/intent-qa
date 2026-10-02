import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/render-route'

function mainNav() {
  return screen.getByRole('navigation', { name: 'Main' })
}

describe('routes', () => {
  it('redirects / to the Pipelines page', async () => {
    renderRoute('/')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pipelines' }),
    ).toBeInTheDocument()
  })

  it('marks the current page in the main navigation', async () => {
    renderRoute('/runs')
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
    renderRoute('/pipelines')
    await screen.findByRole('heading', { level: 1, name: 'Pipelines' })

    await user.click(screen.getByRole('link', { name: 'Runs' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Runs' }),
    ).toBeInTheDocument()
    expect(mainNav()).toBeInTheDocument()
  })

  it('shows a not-found page with a way back for unknown URLs', async () => {
    const user = userEvent.setup()
    renderRoute('/does-not-exist')

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Page not found' }),
    ).toBeInTheDocument()

    await user.click(screen.getByRole('link', { name: 'Go to Pipelines' }))

    expect(
      await screen.findByRole('heading', { level: 1, name: 'Pipelines' }),
    ).toBeInTheDocument()
  })

  it('sets the document title for each page', async () => {
    renderRoute('/runs')

    await waitFor(() => {
      expect(document.title).toBe('Runs · Pipeline Console')
    })
  })
})
