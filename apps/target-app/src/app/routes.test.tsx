import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { renderRoute } from '@/test/render-route'

describe('routes', () => {
  it('renders the home page at /', () => {
    renderRoute('/')

    expect(
      screen.getByRole('heading', { level: 1, name: 'Pipeline Console' }),
    ).toBeInTheDocument()
  })
})
