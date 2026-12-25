<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import AvatarCreator from '@/components/auth/AvatarCreator.vue'
import { useAuth } from '@/stores/useAuth'

const auth = useAuth()
const router = useRouter()

const isAuthed = computed(() => auth.isAuthed)
const email = computed(() => auth.user?.email ?? '')
const uid = computed(() => auth.user?.uid ?? '')
const avatarUrl = computed(() => auth.avatarUrl)

const displayName = ref(auth.user?.displayName ?? '')
watch(
  () => auth.user?.displayName,
  (value) => { displayName.value = value ?? '' }
)

const savingName = ref(false)
const nameMessage = ref('')
const nameError = ref('')

const showAvatarCreator = ref(false)
const avatarMessage = ref('')
const avatarLoading = ref(false)
const avatarError = ref('')
const avatarPreview = ref('')

watch(
  () => auth.avatarUrl,
  () => {
    if (!avatarLoading.value) avatarPreview.value = ''
  }
)

function ensureAuth() {
  if (isAuthed.value) return true
  void router.push({ name: 'login' })
  return false
}

async function saveDisplayName() {
  if (!ensureAuth()) return
  const target = displayName.value.trim()
  if (!target) {
    nameError.value = '顯示名稱不能是空白。'
    return
  }
  if (target.length > 48) {
    nameError.value = '顯示名稱請限制在 48 個字以內。'
    return
  }
  savingName.value = true
  nameError.value = ''
  nameMessage.value = ''
  try {
    await auth.updateDisplayName(target)
    nameMessage.value = '名稱已更新。'
  } catch (error: any) {
    nameError.value = error?.message ?? '更新失敗，請稍後再試。'
  } finally {
    savingName.value = false
  }
}

function openAvatarCreator() {
  if (!ensureAuth()) return
  showAvatarCreator.value = true
  avatarMessage.value = ''
  avatarError.value = ''
}

async function handleAvatarSaved(newAvatar?: string) {
  showAvatarCreator.value = false
  avatarLoading.value = true
  avatarError.value = ''
  avatarMessage.value = ''
  if (newAvatar) avatarPreview.value = newAvatar
  try {
    await auth.refreshUser()
    avatarPreview.value = auth.avatarUrl || avatarPreview.value
    avatarMessage.value = '帳號頭像已更新。舊貼文可能仍顯示發文當時的頭像。'
  } catch (error: any) {
    avatarError.value = error?.message ?? '頭像更新成功，但刷新資料時發生錯誤。'
  } finally {
    avatarLoading.value = false
  }
}

function handleAvatarSkip() {
  showAvatarCreator.value = false
}

async function goLogin() {
  await router.push({ name: 'login' }).catch(() => {})
}

const sendingReset = ref(false)
const resetMessage = ref('')
const resetError = ref('')

async function sendPasswordReset() {
  if (!ensureAuth()) return
  sendingReset.value = true
  resetMessage.value = ''
  resetError.value = ''
  try {
    await auth.sendPasswordReset()
    resetMessage.value = '已寄出重設密碼信件，請檢查您的信箱。'
  } catch (error: any) {
    resetError.value = error?.message ?? '寄送失敗，請稍後再試。'
  } finally {
    sendingReset.value = false
  }
}
</script>

