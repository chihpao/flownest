// Group chronological messages by local calendar day, not a fixed 24-hour window.
export function chatDayLabels(timestamps: (number | null)[]): (string | null)[] {
  let previous = ''
  return timestamps.map(ms => {
    if (ms == null || !Number.isFinite(ms)) return null
    const date = new Date(ms)
    if (!Number.isFinite(date.getTime())) return null
    const key = [date.getFullYear(), date.getMonth(), date.getDate()].join('-')
    if (key === previous) return null
    previous = key
    return new Intl.DateTimeFormat('zh-TW', { year:'numeric', month:'long', day:'numeric', weekday:'short' }).format(date)
  })
}

// Stable local-calendar key for filtering only messages already loaded.
export function chatLocalDayKey(ms: number | null): string {
  if (ms == null || !Number.isFinite(ms)) return ''
  const date = new Date(ms)
  if (!Number.isFinite(date.getTime())) return ''
  return [date.getFullYear(), String(date.getMonth() + 1).padStart(2, '0'), String(date.getDate()).padStart(2, '0')].join('-')
}
export function chatAvailableDays(timestamps: (number | null)[]): string[] {
  return [...new Set(timestamps.map(chatLocalDayKey).filter(Boolean))].sort().reverse()
}
export function matchesChatDay(day: string, ms: number | null): boolean {
  return !day || chatLocalDayKey(ms) === day
}
