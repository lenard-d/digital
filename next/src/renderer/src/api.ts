import type { DnApi } from '../../preload'

declare global {
  interface Window {
    dn: DnApi
  }
}

export const dn = window.dn

export class CoreError extends Error {
  constructor(
    message: string,
    readonly detail: string,
  ) {
    super(message)
  }
}

/** Sends a request to the Java core. Rejects with a CoreError that carries a user message. */
export async function core<T>(method: string, params?: Record<string, unknown>): Promise<T> {
  const r = (await dn.request(method, params)) as { ok: true; result: T } | { ok: false; error: { message: string; detail: string } }
  if (!r.ok) throw new CoreError(r.error.message, r.error.detail)
  return r.result
}
