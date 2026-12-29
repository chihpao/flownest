// Search only visible contact metadata and already loaded last-message preview.
export function matchesConversationSearch(query: string, displayName: string, preview: string): boolean {
  const terms = query.normalize('NFKC').trim().toLocaleLowerCase().split(/\s+/).filter(Boolean)
  const haystack = [displayName, preview].join(' ').normalize('NFKC').toLocaleLowerCase()
  return terms.every(term => haystack.includes(term))
}

export type SenderScope = 'all' | 'mine' | 'partner'
// Limit already-loaded message search without changing the conversation or backend.
export function matchesHistorySender(scope: SenderScope, sender: string, own: string | null): boolean {
  if (scope === 'all') return true
  if (!own || !sender) return false
  return scope === 'mine' ? sender === own : sender !== own
}
