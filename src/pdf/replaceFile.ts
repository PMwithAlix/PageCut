import { existsSync } from 'node:fs'
import { rename, rm } from 'node:fs/promises'

export async function replaceFile(source: string, destination: string): Promise<void> {
  const backup = `${destination}.pagecut-bak`
  await rm(backup, { force: true })
  let backedUp = false
  try {
    if (existsSync(destination)) {
      await rename(destination, backup)
      backedUp = true
    }
    await rename(source, destination)
  } catch (error) {
    if (backedUp && !existsSync(destination) && existsSync(backup)) {
      await rename(backup, destination).catch(() => undefined)
    }
    throw error
  }
  await rm(backup, { force: true }).catch(() => undefined)
}
