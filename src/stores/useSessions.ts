import { defineStore } from 'pinia'
import { auth, db } from '@/lib/firebase'
import {
  addDoc,
  doc,
  writeBatch,
  collection,
  onSnapshot,
  orderBy,
  query,
  setDoc,
  serverTimestamp,
  Timestamp,
  where,
  type Unsubscribe,
} from 'firebase/firestore'
import {
  addLocalSession,
  removeLocalSessions,
  listLocalSessions,
  type LocalSession,
  type LocalSessionInput,
} from '@/data/localSessions'

export type SessionLogPayload = {
  title: string
  minutesPlanned: number
  startedAt: number
  finishedAt: number
}

export type SessionItem = {
  id: string
  title: string
  minutesPlanned: number
  minutesActual: number
  startedAt: number | Timestamp | null
  finishedAt: number | Timestamp | null
  createdAt?: number | Timestamp | null
  ownerId?: string
  source: 'guest' | 'cloud'
}

type SessionsMode = 'guest' | 'cloud'

type SyncNoticeState = {
  count: number
  at: number | null
  visible: boolean
}

type SessionsState = {
  items: SessionItem[]
  mode: SessionsMode
  error: string
  unsub: Unsubscribe | null
  syncNotice: SyncNoticeState
}

function mapLocalSession(session: LocalSession): SessionItem {
  return {
    id: session.id,
    title: session.title,
    minutesPlanned: session.minutesPlanned,
    minutesActual: session.minutesActual,
    startedAt: session.startedAt,
    finishedAt: session.finishedAt,
    createdAt: session.createdAt,
    source: 'guest',
  }
}

function mapCloudSession(id: string, data: any): SessionItem {
  return {
    id,
    title: data.title ?? '專注時段',
    minutesPlanned: data.minutesPlanned ?? data.minutesActual ?? 0,
    minutesActual: data.minutesActual ?? data.minutesPlanned ?? 0,
    startedAt: data.startedAt ?? null,
    finishedAt: data.finishedAt ?? null,
    createdAt: data.createdAt ?? null,
    ownerId: data.ownerId ?? null,
    source: data.source === 'guest' ? 'guest' : 'cloud',
  }
}

export const useSessions = defineStore('sessions', {
  state: (): SessionsState => ({
    items: [],
    mode: 'guest',
    error: '',
    unsub: null,
    syncNotice: {
      count: 0,
      at: null,
      visible: false,
    },
  }),
  getters: {
    isGuest: (state) => state.mode === 'guest',
    hasSyncNotice: (state) => state.syncNotice.visible && state.syncNotice.count > 0,
    latestSession: (state) => (state.items.length ? state.items[0] : null),
  },
  actions: {
    resetListener() {
      if (this.unsub) {
        this.unsub()
        this.unsub = null
      }
    },

    setError(message: string) {
      this.error = message
    },

    dismissSyncNotice() {
      this.syncNotice.visible = false
    },

    publishSyncNotice(count: number) {
      if (count <= 0) return
      this.syncNotice = {
        count,
        at: Date.now(),
        visible: true,
      }
    },

    loadLocal() {
      this.mode = 'guest'
      this.items = listLocalSessions().map(mapLocalSession)
    },

    async listenMine() {
      this.error = ''
      this.resetListener()
      const uid = auth.currentUser?.uid
      if (!uid) {
        this.loadLocal()
        return
      }

      this.mode = 'cloud'
      const q = query(
        collection(db, 'sessions'),
        where('ownerId', '==', uid),
        orderBy('finishedAt', 'desc')
      )
      this.unsub = onSnapshot(
        q,
        (snap) => {
          this.items = snap.docs.map((docSnap) => mapCloudSession(docSnap.id, docSnap.data()))
        },
        (err) => {
          this.setError(err?.message ?? String(err))
          this.items = []
        }
      )
    },

    async logCompletion(payload: SessionLogPayload, timer?: { id: string; ownerId: string | null; minutesActual: number }) {
      const uid = auth.currentUser?.uid ?? null
      if (timer && timer.ownerId !== uid) throw new Error('請切回開始這段專注時使用的帳號。')

      const minutesActual = timer?.minutesActual ?? Math.max(1, Math.round((payload.finishedAt - payload.startedAt) / 60_000))
      const data: LocalSessionInput = {
        title: payload.title,
        minutesPlanned: payload.minutesPlanned,
        minutesActual,
        startedAt: payload.startedAt,
        finishedAt: payload.finishedAt,
      }
      if (!uid) {
        this.mode = 'guest'
        this.items = addLocalSession(data, timer?.id).map(mapLocalSession)
        return
      }

      this.mode = 'cloud'
      try {
        const fields = {
          ownerId: uid,
          title: data.title,
          minutesPlanned: data.minutesPlanned,
          minutesActual: data.minutesActual,
          startedAt: Timestamp.fromMillis(data.startedAt),
          finishedAt: Timestamp.fromMillis(data.finishedAt),
          createdAt: timer ? Timestamp.fromMillis(data.finishedAt) : serverTimestamp(),
          source: 'cloud',
        }
        if (timer) await setDoc(doc(db, 'sessions', `timer_${uid}_${timer.id}`), fields)
        else await addDoc(collection(db, 'sessions'), fields)
      } catch (err: any) {
        this.setError(err?.message ?? String(err))
        throw err
      }
    },

    async migrateLocalToCloud() {
      const uid = auth.currentUser?.uid
      if (!uid) return 0
      const locals = listLocalSessions()
      if (!locals.length) return 0

      try {
        for (let start = 0; start < locals.length; start += 150) {
          if (auth.currentUser?.uid !== uid) return 0
          const batch = writeBatch(db)
          const completed = new Set<string>()
          for (const session of locals.slice(start, start + 150)) {
            const localId = encodeURIComponent(session.id)
            if (localId.length > 300) continue
            batch.set(doc(db, 'sessions', 'guest_' + uid + '_' + localId), {
              ownerId: uid,
              title: session.title,
              minutesPlanned: session.minutesPlanned,
              minutesActual: session.minutesActual,
              startedAt: Timestamp.fromMillis(session.startedAt),
              finishedAt: Timestamp.fromMillis(session.finishedAt),
              createdAt: Timestamp.fromMillis(session.createdAt),
              source: 'guest',
            })
            completed.add(session.id)
          }
          await batch.commit()
          if (auth.currentUser?.uid !== uid) return 0
          removeLocalSessions(completed)
        }
        this.publishSyncNotice(locals.length)
        return locals.length
      } catch (err: any) {
        this.setError(err?.message ?? String(err))
        throw err
      }
    },
  },
})
