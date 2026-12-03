import { useApp } from '../store'

let pending: ((value: string | null) => void) | null = null

export function askPassword(wrong: boolean): Promise<string | null> {
  if (pending) pending(null)
  return new Promise((resolve) => {
    pending = resolve
    useApp.setState({ password: { wrong } })
  })
}

export function answerPassword(value: string | null): void {
  const resolve = pending
  pending = null
  useApp.setState({ password: null })
  resolve?.(value)
}
