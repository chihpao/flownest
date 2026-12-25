<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import ToastProvider from '@/components/ui/ToastProvider.vue'
import { useAuth } from '@/stores/useAuth'
import { useChatThreads } from '@/stores/useChatThreads'
import { useUiStage } from '@/stores/useUiStage'
import { useLoginRedirect } from '@/composables/useLoginRedirect'
import pkg from '../../package.json' with { type: 'json' }

type NavItem = {
  name: string
  label: string
  to: { name: string }
  requiresAuth?: boolean
}

const version = `v${pkg.version ?? '0.0.0'}`

const router = useRouter()
const route = useRoute()
const auth = useAuth()
const chatThreads = useChatThreads()
const uiStage = useUiStage()
const { pushLogin } = useLoginRedirect()

const navItems: NavItem[] = [
  { name: 'timer', label: '專注計時', to: { name: 'setup' } },
  { name: 'wall', label: '動態牆', to: { name: 'wall' } },
  { name: 'done', label: '完成紀錄', to: { name: 'done' } },
  { name: 'chat', label: '聊天', to: { name: 'chat' } },
  { name: 'profile', label: '設定', to: { name: 'account-settings' }, requiresAuth: true },
]

const showEmulatorBadge = import.meta.env.VITE_USE_EMULATOR === 'true'

const menuOpen = ref(false)
const mobileOpen = ref(false)
const dropdownRef = ref<HTMLElement | null>(null)
const busyLogout = ref(false)

const isAuthed = computed(() => auth.isAuthed)
const unreadTotal = computed(() => chatThreads.unreadTotal)
const unreadBadge = computed(() => (unreadTotal.value > 99 ? '99+' : String(unreadTotal.value)))

const isDarkStage = computed(() => route.name === 'welcome' || (route.name === 'timer' && uiStage.timerRunning))
const isFullBleed = computed(() => route.name === 'welcome' || route.name === 'timer' || route.name === 'login')
const hideChrome = computed(() => route.name === 'timer' && uiStage.zenMode)

const initials = computed(() => {
  const name = auth.user?.displayName ?? auth.user?.email ?? ''
  return name ? name.charAt(0).toUpperCase() : 'U'
})

function navIsActive(item: NavItem) {
  if (item.name === 'timer') {
    return route.name === 'timer' || route.name === 'setup'
  }
  if (item.name === 'profile') {
    return route.name === 'account-settings'
  }
  return route.name === item.name
}

async function goLogin() {
  mobileOpen.value = false
  await pushLogin('general').catch(() => {})
}

async function goRecords() {
  menuOpen.value = false
  await router.push({ name: 'done' }).catch(() => {})
}

async function goAccount() {
  menuOpen.value = false
  await router.push({ name: 'account-settings' }).catch(() => {})
}

async function goChat() {
  menuOpen.value = false
  await router.push({ name: 'chat' }).catch(() => {})
}

async function logout() {
  if (busyLogout.value) return
  busyLogout.value = true
  try {
    await auth.logout()
    menuOpen.value = false
    await router.push({ name: 'welcome' }).catch(() => {})
  } finally {
    busyLogout.value = false
  }
}

function toggleMenu(event?: MouseEvent) {
  event?.stopPropagation()
  menuOpen.value = !menuOpen.value
}

function closeMenu() {
  menuOpen.value = false
}

function toggleMobileNav() {
  mobileOpen.value = !mobileOpen.value
}

function handleDocumentClick(event: MouseEvent) {
  if (!dropdownRef.value) return
  if (!dropdownRef.value.contains(event.target as Node)) {
    closeMenu()
  }
}

async function handleNav(item: NavItem) {
  if (item.requiresAuth && !isAuthed.value) {
    await goLogin()
    return
  }
  mobileOpen.value = false
  await router.push(item.to).catch(() => {})
}

watch(() => route.fullPath, () => {
  mobileOpen.value = false
  menuOpen.value = false
  if (route.name !== 'timer') {
    uiStage.reset()
  }
})

onMounted(() => {
  document.addEventListener('click', handleDocumentClick)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleDocumentClick)
})
</script>

