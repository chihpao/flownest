export type LocalSession = {
  id: string
  title: string
  minutesPlanned: number
  minutesActual: number
  startedAt: number
  finishedAt: number
  source: 'guest'
  createdAt: number
}

export type LocalSessionInput = {
  title: string
  minutesPlanned: number
  minutesActual: number
  startedAt: number
  finishedAt: number
}

const STORAGE_KEY = 'flownest_sessions_v1'

function hasStorage() {
  return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined'
}

function readRaw(): LocalSession[] {
  if (!hasStorage()) return []
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return []
    const parsed = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    return parsed.filter(isLocalSession)
  } catch {
    return []
  }
}

function persist(items: LocalSession[], required = false) {
  try {
    if (!hasStorage()) throw new Error('此瀏覽器目前無法儲存專注紀錄。')
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(items))
  } catch (error) {
    if (required) throw error
  }
}

function isLocalSession(candidate: any): candidate is LocalSession {
  return candidate && typeof candidate.id === 'string' && typeof candidate.title === 'string'
    && typeof candidate.minutesPlanned === 'number' && typeof candidate.minutesActual === 'number'
    && typeof candidate.startedAt === 'number' && typeof candidate.finishedAt === 'number'
    && candidate.source === 'guest' && typeof candidate.createdAt === 'number'
}

function sortByFinishedAt(items: LocalSession[]) {
  return [...items].sort((a, b) => b.finishedAt - a.finishedAt)
}

export function listLocalSessions(): LocalSession[] {
  return sortByFinishedAt(readRaw())
}

export function addLocalSession(payload: LocalSessionInput, id?: string): LocalSession[] {
  const existing = readRaw()
  if (id && existing.some((session) => session.id === id)) return sortByFinishedAt(existing)
  const finishedAt = payload.finishedAt
  const session: LocalSession = {
    id: id ?? `sess_${finishedAt}_${Math.random().toString(36).slice(2, 8)}`,
    title: payload.title,
    minutesPlanned: payload.minutesPlanned,
    minutesActual: payload.minutesActual,
    startedAt: payload.startedAt,
    finishedAt,
    source: 'guest',
    createdAt: finishedAt,
  }
  const next = [session, ...existing]
  persist(next, Boolean(id))
  return sortByFinishedAt(next)
}

export function clearLocalSessions() {
  if (!hasStorage()) return
  try {
    window.localStorage.removeItem(STORAGE_KEY)
  } catch {
    /* ignore */
  }
}

export function removeLocalSessions(ids: ReadonlySet<string>) {
  persist(readRaw().filter((session) => !ids.has(session.id)))
}
