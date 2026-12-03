import { randomUUID } from 'node:crypto'
import { LIMITS } from '@shared/constants'

export interface Session {
  id: string
  path: string
  name: string
  size: number
  offset: number
  pageCount: number | null
  openedAt: number
}

const sessions = new Map<string, Session>()
const MAX_SESSIONS = 4

export function createSession(input: { path: string; name: string; size: number; offset: number }): Session {
  const session: Session = {
    id: randomUUID(),
    path: input.path,
    name: input.name,
    size: input.size,
    offset: input.offset,
    pageCount: null,
    openedAt: Date.now()
  }
  sessions.set(session.id, session)
  const stale = [...sessions.values()].sort((a, b) => a.openedAt - b.openedAt)
  while (sessions.size > MAX_SESSIONS && stale.length > 0) {
    const oldest = stale.shift()
    if (!oldest || oldest.id === session.id) continue
    sessions.delete(oldest.id)
  }
  return session
}

export function getSession(id: unknown): Session | undefined {
  if (typeof id !== 'string' || !/^[0-9a-f-]{36}$/i.test(id)) return undefined
  return sessions.get(id)
}

export function closeSession(id: string): void {
  sessions.delete(id)
}

export function updateSession(id: string, patch: { pageCount?: number; offset?: number }): Session | undefined {
  const session = getSession(id)
  if (!session) return undefined
  if (patch.pageCount != null) {
    if (!Number.isInteger(patch.pageCount) || patch.pageCount < 1 || patch.pageCount > LIMITS.maxViewPages) {
      return session
    }
    session.pageCount = patch.pageCount
  }
  if (patch.offset != null && Number.isInteger(patch.offset)) {
    session.offset = Math.max(-LIMITS.maxOffset, Math.min(LIMITS.maxOffset, patch.offset))
  }
  return session
}

export function sessionUrl(id: string): string {
  return `pagecut://session/${id}`
}
