import assert from 'node:assert/strict'
import { shouldSendComposerKey as send } from '../src/utils/composerKeys.ts'
const key = overrides => ({ isComposing:false,keyCode:13,shiftKey:false,ctrlKey:false,metaKey:false,altKey:false,...overrides })
assert.equal(send(key({}),false),true)
assert.equal(send(key({}),true),false)
assert.equal(send(key({ctrlKey:true}),true),true)
assert.equal(send(key({metaKey:true}),true),true)
assert.equal(send(key({shiftKey:true}),false),false)
assert.equal(send(key({isComposing:true,ctrlKey:true}),true),false)
assert.equal(send(key({keyCode:229}),false),false)
assert.equal(send(key({altKey:true}),false),false)
console.log('8 composer keyboard rules pass')
