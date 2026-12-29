// A lightweight plain-text quote, explicitly inserted into the unsent draft.
// No message IDs, hidden metadata, or network operations are involved.
export function quoteInDraft(draft: string, text: string, sender: string): string {
  const body = text.trim()
  if (!body) return draft
  const points = Array.from(body)
  const excerpt = points.slice(0, 160).join('') + (points.length > 160 ? '…' : '')
  const label = sender.replace(/\s+/g, ' ').trim() || '夥伴'
  const quoted = [`引用 ${label}：`, ...excerpt.split(/\r?\n/).map(line => '> ' + line)].join('\n')
  return (draft.length ? draft + '\n\n' : '') + quoted + '\n\n'
}
