// Unsent text lives in memory for the current mounted chat session only.
// It must never move to another recipient or survive a user/session reset.
export function createChatDrafts() {
  const drafts = new Map<string, string>()
  return {
    get(chatId: string | null): string {
      return chatId ? drafts.get(chatId) ?? '' : ''
    },
    set(chatId: string | null, value: string) {
      if (!chatId) return
      if (value) drafts.set(chatId, value)
      else drafts.delete(chatId)
    },
    clearIfUnchanged(chatId: string, sentValue: string) {
      if (drafts.get(chatId) === sentValue) drafts.delete(chatId)
    },
    reset() {
      drafts.clear()
    }
  }
}
