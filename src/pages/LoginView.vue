<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import AvatarCreator from '@/components/auth/AvatarCreator.vue'
import LoginMascot from '@/components/auth/LoginMascot.vue'
import { useAuth } from '@/stores/useAuth'
import {
  LOGIN_REASON_MESSAGES,
  LOGIN_REDIRECT_FALLBACK,
  sanitizeLoginReason,
  sanitizeLoginRedirect,
  type LoginRedirectReason,
} from '@/composables/useLoginRedirect'

const router = useRouter()
const route = useRoute()
const auth = useAuth()

const email = ref('')
const password = ref('')
const busy = ref(false)
const showPassword = ref(false)
const skipAutoRedirect = ref(false)
const showAvatarCreator = ref(false)
const mascotMood = ref<'idle' | 'password' | 'reveal'>('idle')
const passwordField = ref<HTMLInputElement | null>(null)
const authed = computed(() => auth.isAuthed)

const showRegisterForm = ref(false)
const registerNickname = ref('')
const registerEmail = ref('')
const registerPassword = ref('')
const registerConfirm = ref('')
const registerBusy = ref(false)
const registerError = ref('')
const registrationSuccess = ref(false)

const trimmedRegisterEmail = computed(() => registerEmail.value.trim())
const trimmedRegisterNickname = computed(() => registerNickname.value.trim())
const registerPasswordsMatch = computed(() => registerPassword.value === registerConfirm.value)
const registerEmailValid = computed(() => {
  const value = trimmedRegisterEmail.value
  if (!value) return false
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
})
const registerFormReady = computed(() => (
  trimmedRegisterNickname.value.length >= 1 &&
  registerEmailValid.value &&
  registerPassword.value.length >= 6 &&
  registerPasswordsMatch.value
))

const initialRedirect = sanitizeLoginRedirect(route.query.redirect)
const redirectTarget = ref(initialRedirect ?? LOGIN_REDIRECT_FALLBACK)
const hasExplicitRedirect = initialRedirect != null
const redirectLabel = computed(() => {
  const value = redirectTarget.value
  if (!value) return ''
  return value.length > 64 ? `${value.slice(0, 61)}…` : value
})

const initialReason = sanitizeLoginReason(route.query.reason)
const reasonKey = ref<LoginRedirectReason>(initialReason ?? 'general')
const reasonMessage = computed(() => LOGIN_REASON_MESSAGES[reasonKey.value])

if (route.query.redirect || route.query.reason) {
  const cleaned: Record<string, any> = { ...route.query }
  delete cleaned.redirect
  delete cleaned.reason
  void router.replace({ name: 'login', query: cleaned })
}

function goRedirect() {
  const target = redirectTarget.value || LOGIN_REDIRECT_FALLBACK
  router.replace(target).catch(() => {})
}

watch(
  () => auth.isAuthed,
  (isAuthed) => {
    if (!isAuthed) return
    if (skipAutoRedirect.value) return
    goRedirect()
  },
  { immediate: true }
)

let revealTimer: number | null = null

function setMascotMood(mood: 'idle' | 'password' | 'reveal') {
  mascotMood.value = mood
}

function queueRevealReset() {
  if (typeof window === 'undefined') return
  if (revealTimer !== null) {
    window.clearTimeout(revealTimer)
    revealTimer = null
  }
  revealTimer = window.setTimeout(() => {
    if (typeof document === 'undefined') {
      setMascotMood('idle')
      return
    }
    const field = passwordField.value
    if (field && document.activeElement === field) setMascotMood('password')
    else setMascotMood('idle')
  }, 1100)
}

function handleEmailFocus() {
  if (mascotMood.value !== 'idle') setMascotMood('idle')
}

function handlePasswordFocus() {
  if (mascotMood.value !== 'reveal') setMascotMood('password')
}

function handlePasswordBlur() {
  if (mascotMood.value === 'reveal') return
  setMascotMood('idle')
}

function handlePasswordInput() {
  if (mascotMood.value === 'reveal') return
  setMascotMood('password')
}

function togglePasswordVisibility() {
  showPassword.value = !showPassword.value
  setMascotMood('reveal')
  queueRevealReset()
}

onBeforeUnmount(() => {
  if (revealTimer !== null) {
    if (typeof window !== 'undefined') window.clearTimeout(revealTimer)
    revealTimer = null
  }
})

async function doGoogle() {
  busy.value = true
  try { await auth.loginWithGoogle() } finally { busy.value = false }
}

async function doLogin() {
  if (busy.value) return
  busy.value = true
  try { await auth.loginWithEmail(email.value.trim(), password.value) } finally { busy.value = false }
}

async function handleAvatarSaved(_newAvatar?: string) {
  showAvatarCreator.value = false
  skipAutoRedirect.value = false
  try { await auth.refreshUser() } catch {}
  goRedirect()
}

function handleAvatarSkip() {
  showAvatarCreator.value = false
  skipAutoRedirect.value = false
  goRedirect()
}

function openRegisterForm() {
  showRegisterForm.value = true
  registerError.value = ''
  registrationSuccess.value = false
  registerEmail.value = email.value
  registerPassword.value = ''
  registerConfirm.value = ''
  registerNickname.value = ''
}

