import type { VercelRequest, VercelResponse } from '@vercel/node'
import { tify } from 'chinese-conv/dist'
import { callFlowNestWorker, isCrossSite } from '../server/flowNestWorker.js'

const TEXT_MODELS = new Set(['@cf/qwen/qwen3-30b-a3b-fp8', '@cf/google/gemma-4-26b-a4b-it'])

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store')
  if (req.method !== 'POST') {
    res.setHeader('Allow','POST')
    return res.status(405).json({error:'Method not allowed.'})
  }
  if (isCrossSite(req)) return res.status(403).json({error:'Cross-site request denied.'})
  const locale = req.body?.locale === 'en' ? 'en' : 'zh'
  const early = req.body?.finishedEarly === true
  const start = Date.now()
  try {
    const result = await callFlowNestWorker('text',{locale,early})
    if (typeof result?.text !== 'string' || !result.text.trim() || result.text.length > 420 ||
        !TEXT_MODELS.has(result.model)) {
      return res.status(502).json({error:'Invalid AI response.'})
    }
    return res.status(200).json({
      prompt:early ? '提早結束' : '完成專注',
      locale, englishText:locale === 'en' ? result.text : '',
      translatedText:locale === 'zh' ? tify(result.text) : null,
      model:result.model, timings:{durationMs:Date.now()-start},
    })
  } catch (err: unknown) {
    const code = err instanceof Error && /^inference_[a-z_]+$/.test(err.message) ? err.message : 'inference_unavailable'
    return res.status(code === 'inference_busy' ? 429 : 503).json({error:'AI text unavailable.',code})
  }
}
