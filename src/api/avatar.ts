import type { AvatarChoices } from '@/config/avatar'

export async function generateAvatar(choices: AvatarChoices, idToken: string) {
  const res = await fetch(import.meta.env.BASE_URL + 'api/avatar', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + idToken },
    cache: 'no-store',
    body: JSON.stringify(choices),
    signal: AbortSignal.timeout(28_000),
  })
  if (res.status === 401) throw new Error('登入已失效，請重新登入後再試。')
  if (res.status === 429) throw new Error('生成太頻繁，請至少等 1 分鐘，也可以先使用內建頭像。')
  if (!res.ok) throw new Error('AI 頭像暫時無法產生，也可以先使用內建頭像。')
  const data = await res.json()
  if (typeof data.imageBase64 !== 'string' || data.imageBase64.length > 2_400_100 ||
      !/^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(data.imageBase64)) {
    throw new Error('AI 圖片格式不正確。')
  }
  return data.imageBase64 as string
}
