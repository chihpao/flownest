import assert from 'node:assert/strict'
import { chatDayLabels } from '../src/utils/chatDayGroups.ts'
const a=new Date(2026,11,23,23,59).getTime(), b=new Date(2026,11,24,0,0).getTime()
const [x,y,z,w]=chatDayLabels([a,a+1,b,b+1])
assert.ok(x);assert.equal(y,null);assert.ok(z);assert.notEqual(x,z);assert.equal(w,null)
assert.deepEqual(chatDayLabels([null,NaN,Infinity]),[null,null,null])
assert.deepEqual(chatDayLabels([a,null,a+1]),[x,null,null])
assert.notEqual(chatDayLabels([a,new Date(2027,11,23).getTime()])[1],x)
console.log('4 date grouping cases passed')

import { chatLocalDayKey, chatAvailableDays, matchesChatDay } from '../src/utils/chatDayGroups.ts'
assert.equal(chatLocalDayKey(a),'2026-12-23')
assert.equal(chatLocalDayKey(b),'2026-12-24')
assert.equal(chatLocalDayKey(null),'')
assert.equal(chatLocalDayKey(Infinity),'')
assert.deepEqual(chatAvailableDays([a,b,a,null,b+1]),['2026-12-24','2026-12-23'])
assert.equal(matchesChatDay('2026-12-23',a),true)
assert.equal(matchesChatDay('2026-12-24',a),false)
assert.equal(matchesChatDay('',null),true)
assert.equal(matchesChatDay('2026-12-23',null),false)
console.log('9 local-calendar date filter cases passed')
