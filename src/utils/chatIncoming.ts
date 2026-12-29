// UI-only count of new incoming messages appended since the last snapshot. Never counts initial or older loaded history.
type Row = { id: string; senderId: string }
export function countIncomingAfterTail(previous: readonly Row[], current: readonly Row[], myUid: string): number {
  if (!previous.length) return 0
  const tail = current.findIndex(row => row.id === previous[previous.length - 1]?.id)
  if (tail === -1) return 0
  const seen = new Set(previous.map(row => row.id))
  let count = 0
  for (const row of current.slice(tail + 1)) {
    if (!seen.has(row.id) && row.senderId !== myUid) count++
    seen.add(row.id)
  }
  return count
}