<template>
  <div
    class="relative flex min-h-screen flex-col transition-colors duration-500"
    :class="isDarkStage ? 'sanctuary-surface text-sanctuary-text' : 'bg-paper-bg text-paper-ink'"
  >
    <header
      v-if="!hideChrome"
      class="sticky top-0 z-40 border-b backdrop-blur-md transition-colors duration-500"
      :class="isDarkStage
        ? 'border-emerald-200/10 bg-[#07110E]/75'
        : 'border-paper-line bg-paper-bg/90'"
    >
      <div class="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:h-[72px] sm:px-6 lg:px-8">
        <div class="flex items-center gap-3">
          <RouterLink
            to="/"
            class="flex items-center gap-2.5 text-base font-semibold tracking-tight transition"
            :class="isDarkStage ? 'text-sanctuary-text hover:text-emerald-300' : 'text-paper-ink hover:text-paper-pine'"
          >
            <span
              class="inline-flex h-8 w-8 items-center justify-center rounded-xl text-xs font-bold tracking-wider transition"
              :class="isDarkStage
                ? 'border border-emerald-300/30 bg-emerald-400/15 text-emerald-300'
                : 'bg-paper-pine text-white'"
            >
              FN
            </span>
            <span>FlowNest</span>
          </RouterLink>
          <span
            v-if="showEmulatorBadge"
            class="hidden rounded-full border px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-[0.18em] sm:inline-flex"
            :class="isDarkStage
              ? 'border-emerald-300/25 bg-emerald-400/10 text-emerald-300'
              : 'border-paper-mist-line bg-paper-mist text-paper-pine'"
          >
            Emulator
          </span>
        </div>

        <nav class="hidden items-center gap-1 text-sm font-medium md:flex" aria-label="主導覽">
          <button
            v-for="item in navItems"
            :key="item.name"
            type="button"
            class="relative inline-flex min-h-[38px] items-center rounded-full px-3.5 py-1.5 transition"
            :class="[
              navIsActive(item)
                ? (isDarkStage
                  ? 'bg-emerald-400/20 text-emerald-200 ring-1 ring-inset ring-emerald-300/30'
                  : 'bg-paper-pine text-white')
                : (isDarkStage
                  ? 'text-sanctuary-secondary hover:bg-white/5 hover:text-sanctuary-text'
                  : 'text-paper-secondary hover:bg-paper-muted hover:text-paper-ink'),
            ]"
            @click="handleNav(item)"
          >
            <span class="inline-flex items-center gap-1.5">
              {{ item.label }}
              <span
                v-if="item.name === 'chat' && unreadTotal"
                class="inline-flex min-w-[1.2rem] items-center justify-center rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white"
              >
                {{ unreadBadge }}
              </span>
            </span>
          </button>
        </nav>

        <div class="flex items-center gap-2">
          <span
            v-if="showEmulatorBadge"
            class="inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-[0.14em] md:hidden"
            :class="isDarkStage
              ? 'border-emerald-300/25 bg-emerald-400/10 text-emerald-300'
              : 'border-paper-mist-line bg-paper-mist text-paper-pine'"
          >
            EMU
          </span>

          <button
            v-if="!isAuthed"
            type="button"
            class="inline-flex min-h-[38px] items-center justify-center rounded-full px-4 py-1.5 text-sm font-semibold transition"
            :class="isDarkStage
              ? 'border border-emerald-300/30 bg-emerald-400/15 text-emerald-200 hover:bg-emerald-400/25'
              : 'bg-paper-pine text-white hover:bg-paper-pine-hover'"
            @click="goLogin"
          >
            登入
          </button>

          <div v-else ref="dropdownRef" class="relative">
            <button
              type="button"
              class="flex min-h-[40px] items-center gap-2 rounded-full border px-2 py-1 pr-3 text-sm font-medium transition"
              :class="isDarkStage
                ? 'border-emerald-200/20 bg-white/5 text-sanctuary-text hover:bg-white/10'
                : 'border-paper-line bg-paper-surface text-paper-ink hover:border-paper-pine/40'"
              :aria-expanded="menuOpen"
              aria-haspopup="menu"
              @click="toggleMenu"
            >
              <span
                class="grid h-7 w-7 place-content-center rounded-full text-xs font-bold"
                :class="isDarkStage ? 'bg-emerald-400/25 text-emerald-200' : 'bg-paper-pine text-white'"
              >
                {{ initials }}
              </span>
              <svg class="h-3.5 w-3.5 opacity-70" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8">
                <path stroke-linecap="round" stroke-linejoin="round" d="M5 8l5 5 5-5" />
              </svg>
            </button>

            <Transition name="dropdown-fade">
              <div
                v-if="menuOpen"
                role="menu"
                class="absolute right-0 mt-2 w-52 rounded-2xl border p-1.5 text-sm shadow-float"
                :class="isDarkStage
                  ? 'border-emerald-200/15 bg-[#0C1A16]/95 text-sanctuary-text backdrop-blur-xl'
                  : 'border-paper-line bg-paper-surface text-paper-ink'"
              >
                <button
                  type="button"
                  role="menuitem"
                  class="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition"
                  :class="isDarkStage ? 'hover:bg-white/10' : 'hover:bg-paper-muted'"
                  @click="goRecords"
                >
                  完成總覽
                  <span class="text-xs opacity-60">紀錄</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  class="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition"
                  :class="isDarkStage ? 'hover:bg-white/10' : 'hover:bg-paper-muted'"
                  @click="goAccount"
                >
                  帳戶設定
                  <span class="text-xs opacity-60">個人</span>
                </button>
                <button
                  type="button"
                  role="menuitem"
                  class="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition"
                  :class="isDarkStage ? 'hover:bg-white/10' : 'hover:bg-paper-muted'"
                  @click="goChat"
                >
                  私人聊天
                  <span
                    v-if="unreadTotal"
                    class="inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white"
                  >
                    {{ unreadBadge }}
                  </span>
                </button>
                <div class="my-1 border-t" :class="isDarkStage ? 'border-white/10' : 'border-paper-line'" />
                <button
                  type="button"
                  role="menuitem"
                  class="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left text-rose-500 transition hover:bg-rose-500/10"
                  :disabled="busyLogout"
                  @click="logout"
                >
                  登出
                </button>
              </div>
            </Transition>
          </div>

          <button
            type="button"
            class="inline-flex h-11 w-11 items-center justify-center rounded-full border transition md:hidden"
            :class="isDarkStage
              ? 'border-emerald-200/20 text-sanctuary-text hover:bg-white/10'
              : 'border-paper-line text-paper-secondary hover:bg-paper-muted hover:text-paper-ink'"
            :aria-expanded="mobileOpen"
            aria-label="開啟或關閉導覽選單"
            @click="toggleMobileNav"
          >
            <svg v-if="!mobileOpen" class="h-5 w-5" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8">
              <path stroke-linecap="round" d="M3 6h14M3 10h14M3 14h14" />
            </svg>
            <svg v-else class="h-5 w-5" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8">
              <path stroke-linecap="round" d="M5 5l10 10M15 5 5 15" />
            </svg>
          </button>
        </div>
      </div>

      <Transition name="dropdown-fade">
        <nav
          v-if="mobileOpen"
          aria-label="行動版導覽"
          class="mx-auto max-w-6xl px-4 pb-4 md:hidden"
        >
          <div
            class="rounded-2xl border p-2 shadow-float"
            :class="isDarkStage
              ? 'border-emerald-200/15 bg-[#0C1A16]/95 backdrop-blur-xl'
              : 'border-paper-line bg-paper-surface'"
          >
            <button
              v-for="item in navItems"
              :key="item.name"
              type="button"
              class="flex min-h-[44px] w-full items-center justify-between rounded-xl px-4 py-2.5 text-sm font-medium transition"
              :class="[
                navIsActive(item)
                  ? (isDarkStage
                    ? 'bg-emerald-400/20 text-emerald-200'
                    : 'bg-paper-pine text-white')
                  : (isDarkStage
                    ? 'text-sanctuary-secondary hover:bg-white/5 hover:text-sanctuary-text'
                    : 'text-paper-secondary hover:bg-paper-muted hover:text-paper-ink'),
              ]"
              @click="handleNav(item)"
            >
              <span>{{ item.label }}</span>
              <span
                v-if="item.name === 'chat' && unreadTotal"
                class="inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white"
              >
                {{ unreadBadge }}
              </span>
            </button>
          </div>
        </nav>
      </Transition>
    </header>

    <slot name="banner" />

    <main class="relative flex-1">
      <div
        v-if="isFullBleed"
        class="w-full"
      >
        <slot />
      </div>
      <div
        v-else
        class="mx-auto w-full max-w-5xl px-4 py-8 pb-28 sm:px-6 sm:py-10 sm:pb-28 lg:px-8"
      >
        <slot />
      </div>
    </main>

    <footer
      v-if="!hideChrome"
      class="border-t transition-colors duration-500"
      :class="isDarkStage
        ? 'border-emerald-200/10 bg-[#07110E]/60 text-sanctuary-secondary/90'
        : 'border-paper-line bg-paper-bg/80 text-paper-secondary'"
    >
      <div class="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-5 pb-20 pr-24 text-xs sm:flex-row sm:items-center sm:gap-4 sm:px-6 sm:pb-5 sm:pr-56 lg:px-8 lg:pr-56">
        <span class="font-medium" :class="isDarkStage ? 'text-sanctuary-text/90' : 'text-paper-secondary'">
          FlowNest {{ version }}
        </span>
        <span class="hidden opacity-40 sm:inline" aria-hidden="true">·</span>
        <span>靜謐專注空間 · 呼吸、聲景與紀錄</span>
      </div>
    </footer>

    <ToastProvider />
  </div>
</template>

<style scoped>
.dropdown-fade-enter-active,
.dropdown-fade-leave-active {
  transition: opacity 0.16s ease, transform 0.18s cubic-bezier(0.22, 1, 0.36, 1);
}

.dropdown-fade-enter-from,
.dropdown-fade-leave-to {
  opacity: 0;
  transform: translateY(-4px);
}
</style>