<template>
  <div class="mx-auto max-w-3xl space-y-6 animate-fade-up">
    <header class="space-y-1.5">
      <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-paper-pine">Account Settings</p>
      <h1 class="text-2xl font-semibold tracking-tight text-paper-ink sm:text-3xl">帳戶設定</h1>
      <p class="text-sm text-paper-secondary">管理基本資料、AI 頭像與登入安全設定。</p>
    </header>

    <div v-if="!isAuthed" class="paper-card p-8 text-center">
      <p class="text-base font-semibold text-paper-ink">請先登入以管理帳戶設定</p>
      <p class="mt-1.5 text-sm text-paper-secondary">登入後即可同步專注紀錄與個人資料。</p>
      <button
        type="button"
        class="mt-5 inline-flex min-h-[44px] items-center justify-center rounded-full bg-paper-pine px-6 py-2 text-sm font-semibold text-white transition hover:bg-paper-pine-hover"
        @click="goLogin"
      >
        前往登入頁
      </button>
    </div>

    <div v-else class="space-y-5">
      <section class="paper-card p-6 sm:p-7">
        <div class="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div class="flex items-center gap-4">
            <div class="relative h-16 w-16 shrink-0 overflow-hidden rounded-full border border-paper-mist-line bg-paper-mist">
              <img
                v-if="avatarPreview || avatarUrl"
                :src="avatarPreview || avatarUrl"
                alt="目前頭像"
                class="h-full w-full object-cover"
              />
              <span
                v-else
                class="flex h-full w-full items-center justify-center text-xl font-semibold text-paper-pine"
              >
                {{ (displayName.trim() || email || 'U').charAt(0).toUpperCase() }}
              </span>
            </div>
            <div>
              <h2 class="text-lg font-semibold text-paper-ink">帳戶摘要</h2>
              <p class="text-xs text-paper-secondary">查看目前登入資訊與識別碼。</p>
            </div>
          </div>

          <button
            type="button"
            class="inline-flex min-h-[40px] self-start items-center justify-center rounded-full border border-paper-mist-line bg-paper-mist px-4 py-2 text-sm font-semibold text-paper-pine transition hover:bg-paper-pine hover:text-white sm:self-auto"
            @click="openAvatarCreator"
          >
            開啟 AI 頭像工作室
          </button>
        </div>

        <dl class="mt-6 grid gap-3 text-sm sm:grid-cols-2">
          <div class="space-y-1">
            <dt class="text-[11px] font-semibold uppercase tracking-[0.16em] text-paper-subtle">電子郵件</dt>
            <dd class="rounded-xl border border-paper-line bg-paper-soft px-3.5 py-2.5 font-medium text-paper-ink break-all">
              {{ email }}
            </dd>
          </div>
          <div class="space-y-1">
            <dt class="text-[11px] font-semibold uppercase tracking-[0.16em] text-paper-subtle">使用者識別碼</dt>
            <dd class="rounded-xl border border-paper-line bg-paper-soft px-3.5 py-2.5 font-mono text-xs text-paper-secondary break-all">
              {{ uid }}
            </dd>
          </div>
        </dl>
      </section>

      <section class="paper-card p-6 sm:p-7">
        <header class="space-y-1">
          <h2 class="text-lg font-semibold text-paper-ink">顯示名稱</h2>
          <p class="text-xs text-paper-secondary">會顯示在動態牆貼文與聊天視窗中。</p>
        </header>

        <div class="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <label class="flex-1 space-y-1.5 text-sm">
            <span class="text-[11px] font-semibold uppercase tracking-[0.16em] text-paper-subtle">名稱</span>
            <input
              v-model="displayName"
              type="text"
              maxlength="48"
              class="field min-h-[44px]"
              :disabled="savingName"
            />
          </label>
          <button
            type="button"
            class="inline-flex min-h-[44px] items-center justify-center rounded-full bg-paper-pine px-6 py-2 text-sm font-semibold text-white transition hover:bg-paper-pine-hover disabled:opacity-50"
            :disabled="savingName || !displayName.trim()"
            @click="saveDisplayName"
          >
            {{ savingName ? '儲存中…' : '儲存名稱' }}
          </button>
        </div>

        <p v-if="nameMessage" class="mt-2.5 text-xs font-medium text-paper-pine">{{ nameMessage }}</p>
        <p v-if="nameError" class="mt-2.5 text-xs text-rose-700">{{ nameError }}</p>
      </section>

      <section class="paper-card p-6 sm:p-7">
        <header class="space-y-1">
          <h2 class="text-lg font-semibold text-paper-ink">登入安全</h2>
          <p class="text-xs text-paper-secondary">建議定期更新密碼並留意帳號活動。</p>
        </header>

        <div class="mt-4 grid gap-3 sm:grid-cols-2">
          <div class="rounded-xl border border-paper-line bg-paper-soft p-4">
            <p class="text-sm font-semibold text-paper-ink">重設密碼</p>
            <p class="mt-1 text-xs leading-relaxed text-paper-secondary">寄送重設密碼連結至目前登入信箱。</p>
            <button
              type="button"
              class="mt-3 inline-flex min-h-[38px] items-center justify-center rounded-full border border-paper-mist-line bg-paper-surface px-4 py-1.5 text-xs font-semibold text-paper-pine transition hover:border-paper-pine hover:bg-paper-mist disabled:opacity-50"
              :disabled="sendingReset"
              @click="sendPasswordReset"
            >
              {{ sendingReset ? '寄送中…' : '寄送重設密碼連結' }}
            </button>
          </div>
          <div class="rounded-xl border border-paper-line bg-paper-soft p-4">
            <p class="text-sm font-semibold text-paper-ink">登入提醒</p>
            <p class="mt-1 text-xs leading-relaxed text-paper-secondary">
              建議開啟信箱通知，若發現異常登入請立即重設密碼。
            </p>
          </div>
        </div>

        <p v-if="resetMessage" class="mt-3 text-xs font-medium text-paper-pine">{{ resetMessage }}</p>
        <p v-if="resetError" class="mt-3 text-xs text-rose-700">{{ resetError }}</p>
      </section>

      <div
        v-if="avatarLoading || avatarMessage || avatarError"
        class="rounded-xl border border-paper-mist-line bg-paper-mist px-4 py-3 text-xs font-medium text-paper-pine"
      >
        <span v-if="avatarLoading">正在同步新的頭像資料…</span>
        <span v-else-if="avatarMessage">{{ avatarMessage }}</span>
        <span v-else-if="avatarError" class="text-rose-700">{{ avatarError }}</span>
      </div>
    </div>

    <AvatarCreator :open="showAvatarCreator" @saved="handleAvatarSaved" @skip="handleAvatarSkip" />
  </div>
</template>
