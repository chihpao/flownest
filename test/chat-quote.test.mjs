import assert from 'node:assert/strict'
import { quoteInDraft } from '../src/utils/chatQuote.ts'
assert.equal(quoteInDraft('', '甲\n乙', '朋友'), '引用 朋友：\n> 甲\n> 乙\n\n')
assert.equal(quoteInDraft('原稿', '甲', '我'), '原稿\n\n引用 我：\n> 甲\n\n')
assert.equal(quoteInDraft('原稿 ', '   ', '我'), '原稿 ')
assert.equal(quoteInDraft('', '測試', '名\n字'), '引用 名 字：\n> 測試\n\n')
assert.equal(quoteInDraft('', '🐈'.repeat(161), 'A'), '引用 A：\n> ' + '🐈'.repeat(160) + '…\n\n')
assert.equal(quoteInDraft('', '<script>文字</script>', ''), '引用 夥伴：\n> <script>文字</script>\n\n')
console.log('6 quote draft rules pass')
