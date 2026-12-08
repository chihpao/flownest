import type { VercelRequest, VercelResponse } from '@vercel/node'
import { getVercelOidcTokenSync } from '@vercel/oidc'

const MODEL = 'nvidia/nemotron-3.5-lightning-free'
const GATEWAY = 'https://ai-gateway.vercel.sh/v1'
const PRICE_TTL_MS = 10 * 60_000
let priceCheck: { expires: number; enabled: Promise<boolean> } | undefined
let recentRequests: number[] = []
let active = 0

// Fail closed on any missing/unknown price. Never substitute a billable model.
function freeModelAvailable(): Promise<boolean> {
  if (priceCheck && Date.now() < priceCheck.expires) return priceCheck.enabled
  const enabled = (async () => {
    try {
      const response = await fetch(`${GATEWAY}/models`, { signal: AbortSignal.timeout(1800) })
      if (!response.ok) return false
      const catalog = await response.json()
      const pricing = catalog?.data?.find((entry: any) => entry?.id === MODEL)?.pricing
      const isZero = (value: unknown) =>
        typeof value === 'number' ? value === 0 : typeof value === 'string' && /^0+(?:\.0+)?$/.test(value)
      return !!pricing && isZero(pricing.input) && isZero(pricing.output) &&
        Object.values(pricing).every(isZero)
    } catch {
      return false
    }
  })()
  priceCheck = { expires: Date.now() + PRICE_TTL_MS, enabled }
  return enabled
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed.' })
  }
  // Disallow browser callers on unrelated sites, in addition to the upstream quota.
  if (req.headers['sec-fetch-site'] === 'cross-site') {
    return res.status(403).json({ error: 'Cross-site request denied.' })
  }
  let oidc: string
  try {
    oidc = getVercelOidcTokenSync()
  } catch {
    return res.status(503).json({ error: 'AI gateway unavailable.', code: 'gateway_credentials_unavailable' })
  }

  // Only these two choices affect the provider input. Never send titles,
  // free text, duration, account details, or session timestamps to the model.
  const zh = req.body?.locale !== 'en'
  const early = req.body?.finishedEarly === true
  const now = Date.now()
  recentRequests = recentRequests.filter((time) => now - time < 60_000)
  if (active >= 3 || recentRequests.length >= 12) {
    return res.status(429).json({ error: 'AI temporarily busy.' })
  }
  recentRequests.push(now)
  active++
  try {
    if (!(await freeModelAvailable())) {
      return res.status(503).json({ error: 'No verified zero-price model available.' })
    }
    const response = await fetch(`${GATEWAY}/chat/completions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${oidc}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(5500),
      body: JSON.stringify({
        model: MODEL,
        max_tokens: 160,
        temperature: 0.7,
        messages: [
          { role: 'system', content: zh
            ? '你是專注計時器的友善引導員。只用自然的台灣繁體中文，寫一至兩句簡短肯定，不要標題、問句或表情符號。'
            : 'You are a kind focus coach. Reply in English with one or two grounded, concise sentences. No headings, questions, or emoji.' },
          { role: 'user', content: early
            ? 'A fictional focus session ended early. Acknowledge the effort and suggest a small next step.'
            : 'A fictional focus session finished. Acknowledge taking time to focus and suggest a short break.' }
        ]
      })
    })
    if (!response.ok) {
      console.warn('FlowNest encouragement gateway status', response.status)
      const code = response.status === 401 || response.status === 403
        ? 'gateway_authorization_rejected'
        : response.status === 402 || response.status === 429
          ? 'gateway_quota_unavailable'
          : response.status === 400 ? 'gateway_request_rejected' : 'gateway_upstream_unavailable'
      return res.status(response.status === 429 ? 429 : 503).json({ error: 'AI gateway unavailable.', code })
    }
    const result = await response.json()
    const raw = result?.choices?.[0]?.message?.content
    const text = typeof raw === 'string' ? raw.trim() : ''
    if (!text || text.length > 420 || (zh && !/\p{Script=Han}/u.test(text))) {
      return res.status(502).json({ error: 'Invalid AI response.' })
    }
    return res.status(200).json({
      prompt: early ? '提早結束' : '完成專注',
      locale: zh ? 'zh' : 'en',
      englishText: zh ? '' : text,
      translatedText: zh ? text : null,
      model: MODEL,
      timings: { durationMs: Date.now() - now }
    })
  } catch {
    return res.status(503).json({ error: 'AI gateway unavailable.', code: 'gateway_connection_unavailable' })
  } finally {
    active--
  }
}
