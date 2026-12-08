import type { VercelRequest } from '@vercel/node'
import { getVercelOidcTokenSync } from '@vercel/oidc'

type Mode = 'text' | 'image'
type Body = { locale: 'zh' | 'en'; early: boolean }
const cooldown: Partial<Record<Mode, number>> = {}
const calls: Record<Mode, number[]> = { text: [], image: [] }
const inFlight: Record<Mode, number> = { text: 0, image: 0 }

export function isCrossSite(req: VercelRequest) {
  return req.headers['sec-fetch-site'] === 'cross-site'
}

export async function callFlowNestWorker(mode: Mode, body: Body) {
  const now = Date.now()
  if ((cooldown[mode] ?? 0) > now) throw new Error('inference_cooldown')
  calls[mode] = calls[mode].filter((ts) => now - ts < 60_000)
  if (inFlight[mode] >= (mode === 'text' ? 3 : 1) || calls[mode].length >= (mode === 'text' ? 12 : 2)) {
    throw new Error('inference_busy')
  }
  // Exact origin: never forward Vercel OIDC to an arbitrary configured hostname.
  const worker = 'https://flownest-ai.chihpaoo.workers.dev'

  const token = getVercelOidcTokenSync()
  calls[mode].push(now)
  inFlight[mode]++
  try {
    const result = await fetch(new URL('/' + mode, worker), {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(mode === 'text' ? 6500 : 18_000),
      headers: { authorization: 'Bearer ' + token, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
    if (!result.ok) {
      if ([401, 403, 429].includes(result.status)) cooldown[mode] = Date.now() + (result.status === 429 ? 60_000 : 10 * 60_000)
      if (result.status === 401 || result.status === 403) throw new Error('inference_authorization_rejected')
      if (result.status === 429) throw new Error('inference_busy')
      throw new Error('inference_worker_unavailable')
    }
    return await result.json()
  } finally {
    inFlight[mode]--
  }
}
