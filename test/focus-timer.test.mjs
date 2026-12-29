import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  finishFocusTimer,
  focusTimeRemaining,
  readFocusTimer,
  startFocusTimer,
  toggleFocusPause,
  writeFocusTimer,
} from '../src/data/focusTimer.ts'
import { addLocalSession, listLocalSessions } from '../src/data/localSessions.ts'

const minute = 60_000
const startedAt = 1_800_000_000_000
const settings = {
  title: '校對稿件',
  minutesPlanned: 25,
  intentId: 'deep-work',
  ambientId: null,
  breakMinutes: 5,
}

function mockStorage(t) {
  const values = new Map()
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
  }
  for (const [key, value] of Object.entries({ localStorage: storage, window: { localStorage: storage } })) {
    const previous = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, { configurable: true, value })
    t.after(() => {
      if (previous) Object.defineProperty(globalThis, key, previous)
      else delete globalThis[key]
    })
  }
}

test('recovers a running timer, completes at its deadline and keeps a single guest record', (t) => {
  mockStorage(t)
  const timer = startFocusTimer(null, settings, startedAt)
  const reopened = readFocusTimer(null)
  assert.deepEqual(reopened, timer)
  assert.equal(focusTimeRemaining(reopened, startedAt + 12 * minute), 13 * minute)

  const finished = finishFocusTimer(reopened, startedAt + 30 * minute)
  assert.deepEqual(finished.phase, {
    kind: 'pending', finishedAt: startedAt + 25 * minute, minutesActual: 25, finishedEarly: false,
  })
  writeFocusTimer(null, finished)
  assert.strictEqual(finishFocusTimer(finished, startedAt + 40 * minute), finished)

  const record = {
    title: finished.title,
    startedAt: finished.startedAt,
    minutesPlanned: finished.minutesPlanned,
    minutesActual: finished.phase.minutesActual,
    finishedAt: finished.phase.finishedAt,
  }
  addLocalSession(record, finished.id)
  addLocalSession(record, finished.id)
  assert.equal(listLocalSessions().length, 1)
  assert.equal(listLocalSessions()[0].finishedAt, startedAt + 25 * minute)
})

test('keeps the paused remainder on restart and excludes the pause from recorded focus', (t) => {
  mockStorage(t)
  const timer = startFocusTimer('person-a', settings, startedAt)
  const paused = toggleFocusPause(timer, startedAt + 10 * minute)
  writeFocusTimer(paused.ownerId, paused)
  const reopened = readFocusTimer('person-a')
  const resumedAt = startedAt + 40 * minute
  assert.equal(focusTimeRemaining(reopened, resumedAt), 15 * minute)
  assert.strictEqual(finishFocusTimer(reopened, resumedAt), reopened)
  const resumed = toggleFocusPause(reopened, resumedAt)
  assert.deepEqual(resumed.phase, { kind: 'running', deadline: resumedAt + 15 * minute })

  const finished = finishFocusTimer(resumed, resumedAt + 3 * minute, true)
  assert.equal(finished.phase.minutesActual, 13)
  assert.equal(finished.phase.finishedEarly, true)
})

test('isolates guest and account timers and clears only the timer that was cancelled', (t) => {
  mockStorage(t)
  const guest = startFocusTimer(null, settings, startedAt)
  const timer = startFocusTimer('person-a', settings, startedAt)
  assert.notEqual(guest.id, timer.id)
  assert.equal(readFocusTimer('person-b'), null)
  writeFocusTimer('person-a', null)
  assert.equal(readFocusTimer('person-a'), null)
  assert.deepEqual(readFocusTimer(null), guest)
})
