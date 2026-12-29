import { createRouter, createWebHistory, START_LOCATION } from 'vue-router'
import { findIntentById } from '@/config/sessionPresets'
import { readFocusTimer, startFocusTimer } from '@/data/focusTimer'
import { auth } from '@/lib/firebase'

const Welcome  = () => import('@/pages/WelcomePage.vue')
const Setup    = () => import('@/pages/FocusSetupPage.vue')
const Timer    = () => import('@/pages/FocusTimerPage.vue')
const Done     = () => import('@/pages/DonePage.vue')
const Wall     = () => import('@/pages/WallPage.vue')
const Chat     = () => import('@/pages/ChatPage.vue')
const Author   = () => import('@/pages/AuthorPage.vue')
const Login    = () => import('@/pages/LoginView.vue')
const Account  = () => import('@/pages/AccountSettingsPage.vue')
const NotFound = () => import('@/pages/NotFoundPage.vue')
const DevTools = () => import('@/views/DevToolsView.vue')

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  scrollBehavior(_to, _from, savedPosition) {
    if (savedPosition) {
      return savedPosition
    }
    return { left: 0, top: 0 }
  },
  routes: [
    { path: '/',      name: 'welcome', component: Welcome },
    { path: '/setup', name: 'setup',   component: Setup   },
    { path: '/timer', name: 'timer',   component: Timer   },
    { path: '/done',  name: 'done',    component: Done    },
    { path: '/wall',  name: 'wall',    component: Wall    },
    { path: '/chat',  name: 'chat',    component: Chat    },
    { path: '/settings/account', name: 'account-settings', component: Account },
    { path: '/u/:uid', name: 'author', component: Author },
    { path: '/login', name: 'login',   component: Login   },
    ...(import.meta.env.DEV ? [{ path: '/dev', name: 'dev', component: DevTools }] : []),
    { path: '/:pathMatch(.*)*', name: 'not-found', component: NotFound }, 
  ],
})

router.beforeEach(async (to, from) => {
  const launching = to.name === 'welcome' && from === START_LOCATION
  if (!launching && to.name !== 'setup' && to.name !== 'timer') return

  await auth.authStateReady()
  const ownerId = auth.currentUser?.uid ?? null
  const existing = readFocusTimer(ownerId)
  const active = existing && existing.phase.kind !== 'saved' ? existing : null

  if (to.name === 'timer' && typeof to.query.session === 'string' && existing?.id === to.query.session) return
  if (active) return { name: 'timer', query: { session: active.id }, replace: launching }
  if (to.name !== 'timer') return

  const duration = Number(to.query.m)
  if ('session' in to.query || !Number.isFinite(duration) || duration <= 0) {
    return { name: 'setup', replace: true }
  }

  const intentId = typeof to.query.intent === 'string' ? to.query.intent : null
  const intent = findIntentById(intentId)
  const customTitle = typeof to.query.title === 'string' ? to.query.title.trim() : ''
  const breakMinutes = Number(to.query.break)
  const timer = startFocusTimer(ownerId, {
    title: customTitle || intent.name,
    minutesPlanned: Math.min(600, Math.max(1, Math.round(duration))),
    intentId,
    ambientId: typeof to.query.ambient === 'string' ? to.query.ambient : null,
    breakMinutes: Number.isFinite(breakMinutes) && breakMinutes > 0 ? Math.round(breakMinutes) : intent.suggestedBreak,
  })
  return { name: 'timer', query: { session: timer.id } }
})

export default router
