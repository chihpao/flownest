const TEAM = 'chihpaos-projects';
const PROJECT = 'flownest';
const ROOT = 'https://oidc.vercel.com';
const AUDIENCE = 'https://vercel.com/chihpaos-projects';
const SUBJECT = 'owner:chihpaos-projects:project:flownest:environment:production';
const TEXT = '@cf/qwen/qwen3-30b-a3b-fp8';
const IMAGE = '@cf/black-forest-labs/flux-1-schnell';
const cache = new Map();
const calls = new Map();

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
});

function bytes(value) {
  if (!/^[A-Za-z0-9_-]+$/.test(value)) throw new Error('invalid encoding');
  return Uint8Array.from(atob(value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - value.length % 4) % 4)), c => c.charCodeAt(0));
}

function decode(value) { return JSON.parse(new TextDecoder().decode(bytes(value))); }

async function keys(issuer) {
  const current = cache.get(issuer);
  if (current && Date.now() < current.expires) return current.result;
  const result = (async () => {
    const get = async (url) => {
      const r = await fetch(url, { signal: AbortSignal.timeout(3500), redirect: 'error' });
      if (!r.ok) throw new Error('issuer unreachable');
      return await r.json();
    };
    const config = await get(issuer + '/.well-known/openid-configuration');
    if (config.issuer !== issuer || typeof config.jwks_uri !== 'string') throw new Error('issuer mismatch');
    const keyset = new URL(config.jwks_uri);
    if (keyset.origin !== ROOT || keyset.username || keyset.password || keyset.search || keyset.hash)
      throw new Error('invalid keyset source');
    const set = await get(keyset.href);
    if (!Array.isArray(set.keys) || !set.keys.length) throw new Error('missing keys');
    return set.keys;
  })();
  cache.set(issuer, { expires: Date.now() + 5 * 60_000, result });
  try { return await result; } catch (e) { cache.delete(issuer); throw e; }
}

async function authorized(req, env) {
  try {
    const header = req.headers.get('authorization') ?? '';
    if (header.length > 10240 || !header.startsWith('Bearer ')) return false;
    const pieces = header.slice(7).split('.');
    if (pieces.length !== 3) return false;
    const [protectedHeader, payload, signature] = pieces;
    const h = decode(protectedHeader), c = decode(payload), now = Math.floor(Date.now() / 1000);
    if (h.alg !== 'RS256' || typeof h.kid !== 'string' || h.kid.length > 128 || h.crit) return false;
    if (c.iss !== ROOT + '/' + TEAM && c.iss !== ROOT) return false;
    const aud = c.aud === AUDIENCE || (Array.isArray(c.aud) && c.aud.length === 1 && c.aud[0] === AUDIENCE);
    if (!aud || c.sub !== SUBJECT || c.owner !== TEAM || c.project !== PROJECT || c.environment !== 'production') return false;
    if (!Number.isInteger(c.iat) || !Number.isInteger(c.nbf) || !Number.isInteger(c.exp) ||
        c.iat > now + 30 || c.nbf > now + 30 || c.exp <= now || c.exp < c.nbf ||
        c.exp - c.iat > 2 * 60 * 60 + 30) return false;
    if (!/^prj_[A-Za-z0-9]+$/.test(env.FLOWNEST_VERCEL_PROJECT_ID ?? '') ||
        c.project_id !== env.FLOWNEST_VERCEL_PROJECT_ID) return false;
    if (env.FLOWNEST_VERCEL_OWNER_ID && c.owner_id !== env.FLOWNEST_VERCEL_OWNER_ID) return false;
    const jwks = await keys(c.iss);
    const jwk = jwks.find(k => k.kid === h.kid && k.kty === 'RSA' && (!k.alg || k.alg === 'RS256') &&
      (!k.use || k.use === 'sig'));
    if (!jwk) return false;
    const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
    return await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, bytes(signature), new TextEncoder().encode(protectedHeader + '.' + payload));
  } catch { return false; }
}

function withinLimits(action) {
  const now = Date.now();
  const current = calls.get(action);
  const bucket = !current || now >= current.reset ? { used: 0, reset: now + 60000 } : current;
  calls.set(action,bucket);
  return ++bucket.used <= (action === 'text' ? 15 : 2);
}

export default {
  async fetch(req, env) {
    const action = new URL(req.url).pathname.slice(1);
    if (req.method !== 'POST' || (action !== 'text' && action !== 'image')) return json({error:'not_found'},404);
    if (!(await authorized(req, env))) return json({error:'unauthorized'},401);
    if (!withinLimits(action)) return json({error:'rate_limited'},429);
    const body = await req.text();
    if (body.length > 120) return json({error:'invalid_request'},400);
    let data;
    try { data = JSON.parse(body); } catch { return json({error:'invalid_request'},400); }
    if (!data || Array.isArray(data) || Object.keys(data).some(k => k !== 'locale' && k !== 'early') ||
        !['zh','en'].includes(data.locale) || typeof data.early !== 'boolean') return json({error:'invalid_request'},400);
    try {
      if (action === 'text') {
        const zh = data.locale === 'zh';
        const output = await env.AI.run(TEXT, {
          messages: [
            { role:'system',content: zh
              ? '你是台灣的專注計時器。以繁體中文寫一到兩句自然、簡短的鼓勵，不要標題或提問。'
              : 'Write one or two concise encouraging sentences. No heading or question.' },
            { role:'user',content:data.early
              ? 'A fictional person ended a focus session early. Acknowledge their effort.'
              : 'A fictional person completed a focus session. Suggest a short rest.' },
          ], max_tokens:100, temperature:0.65,
        });
        const value = typeof output?.response === 'string' ? output.response.replace(/<think>[\s\S]*?<\/think>/g,'').trim() : '';
        if (!value || value.length > 420 || (zh && !/\p{Script=Han}/u.test(value))) return json({error:'invalid_result'},502);
        return json({ text:value, model:TEXT });
      }
      const output = await env.AI.run(IMAGE, {
        prompt:data.early ? 'Quiet small restful lake in pastel mist at dawn, refined editorial illustration, no text, no people.'
          : 'Golden morning light reflected on a calm forest lake, refined editorial illustration, airy composition, no text, no people.',
        steps:4,
      });
      if (typeof output?.image !== 'string' || !/^\/9j\/[A-Za-z0-9+/=]+$/.test(output.image) ||
          output.image.length > 2400000) return json({error:'invalid_result'},502);
      return json({ imageBase64:'data:image/jpeg;base64,' + output.image, model:IMAGE });
    } catch { return json({error:'inference_unavailable'},503); }
  },
};
