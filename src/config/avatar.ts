export const AVATAR_CHARACTERS = [
  { id: 'cat', label: '貓咪' },
  { id: 'fox', label: '狐狸' },
  { id: 'owl', label: '貓頭鷹' },
] as const
export const AVATAR_STYLES = [
  { id: 'ink', label: '手繪線稿' },
  { id: 'clay', label: '黏土公仔' },
  { id: 'poster', label: '幾何海報' },
] as const
export const AVATAR_PALETTES = [
  { id: 'moss', label: '晨霧綠' },
  { id: 'peach', label: '蜜桃橘' },
  { id: 'indigo', label: '星夜藍' },
] as const

export type AvatarChoices = {
  character: typeof AVATAR_CHARACTERS[number]['id']
  style: typeof AVATAR_STYLES[number]['id']
  palette: typeof AVATAR_PALETTES[number]['id']
}

export const SAVED_AVATAR_SIZE = 192
export const MAX_AVATAR_DATA_LENGTH = 24_000

export function isSavedAvatar(value: unknown): value is string {
  return typeof value === 'string' && value.length <= MAX_AVATAR_DATA_LENGTH
    && /^data:image\/jpeg;base64,\/9j\/[A-Za-z0-9+/=]+$/.test(value)
}

export async function compressAvatar(source: string): Promise<string> {
  const image = new Image()
  image.src = source
  await image.decode()
  if (!image.naturalWidth || !image.naturalHeight) throw new Error('無法讀取頭像圖片。')

  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = SAVED_AVATAR_SIZE
  const context = canvas.getContext('2d')
  if (!context) throw new Error('瀏覽器無法處理頭像。')
  const side = Math.min(image.naturalHeight,image.naturalWidth)
  context.fillStyle = '#ffffff'
  context.fillRect(0,0,SAVED_AVATAR_SIZE,SAVED_AVATAR_SIZE)
  context.drawImage(image, (image.naturalWidth-side)/2, (image.naturalHeight-side)/2, side, side,
    0,0,SAVED_AVATAR_SIZE,SAVED_AVATAR_SIZE)
  for (const quality of [0.86,0.74,0.62,0.5,0.38]) {
    const jpeg = canvas.toDataURL('image/jpeg', quality)
    if (isSavedAvatar(jpeg)) return jpeg
  }
  throw new Error('頭像壓縮後仍過大，請選擇另一個樣式。')
}

export function builtInAvatar(choices: AvatarChoices): string {
  const colors = {
    moss: ['#d5ebdf','#4a7364','#27473d'],
    peach: ['#ffe2d4','#bd6c51','#6c3d2d'],
    indigo: ['#dddffc','#646cb6','#292f5d'],
  }[choices.palette]
  const [background,face,detail] = colors
  const ears = choices.character === 'owl'
    ? '<path d="M46 72 46 46l30 19m70 7v-26l-30 19" />'
    : '<path d="M50 76 51 33l39 33m52 10-1-43-39 33" />'
  const center = choices.character === 'owl'
    ? '<path d="m91 104 5 7 5-7Z" /><circle cx="72" cy="91" r="10" /><circle cx="120" cy="91" r="10" />'
    : '<circle cx="73" cy="93" r="6" /><circle cx="119" cy="93" r="6" /><path d="m91 107 5 4 5-4Z" />'
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 192"><rect width="192" height="192" fill="${background}"/><circle cx="156" cy="40" r="12" fill="#fff" opacity=".47"/><g fill="${face}" stroke="${detail}" stroke-width="${choices.style==='ink'?4:0}" stroke-linejoin="round">${ears}<circle cx="96" cy="103" r="51"/></g><g fill="${detail}">${center}</g></svg>`
  return 'data:image/svg+xml,' + encodeURIComponent(svg)
}