function cancelRegisterForm() {
  showRegisterForm.value = false
  registerBusy.value = false
  registerError.value = ''
  registerPassword.value = ''
  registerConfirm.value = ''
}

async function submitRegister() {
  if (!registerFormReady.value || registerBusy.value) return
  registerBusy.value = true
  registerError.value = ''
  registrationSuccess.value = false
  skipAutoRedirect.value = true
  try {
    await auth.registerWithEmail(trimmedRegisterEmail.value, registerPassword.value, trimmedRegisterNickname.value)
    await auth.logout()
    registrationSuccess.value = true
    showRegisterForm.value = false
    email.value = trimmedRegisterEmail.value
    password.value = ''
    registerPassword.value = ''
    registerConfirm.value = ''
  } catch (error: any) {
    registerError.value = error?.message ?? '註冊失敗，請稍後再試。'
  } finally {
    registerBusy.value = false
    skipAutoRedirect.value = false
  }
}
</script>

<template>
  <section class="flex min-h-[calc(100dvh-72px-57px)] w-full items-center justify-center bg-paper-bg px-4 py-5 pb-20 sm:px-6 lg:px-8 lg:py-6">
    <div class="grid w-full max-w-5xl items-stretch gap-4 sm:gap-6 lg:grid-cols-[0.95fr_1.05fr]">
      <!-- Quiet Sage Mascot Stage -->
      <section class="paper-card flex flex-row items-center justify-start gap-4 bg-paper-mist/55 p-4 text-left lg:flex-col lg:justify-center lg:gap-4 lg:p-8 lg:text-center">
        <LoginMascot :mood="mascotMood" class="shrink-0" />
        <div class="space-y-1">
          <p class="text-sm font-semibold text-paper-ink">靜謐專注，隨時回來</p>
          <p class="text-xs text-paper-secondary">輸入密碼時，小夥伴會悄悄轉頭幫你把關。</p>
        </div>
      </section>

      <!-- Clean Warm Paper Auth Card -->
      <section class="paper-card p-5 sm:p-7">
        <div class="space-y-3.5 sm:space-y-5">
          <header class="space-y-2 sm:space-y-3">
            <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-paper-pine">Welcome Back</p>
            <h1 class="text-2xl font-semibold tracking-tight text-paper-ink sm:text-3xl">登入 FlowNest</h1>
            <div class="space-y-1 rounded-xl border border-paper-mist-line bg-paper-mist/70 px-3.5 py-2.5 text-xs text-paper-pine sm:px-4 sm:py-3 sm:text-sm">
              <p class="font-medium">{{ reasonMessage }}</p>
              <p v-if="hasExplicitRedirect" class="text-xs text-paper-secondary">
                登入後將回到 <span class="font-mono text-paper-pine">{{ redirectLabel }}</span>
              </p>
            </div>
          </header>

          <button
            type="button"
            class="flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-full border border-paper-line bg-paper-surface px-4 py-2.5 text-sm font-semibold text-paper-ink transition hover:border-paper-pine/40 hover:bg-paper-soft disabled:opacity-55"
            :disabled="busy"
            @click="doGoogle"
          >
            <span class="flex h-5 w-5 items-center justify-center rounded-full bg-paper-pine text-[11px] font-bold text-white">
              G
            </span>
            使用 Google 繼續
          </button>

          <div class="flex items-center gap-3 text-[11px] font-medium uppercase tracking-[0.18em] text-paper-subtle">
            <span class="h-px flex-1 bg-paper-line" />
            或使用 Email
            <span class="h-px flex-1 bg-paper-line" />
          </div>

          <form class="space-y-3 sm:space-y-4" @submit.prevent="doLogin">
            <label class="block space-y-1.5 text-sm">
              <span class="text-[11px] font-semibold uppercase tracking-[0.16em] text-paper-subtle">Email</span>
              <input
                v-model="email"
                type="email"
                required
                autocomplete="email"
                placeholder="your@email.com"
                class="field min-h-[46px]"
                :disabled="busy"
                @focus="handleEmailFocus"
              />
            </label>

            <label class="block space-y-1.5 text-sm">
              <span class="text-[11px] font-semibold uppercase tracking-[0.16em] text-paper-subtle">密碼</span>
              <div class="relative">
                <input
                  ref="passwordField"
                  v-model="password"
                  :type="showPassword ? 'text' : 'password'"
                  required
                  minlength="6"
                  autocomplete="current-password"
                  placeholder="至少 6 個字元"
                  class="field min-h-[46px] pr-12"
                  :disabled="busy"
                  @focus="handlePasswordFocus"
                  @blur="handlePasswordBlur"
                  @input="handlePasswordInput"
                />
                <button
                  type="button"
                  class="absolute inset-y-0 right-2 flex w-10 items-center justify-center rounded-full text-paper-subtle transition hover:text-paper-pine disabled:opacity-50"
                  :aria-pressed="showPassword"
                  :aria-label="showPassword ? '隱藏密碼' : '顯示密碼'"
                  :disabled="busy"
                  @click="togglePasswordVisibility"
                >
                  <svg v-if="showPassword" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M2 2l20 20" />
                    <path d="M9.5 5c3.2 0 6 1.68 8.05 5-1 1.6-2.1 2.8-3.33 3.65" />
                    <path d="M6.32 6.32C4.44 7.3 2.88 8.88 1.68 11c2.03 3.32 4.85 5 7.98 5 .74 0 1.46-.1 2.17-.3" />
                    <path d="M12.2 12.2a3 3 0 0 0 3.9 3.9" />
                  </svg>
                  <svg v-else xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" class="h-5 w-5" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
                    <path d="M1.66 12c2.05-3.32 4.86-5 8-5s5.95 1.68 8 5c-2.05 3.32-4.86 5-8 5s-5.95-1.68-8-5Z" />
                    <circle cx="9.66" cy="12" r="2.5" />
                  </svg>
                </button>
              </div>
            </label>

            <div
              v-if="showRegisterForm"
              class="space-y-3 rounded-xl border border-paper-mist-line bg-paper-mist/55 p-3.5 sm:p-4"
            >
              <div class="grid gap-3 sm:grid-cols-2">
                <label class="block space-y-1 text-xs font-semibold text-paper-pine">
                  暱稱
                  <input v-model="registerNickname" type="text" placeholder="想讓大家怎麼稱呼你？" class="field min-h-[42px]" :disabled="registerBusy" />
                </label>
                <label class="block space-y-1 text-xs font-semibold text-paper-pine">
                  電子郵件
                  <input v-model="registerEmail" type="email" placeholder="example@domain.com" class="field min-h-[42px]" :disabled="registerBusy" />
                </label>
                <label class="block space-y-1 text-xs font-semibold text-paper-pine">
                  密碼
                  <input v-model="registerPassword" type="password" minlength="6" placeholder="至少 6 個字元" class="field min-h-[42px]" :disabled="registerBusy" />
                </label>
                <label class="block space-y-1 text-xs font-semibold text-paper-pine">
                  確認密碼
                  <input v-model="registerConfirm" type="password" minlength="6" placeholder="再輸入一次密碼" class="field min-h-[42px]" :disabled="registerBusy" />
                </label>
              </div>

              <p v-if="registerPassword && !registerPasswordsMatch" class="text-xs text-rose-700">
                兩次輸入的密碼不一致。
              </p>

              <div class="flex flex-col gap-2.5 sm:flex-row">
                <button
                  type="button"
                  class="min-h-[42px] flex-1 rounded-full border border-transparent bg-paper-pine px-5 py-2 text-sm font-semibold text-white transition hover:bg-paper-pine-hover disabled:cursor-not-allowed disabled:border-paper-line disabled:bg-paper-muted disabled:text-paper-subtle"
                  :disabled="!registerFormReady || registerBusy"
                  @click="submitRegister"
                >
                  確認註冊
                </button>
                <button
                  type="button"
                  class="min-h-[42px] flex-1 rounded-full border border-paper-line bg-paper-surface px-5 py-2 text-sm font-medium text-paper-secondary transition hover:text-paper-ink disabled:cursor-not-allowed disabled:opacity-60"
                  :disabled="registerBusy"
                  @click="cancelRegisterForm"
                >
                  取消
                </button>
              </div>

              <p v-if="registerError" class="text-xs text-rose-700">{{ registerError }}</p>
            </div>

            <div class="flex flex-col gap-2.5 sm:flex-row">
              <button
                type="submit"
                class="min-h-[46px] flex-1 rounded-full border border-transparent bg-paper-pine px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-paper-pine-hover disabled:cursor-not-allowed disabled:border-paper-line disabled:bg-paper-muted disabled:text-paper-subtle"
                :disabled="busy"
              >
                登入
              </button>
              <button
                type="button"
                class="min-h-[46px] flex-1 rounded-full border border-paper-line bg-paper-surface px-5 py-2.5 text-sm font-semibold text-paper-ink transition hover:border-paper-pine/40 hover:bg-paper-soft disabled:opacity-55"
                :disabled="busy"
                @click="showRegisterForm ? cancelRegisterForm() : openRegisterForm()"
              >
                {{ showRegisterForm ? '返回登入' : '建立新帳號' }}
              </button>
            </div>
          </form>

          <div class="space-y-2 text-sm">
            <p v-if="registrationSuccess" class="rounded-xl border border-paper-mist-line bg-paper-mist px-3.5 py-2.5 text-xs font-medium text-paper-pine">
              帳戶註冊成功，請使用 Email 與密碼登入。
            </p>
            <p v-if="registerError && !showRegisterForm" class="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {{ registerError }}
            </p>
            <p v-if="auth.error" class="rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-700">
              {{ auth.error }}
            </p>
            <p v-if="authed" class="rounded-xl border border-paper-mist-line bg-paper-mist px-3.5 py-2.5 text-xs font-medium text-paper-pine">
              已登入：{{ auth.user?.email }}
            </p>
          </div>
        </div>
      </section>
    </div>

    <AvatarCreator :open="showAvatarCreator" @saved="handleAvatarSaved" @skip="handleAvatarSkip" />
  </section>
</template>
