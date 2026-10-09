import { beforeEach, describe, expect, it } from 'vitest'
import { clearSession, readSession, writeSession } from './session-storage'

const storage = window.sessionStorage
const user = { email: 'analyst@example.com' }

describe('session storage', () => {
  beforeEach(() => {
    storage.clear()
  })

  it('returns null when no session is stored', () => {
    expect(readSession(storage)).toBeNull()
  })

  it('reads back a written session', () => {
    writeSession(storage, user)

    expect(readSession(storage)).toEqual(user)
  })

  it('removes the session on clear', () => {
    writeSession(storage, user)
    clearSession(storage)

    expect(readSession(storage)).toBeNull()
  })

  it('ignores a stored value that is not valid JSON', () => {
    storage.setItem('pipeline-console:session', '{not json')

    expect(readSession(storage)).toBeNull()
  })

  it('ignores a stored value with the wrong shape', () => {
    storage.setItem('pipeline-console:session', JSON.stringify({ name: 'x' }))

    expect(readSession(storage)).toBeNull()
  })
})
