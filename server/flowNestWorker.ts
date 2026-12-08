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

// Temporary diagnostics: these fixed booleans only explain a rejected request.
// Never log the JWT, decoded claim values, account IDs, or exact timestamps.
function oidcShape(token: string) {
  try {
    const [header, payload] = token.split('.')
    const h = JSON.parse(Buffer.from(header, 'base64url').toString('utf8'))
    const c = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'))
    const team = 'chihpaos-projects'
    const aud = 'https://vercel.com/' + team
    const now = Math.floor(Date.now() / 1000)
    return {
      decoded: true,
      algMatches: h.alg === 'RS256',
      hasSigningKeyId: typeof h.kid === 'string',
      issuerMatches: c.iss === 'https://oidc.vercel.com/' + team || c.iss === 'https://oidc.vercel.com',
      audienceMatches: c.aud === aud || (Array.isArray(c.aud) && c.aud.length === 1 && c.aud[0] === aud),
      productionSubjectMatches: c.sub === 'owner:' + team + ':project:flownest:environment:production',
      ownerMatches: c.owner === team,
      projectMatches: c.project === 'flownest',
      environmentMatches: c.environment === 'production',
      notBeforePresent: Number.isInteger(c.nbf),
      issuedPresent: Number.isInteger(c.iat),
      expiryPresent: Number.isInteger(c.exp),
      timeBoundsMatch: Number.isInteger(c.iat) && Number.isInteger(c.exp) &&
        c.iat <= now + 30 && c.exp > now && c.exp - c.iat <= 2 * 60 * 60 + 30,
      projectIdPresentAndWellFormed: typeof c.project_id === 'string' && /^prj_[A-Za-z0-9]+$/.test(c.project_id),
    }
  } catch { return { decoded: false } }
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
      if ([401, 403, 429].includes(result.status)) cooldown[mode] = Date.now() + 60_000
      if (result.status === 401 || result.status === 403) {
        console.warn('FlowNest OIDC shape', JSON.stringify(oidcShape(token)))
        throw new Error('inference_authorization_rejected')
      }
      if (result.status === 429) throw new Error('inference_busy')
      throw new Error('inference_worker_unavailable')
    }
    return await result.json()
  } finally {
    inFlight[mode]--
  }
}
