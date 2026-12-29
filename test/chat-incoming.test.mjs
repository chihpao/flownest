import assert from 'node:assert/strict'
import { countIncomingAfterTail as count } from '../src/utils/chatIncoming.ts'
const a={id:'a',senderId:'A'}, b={id:'b',senderId:'A'}, c={id:'c',senderId:'me'}, d={id:'d',senderId:'A'}
assert.equal(count([], [a,b], 'me'),0)
assert.equal(count([a], [a,b,c,d], 'me'),2)
assert.equal(count([a,b], [a,b], 'me'),0)
assert.equal(count([a,b], [d,a,b], 'me'),0)
assert.equal(count([a,b], [d], 'me'),0)
assert.equal(count([a], [a,b,b,c], 'me'),1)
console.log('6 incoming-tail rules pass')
