type FocusTimerSettings = {
  title: string
  minutesPlanned: number
  intentId: string | null
  ambientId: string | null
  breakMinutes: number
}

type TimerPhase =
  | { kind: 'running'; deadline: number }
  | { kind: 'paused'; remainingMs: number }
  | { kind: 'pending' | 'saved'; finishedAt: number; minutesActual: number; finishedEarly: boolean }

export type FocusTimer = FocusTimerSettings & {
  id: string
  ownerId: string | null
  startedAt: number
  phase: TimerPhase
}

const storagePrefix = 'flownest_focus_timer_v1:'
const fallback = new Map<string, FocusTimer | null>()

export function focusTimerKey(ownerId: string | null) {
  return storagePrefix + (ownerId === null ? 'guest' : `user:${ownerId}`)
}

export function readFocusTimer(ownerId: string | null): FocusTimer | null {
  const key = focusTimerKey(ownerId)
  if (fallback.has(key)) return fallback.get(key) ?? null
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return null
    const timer = JSON.parse(raw) as FocusTimer
    if (timer?.ownerId !== ownerId || typeof timer.id !== 'string' ||
      typeof timer.title !== 'string' || !Number.isFinite(timer.minutesPlanned) ||
      !Number.isFinite(timer.startedAt)) return null
    const phase = timer.phase
    switch (phase?.kind) {
      case 'running': return Number.isFinite(phase.deadline) ? timer : null
      case 'paused': return Number.isFinite(phase.remainingMs) ? timer : null
      case 'pending':
      case 'saved': return Number.isFinite(phase.finishedAt) && Number.isFinite(phase.minutesActual) ? timer : null
      default: return null
    }
  } catch {
    return null
  }
}

export function writeFocusTimer(ownerId: string | null, timer: FocusTimer | null) {
  const key = focusTimerKey(ownerId)
  try {
    if (timer) localStorage.setItem(key, JSON.stringify(timer))
    else localStorage.removeItem(key)
    fallback.delete(key)
  } catch {
    fallback.set(key, timer)
  }
}

export function startFocusTimer(ownerId: string | null, settings: FocusTimerSettings, now = Date.now()): FocusTimer {
  const timer: FocusTimer = {
    ...settings,
    // randomUUID requires HTTPS. getRandomValues also supports local HTTP previews.
    id: Array.from(crypto.getRandomValues(new Uint32Array(4)), (part) => part.toString(16).padStart(8, '0')).join(''),
    ownerId,
    startedAt: now,
    phase: { kind: 'running', deadline: now + settings.minutesPlanned * 60_000 },
  }
  writeFocusTimer(ownerId, timer)
  return timer
}

export function focusTimeRemaining(timer: FocusTimer, now: number) {
  const { phase } = timer
  if (phase.kind === 'paused') return phase.remainingMs
  if (phase.kind === 'running') return Math.max(0, phase.deadline - now)
  return 0
}

export function toggleFocusPause(timer: FocusTimer, now: number): FocusTimer {
  const { phase } = timer
  if (phase.kind === 'paused') {
    return { ...timer, phase: { kind: 'running', deadline: now + phase.remainingMs } }
  }
  if (phase.kind === 'running' && phase.deadline > now) {
    return { ...timer, phase: { kind: 'paused', remainingMs: phase.deadline - now } }
  }
  return timer
}

export function finishFocusTimer(timer: FocusTimer, now: number, early = false): FocusTimer {
  const { phase } = timer
  if (phase.kind !== 'running' && phase.kind !== 'paused') return timer
  if (!early && (phase.kind !== 'running' || phase.deadline > now)) return timer

  const finishedAt = phase.kind === 'running' ? Math.min(phase.deadline, now) : now
  const elapsed = timer.minutesPlanned * 60_000 - focusTimeRemaining(timer, finishedAt)
  return {
    ...timer,
    phase: {
      kind: 'pending',
      finishedAt,
      minutesActual: Math.max(1, Math.round(elapsed / 60_000)),
      finishedEarly: elapsed < timer.minutesPlanned * 60_000,
    },
  }
}
