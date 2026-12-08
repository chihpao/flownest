import type { VercelRequest, VercelResponse } from '@vercel/node'
import { callFlowNestWorker, isCrossSite } from '../server/flowNestWorker.js'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control','no-store')
  if (req.method !== 'POST') {
    res.setHeader('Allow','POST')
    return res.status(405).json({error:'Method not allowed.'})
  }
  if (isCrossSite(req)) return res.status(403).json({error:'Cross-site request denied.'})
  if (!req.body?.session || typeof req.body.session.finishedEarly !== 'boolean') {
    return res.status(400).json({error:'Only fixed focus illustrations are supported.'})
  }
  const early = req.body.session.finishedEarly
  const start = Date.now()
  try {
    const result = await callFlowNestWorker('image',{locale:'zh',early})
    if (typeof result?.imageBase64 !== 'string' || result.imageBase64.length > 2400100 ||
        !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(result.imageBase64) ||
        result.model !== '@cf/black-forest-labs/flux-1-schnell') {
      return res.status(502).json({error:'Invalid AI image.'})
    }
    return res.status(200).json({
      prompt:early ? '晨霧湖景' : '金色湖景', model:result.model,
      guidanceScale:0, steps:4, imageBase64:result.imageBase64,
      timings:{durationMs:Date.now()-start},
    })
  } catch (err: unknown) {
    const code = err instanceof Error && /^inference_[a-z_]+$/.test(err.message) ? err.message : 'inference_unavailable'
    return res.status(code === 'inference_busy' ? 429 : 503).json({error:'AI images unavailable.',code})
  }
}
