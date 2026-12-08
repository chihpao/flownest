import type { VercelRequest, VercelResponse } from '@vercel/node'
import { callFlowNestWorker, isCrossSite } from '../server/flowNestWorker.js'

const PROJECT_ID = 'flownest-focus'
const CHARACTERS = ['cat', 'fox', 'owl'] as const
const STYLES = ['ink', 'clay', 'poster'] as const
const PALETTES = ['moss', 'peach', 'indigo'] as const

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control','no-store')
  if (req.method !== 'POST') return res.status(405).json({error:'Method not allowed.'})
  if (isCrossSite(req)) return res.status(403).json({error:'Cross-site request denied.'})
  const header = req.headers.authorization
  if (typeof header !== 'string' || header.length > 8192 || !/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(header)) {
    return res.status(401).json({error:'Sign in required.'})
  }
  const body = req.body
  if (!body || typeof body !== 'object' || Array.isArray(body) ||
      Object.keys(body).some(key => !['character','style','palette'].includes(key)) ||
      !CHARACTERS.includes(body.character) || !STYLES.includes(body.style) || !PALETTES.includes(body.palette)) {
    return res.status(400).json({error:'Invalid avatar choices.'})
  }
  const key = process.env.VITE_FIREBASE_API_KEY
  if (!key || process.env.VITE_FIREBASE_PROJECT_ID !== PROJECT_ID) {
    return res.status(503).json({error:'Avatar service unavailable.'})
  }
  try {
    // Trusted Google Identity Toolkit endpoint verifies the end-user Firebase ID
    // token for this exact project. Never send account/token data to Workers AI.
    const identity = await fetch('https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=' + encodeURIComponent(key), {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(3500),
      headers: {'content-type':'application/json'},
      body: JSON.stringify({idToken:header.slice(7)}),
    })
    if (!identity.ok) {
      return res.status([400,401,403].includes(identity.status) ? 401 : 503).json({error:'Avatar sign-in could not be verified.'})
    }
    const data = await identity.json()
    const uid = data?.users?.length === 1 && data.users[0]?.disabled !== true ? data.users[0]?.localId : null
    if (typeof uid !== 'string' || !/^[a-zA-Z0-9_-]{1,128}$/.test(uid)) return res.status(401).json({error:'Sign in required.'})

    // Firestore verifies the same project's token and evaluates a server
    // timestamp against existing quota data atomically, across Vercel instances.
    const db = `projects/${PROJECT_ID}/databases/(default)`
    const resource = `${db}/documents/avatarGenerationQuota/${uid}`
    const quota = await fetch(`https://firestore.googleapis.com/v1/${db}/documents:commit`, {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(3500),
      headers: {authorization:header,'content-type':'application/json'},
      body: JSON.stringify({writes:[{
        update:{name:resource,fields:{}},
        updateTransforms:[{fieldPath:'lastRequestAt',setToServerValue:'REQUEST_TIME'}],
      }]}),
    })
    if (!quota.ok) {
      return res.status([403,409,429].includes(quota.status) ? 429 : 503).json({error:'Avatar quota unavailable.'})
    }

    const {character,style,palette} = body
    const result = await callFlowNestWorker('avatar',{character,style,palette})
    if (result?.model !== '@cf/black-forest-labs/flux-1-schnell' ||
        typeof result?.imageBase64 !== 'string' || result.imageBase64.length > 2400100 ||
        !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(result.imageBase64)) {
      return res.status(502).json({error:'Invalid AI avatar.'})
    }
    return res.status(200).json({imageBase64:result.imageBase64,model:result.model})
  } catch (err: unknown) {
    return res.status(err instanceof Error && err.message === 'inference_busy' ? 429 : 503).json({error:'AI avatar unavailable.'})
  }
}
