import assert from 'node:assert/strict'
import { matchesConversationSearch as matches } from '../src/utils/conversationSearch.ts'
assert.equal(matches('　Ａ　示範 ', '合成夥伴 A', '示範訊息'), true)
assert.equal(matches('B','合成夥伴 A','示範訊息'),false)
assert.equal(matches('','合成夥伴 A','示範訊息'),true)
assert.equal(matches('草稿秘密','合成夥伴 A','示範訊息'),false)
assert.equal(matches('另一 則','合成夥伴 B','另一則示範'),true)
console.log('5 search rules pass; drafts excluded')

import { matchesHistorySender as sender } from '../src/utils/conversationSearch.ts'
assert.equal(sender('all','A','me'),true)
assert.equal(sender('mine','me','me'),true)
assert.equal(sender('mine','A','me'),false)
assert.equal(sender('partner','A','me'),true)
assert.equal(sender('partner','me','me'),false)
assert.equal(sender('mine','me',null),false)
assert.equal(sender('partner','', 'me'),false)
console.log('7 history sender rules pass')
