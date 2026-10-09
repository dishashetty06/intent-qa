import '@testing-library/jest-dom/vitest'
import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Vitest globals are off, so Testing Library cannot register its automatic
// cleanup; unmount rendered trees explicitly between tests. Clearing storage
// keeps a signed-in session from leaking into the next test.
afterEach(() => {
  cleanup()
  window.sessionStorage.clear()
})
