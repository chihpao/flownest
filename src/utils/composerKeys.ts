type ComposerKey = Pick<KeyboardEvent, 'isComposing' | 'keyCode' | 'shiftKey' | 'ctrlKey' | 'metaKey' | 'altKey'>
export function shouldSendComposerKey(event: ComposerKey, longForm: boolean): boolean {
  if (event.isComposing || event.keyCode === 229 || event.shiftKey || event.altKey) return false
  return longForm ? (event.ctrlKey || event.metaKey) : !event.ctrlKey && !event.metaKey
}
