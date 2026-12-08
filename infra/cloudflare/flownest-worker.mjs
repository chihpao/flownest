const TEXT_MODELS = ['@cf/qwen/qwen3-30b-a3b-fp8','@cf/google/gemma-4-26b-a4b-it'];
const IMAGE = '@cf/black-forest-labs/flux-1-schnell';
const calls = new Map();
const CHARACTERS = Object.freeze({cat:'round curious cat', fox:'gentle fox with tall ears', owl:'small owl with friendly round eyes'});
const STYLES = Object.freeze({ink:'elegant hand-drawn ink and paper texture', clay:'soft sculpted clay character', poster:'bold geometric vector poster'});
const PALETTES = Object.freeze({moss:'sage and dark fern', peach:'peach and rust orange', indigo:'indigo and lavender'});
function avatarPrompt(data) {
  if (!data || Array.isArray(data) || Object.keys(data).length !== 3 ||
    typeof data?.character !== 'string' || typeof data.style !== 'string' || typeof data.palette !== 'string' || !Object.hasOwn(CHARACTERS,data.character) || !Object.hasOwn(STYLES,data.style) ||
    !Object.hasOwn(PALETTES,data.palette)) return null;
  return `Centered square profile illustration of a ${CHARACTERS[data.character]}, ${STYLES[data.style]}, ${PALETTES[data.palette]} palette, large clear silhouette, calm plain background, generous circle-crop margin, no text, no signature, no people.`;
}

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' },
});

const utf8 = new TextEncoder();
const probe = utf8.encode('FlowNest private Workers AI gateway v1');
const validSecret = (value) => typeof value === 'string' &&
  /^(?:[a-zA-Z0-9_-]{43}|[a-fA-F0-9]{64})$/.test(value);

async function authorized(req, env) {
  const header = req.headers.get('authorization') ?? '';
  const expected = env.FLOWNEST_WORKER_SECRET;
  const provided = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!validSecret(expected) || !validSecret(provided)) return false;
  try {
    const algorithm = { name: 'HMAC', hash: 'SHA-256' };
    const [checker, candidate] = await Promise.all([
      crypto.subtle.importKey('raw', utf8.encode(expected), algorithm, false, ['verify']),
      crypto.subtle.importKey('raw', utf8.encode(provided), algorithm, false, ['sign']),
    ]);
    const proof = await crypto.subtle.sign('HMAC', candidate, probe);
    return await crypto.subtle.verify('HMAC', checker, proof, probe);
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
    if (req.method !== 'POST' || !['text','image','avatar'].includes(action)) return json({error:'not_found'},404);
    if (!(await authorized(req, env))) return json({error:'unauthorized'},401);
    if (!withinLimits(action === 'avatar' ? 'image' : action)) return json({error:'rate_limited'},429);
    const body = await req.text();
    if (body.length > 120) return json({error:'invalid_request'},400);
    let data;
    try { data = JSON.parse(body); } catch { return json({error:'invalid_request'},400); }
    const customAvatar = action === 'avatar' ? avatarPrompt(data) : null;
    if (action === 'avatar') {
      if (!customAvatar) return json({error:'invalid_request'},400);
    } else if (!data || Array.isArray(data) || Object.keys(data).some(k => k !== 'locale' && k !== 'early') ||
        !['zh','en'].includes(data.locale) || typeof data.early !== 'boolean') return json({error:'invalid_request'},400);
    try {
      if (action === 'text') {
        const zh = data.locale === 'zh';
        for (const model of TEXT_MODELS) {
          try {
            const user = data.early ? 'A fictional person ended a focus session early. Acknowledge their effort.'
              : 'A fictional person completed a focus session. Suggest a short rest.';
            const output = await env.AI.run(model, {
              messages: [
                { role:'system',content: zh
                  ? '你是台灣的專注計時器。只寫一到兩句自然、簡短的台灣繁體中文鼓勵，無標題、不要提問，不寫思考過程。'
                  : 'Write one or two concise encouraging sentences. No heading or question.' },
                { role:'user', content:user + (model === TEXT_MODELS[0] ? ' /no_think' : '') },
              ], max_tokens:220, temperature:0.65,
              ...(model === TEXT_MODELS[1] ? { chat_template_kwargs: { enable_thinking:false } } : {}),
            });
            const result = output?.result ?? output;
            const raw = result?.choices?.[0]?.message?.content ?? result?.choices?.[0]?.text ?? result?.response;
            const text = typeof raw === 'string' ? raw : Array.isArray(raw)
              ? raw.map(x => typeof x?.text === 'string' ? x.text : '').join('') : '';
            const value = text.replace(/<think>[\s\S]*?<\/think>/gi,'').trim();
            if (!value) { console.warn('FlowNest AI', 'empty_text'); continue; }
            if (value.length > 420 || /<think>/i.test(value) || (zh && !/\p{Script=Han}/u.test(value))) {
              console.warn('FlowNest AI', 'invalid_visible_text'); continue;
            }
            return json({ text:value, model });
          } catch { console.warn('FlowNest AI', 'provider_error'); }
        }
        return json({error:'inference_unavailable'},503);
      }
      const output = await env.AI.run(IMAGE, {
        prompt:customAvatar || (data.early ? 'Quiet small restful lake in pastel mist at dawn, refined editorial illustration, no text, no people.'
          : 'Golden morning light reflected on a calm forest lake, refined editorial illustration, airy composition, no text, no people.'),
        steps:4,
      });
      if (typeof output?.image !== 'string' || !/^\/9j\/[A-Za-z0-9+/=]+$/.test(output.image) ||
          output.image.length > 2400000) return json({error:'invalid_result'},502);
      return json({ imageBase64:'data:image/jpeg;base64,' + output.image, model:IMAGE });
    } catch { return json({error:'inference_unavailable'},503); }
  },
};
