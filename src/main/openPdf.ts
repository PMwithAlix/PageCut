import { LIMITS } from '@shared/constants'
import type { SessionInfo } from '@shared/types'
import { inspectPdfFile } from '@pdf/inspectPdf'
import { findRecent, touchRecent } from './library'
import { getSettings } from './settingsStore'
import { createSession, sessionUrl } from './sessions'

export async function openPdf(filePath: string): Promise<SessionInfo> {
  const inspected = await inspectPdfFile(filePath)
  const recent = findRecent(inspected.path)
  const offset = recent?.offset ?? getSettings().defaultOffset
  const session = createSession({
    path: inspected.path,
    name: inspected.name,
    size: inspected.size,
    offset
  })
  if (recent?.pageCount && recent.pageCount > 0 && recent.pageCount <= LIMITS.maxViewPages) {
    session.pageCount = recent.pageCount
  }
  touchRecent({
    path: inspected.path,
    name: inspected.name,
    size: inspected.size,
    pageCount: session.pageCount,
    offset
  })
  return publishSession(session)
}

export function publishSession(session: { id: string; name: string; size: number; offset: number }): SessionInfo {
  return {
    id: session.id,
    name: session.name,
    size: session.size,
    url: sessionUrl(session.id),
    offset: session.offset,
    warning: session.size >= LIMITS.warnFileBytes ? 'large' : null
  }
}
