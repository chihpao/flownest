<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { UiButton, UiCard, UiSpinner } from '@/components/ui'
import ThreeBreathingSphere, { type BreathPhase } from '@/components/ThreeBreathingSphere.vue'
import { SPHERE_PALETTES, getSpherePalette } from '@/config/spherePalettes'
import { useSessions } from '@/stores/useSessions'
import { useUiStage } from '@/stores/useUiStage'
import { findIntentById, findAmbientById } from '@/config/sessionPresets'
import { useAiCoach } from '@/stores/useAiCoach'
import type { FocusSessionContext } from '@/api/encouragement'
import { postAchievement } from '@/api/posts'
import { useAuth } from '@/stores/useAuth'
import { useLoginRedirect } from '@/composables/useLoginRedirect'
import EncouragementGenerator from '@/components/ai/EncouragementGenerator.vue'
import SupportImageGenerator from '@/components/ai/SupportImageGenerator.vue'
import { useToast } from '@/composables/useToast'

const router = useRouter()
const route = useRoute()
const sessions = useSessions()
const uiStage = useUiStage()
const auth = useAuth()
const { pushLogin } = useLoginRedirect()
const { toast } = useToast()

const aiCoach = useAiCoach()
aiCoach.init()

const state = ref<'running' | 'finished'>('running')
const isPaused = ref(false)
const activeTitle = ref('專注任務')
const minutesPlanned = ref(25)
const remainingSeconds = ref(0)
const startedAtMs = ref<number | null>(null)
const deadlineMs = ref<number | null>(null)
const pausedRemainingMs = ref(0)

const lastSession = ref<{
  title: string
  minutesPlanned: number
  minutesActual: number
  startedAt: number
  finishedAt: number
} | null>(null)
const logging = ref(false)
const errorMessage = ref('')
const shareMessage = ref('')
const shareError = ref('')
const shareStatus = ref<'idle' | 'success' | 'error'>('idle')
const sharing = ref(false)
let timerHandle: number | null = null

const spherePaletteIndex = ref(0)
const breathPhase = ref<BreathPhase>('inhale')
const prefersReducedMotion = ref(false)

const activePalette = computed(() => getSpherePalette(spherePaletteIndex.value))
const selectedIntent = computed(() => findIntentById(route.query.intent as string | null))
const selectedAmbient = computed(() => findAmbientById(route.query.ambient as string | null))
const breakMinutes = computed(() => {
  const raw = Number(route.query.break)
  if (Number.isFinite(raw) && raw > 0) return Math.round(raw)
  return selectedIntent.value?.suggestedBreak ?? 5
})

const breathCueLabel = computed(() => {
  if (isPaused.value) return '已暫停・深呼吸一下'
  switch (breathPhase.value) {
    case 'inhale': return '吸氣'
    case 'hold': return '停留'
    case 'exhale': return '吐氣'
    case 'rest': return '靜息'
  }
})

const formattedCountdown = computed(() => {
  const total = Math.max(0, remainingSeconds.value)
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
})

const progressPercent = computed(() => {
  if (state.value !== 'running') return 100
  const total = minutesPlanned.value * 60
  if (!total) return 0
  const elapsed = total - remainingSeconds.value
  return Math.min(100, Math.max(0, Math.round((elapsed / total) * 1000) / 10))
})

function clearTimer() {
  if (timerHandle !== null) {
    window.clearInterval(timerHandle)
    timerHandle = null
  }
}

function updateRemaining() {
  if (isPaused.value || deadlineMs.value == null) return
  const diff = deadlineMs.value - Date.now()
  remainingSeconds.value = Math.max(0, Math.ceil(diff / 1000))
  if (diff <= 0) {
    completeSession()
  }
}

function armTimer() {
  if (isPaused.value || timerHandle !== null || deadlineMs.value == null) return
  updateRemaining()
  timerHandle = window.setInterval(updateRemaining, 500)
}

function togglePause() {
  if (state.value !== 'running') return
  if (!isPaused.value) {
    pausedRemainingMs.value = deadlineMs.value ? Math.max(0, deadlineMs.value - Date.now()) : remainingSeconds.value * 1000
    isPaused.value = true
    clearTimer()
  } else {
    deadlineMs.value = Date.now() + pausedRemainingMs.value
    isPaused.value = false
    armTimer()
  }
}

function handleVisibilityChange() {
  if (document.visibilityState === 'visible') {
    if (!isPaused.value) {
      updateRemaining()
      armTimer()
    }
  } else {
    clearTimer()
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && uiStage.zenMode) {
    uiStage.setZenMode(false)
  }
}

function startCountdownFromRoute() {
  clearTimer()
  isPaused.value = false
  const minutesParam = Number(route.query.m)
  if (!Number.isFinite(minutesParam) || minutesParam <= 0) {
    uiStage.reset()
    router.replace({ name: 'setup' }).catch(() => {})
    return false
  }
  minutesPlanned.value = Math.min(600, Math.max(1, Math.round(minutesParam)))
  const titleParam = (route.query.title as string | undefined)?.trim()
  activeTitle.value = titleParam && titleParam.length ? titleParam : (selectedIntent.value?.name ?? '專注任務')
  startedAtMs.value = Date.now()
  deadlineMs.value = startedAtMs.value + minutesPlanned.value * 60_000
  remainingSeconds.value = minutesPlanned.value * 60
  lastSession.value = null
  errorMessage.value = ''
  state.value = 'running'
  uiStage.setTimerRunning(true)
  armTimer()
  return true
}

function selectSpherePalette(index: number) {
  spherePaletteIndex.value = index
}

function cycleSpherePalette() {
  if (state.value !== 'running') return
  spherePaletteIndex.value = (spherePaletteIndex.value + 1) % SPHERE_PALETTES.length
}

let mediaQuery: MediaQueryList | null = null
const handleMotionPreference = () => {
  prefersReducedMotion.value = Boolean(mediaQuery?.matches)
}

onMounted(() => {
  mediaQuery = window.matchMedia('(prefers-reduced-motion: reduce)')
  handleMotionPreference()
  mediaQuery.addEventListener('change', handleMotionPreference)

  sessions.listenMine().catch(() => {})
  const ready = startCountdownFromRoute()
  if (ready) {
    document.addEventListener('visibilitychange', handleVisibilityChange)
    window.addEventListener('keydown', handleKeydown)
  }
})

onBeforeUnmount(() => {
  clearTimer()
  document.removeEventListener('visibilitychange', handleVisibilityChange)
  window.removeEventListener('keydown', handleKeydown)
  if (mediaQuery) {
    mediaQuery.removeEventListener('change', handleMotionPreference)
    mediaQuery = null
  }
  uiStage.reset()
})

watch(state, (val) => {
  uiStage.setTimerRunning(val === 'running')
})

async function completeSession(options: { finishedEarly?: boolean } = {}) {
  if (state.value !== 'running' || !startedAtMs.value) return
  clearTimer()
  isPaused.value = false
  remainingSeconds.value = 0
  const finishedAt = Date.now()
  deadlineMs.value = finishedAt
  state.value = 'finished'
  uiStage.setTimerRunning(false)

  const minutesActual = Math.max(1, Math.round((finishedAt - startedAtMs.value) / 60_000))
  const finishedEarly = Boolean(options.finishedEarly)
  const payload = {
    title: activeTitle.value,
    minutesPlanned: minutesPlanned.value,
    startedAt: startedAtMs.value,
    finishedAt,
  }

  const sessionContext: FocusSessionContext = {
    title: payload.title,
    minutesPlanned: payload.minutesPlanned,
    minutesActual,
    startedAt: payload.startedAt,
    finishedAt,
    finishedEarly,
  }

  if (selectedIntent.value) {
    sessionContext.intent = {
      id: selectedIntent.value.id,
      name: selectedIntent.value.name,
      description: selectedIntent.value.description,
      affirmation: selectedIntent.value.affirmation,
    }
  }

  if (selectedAmbient.value) {
    sessionContext.ambient = {
      id: selectedAmbient.value.id,
      label: selectedAmbient.value.label,
      description: selectedAmbient.value.description,
    }
  }

  logging.value = true
  errorMessage.value = ''
  try {
    await sessions.logCompletion(payload)
    lastSession.value = {
      title: payload.title,
      minutesPlanned: payload.minutesPlanned,
      minutesActual,
      startedAt: payload.startedAt,
      finishedAt,
    }
    shareMessage.value = `完成了一段專注：${payload.title}`
    shareStatus.value = 'idle'
    shareError.value = ''
    aiCoach.generateForSession(sessionContext, { locale: 'zh' }).catch(() => {})
  } catch (err: any) {
    const message = err?.message ?? String(err)
    errorMessage.value = message
    toast.error('無法儲存本次專注', { description: message })
  } finally {
    logging.value = false
  }
}

function finishNow() {
  completeSession({ finishedEarly: true })
}

function cancelSession() {
  clearTimer()
  uiStage.reset()
  router.push({ name: 'setup' }).catch(() => {})
}

function startAnother() {
  router.push({ name: 'setup' }).catch(() => {})
}

function goToDone() {
  router.push({ name: 'done' }).catch(() => {})
}

async function shareToWall() {
  if (!lastSession.value) return
  if (!shareMessage.value.trim()) {
    shareError.value = '分享前請先寫幾句話。'
    return
  }
  if (!auth.isAuthed) {
    await pushLogin('share').catch(() => {})
    return
  }
  if (sharing.value) return
  sharing.value = true
  shareError.value = ''
  shareStatus.value = 'idle'
  try {
    await postAchievement({
      contentText: shareMessage.value,
      durationSec: Math.max(1, lastSession.value.minutesActual) * 60,
      finishedAt: lastSession.value.finishedAt,
    })
    shareStatus.value = 'success'
  } catch (err: any) {
    const message = err?.message ?? String(err)
    shareStatus.value = 'error'
    shareError.value = message
    toast.error('無法發佈分享', { description: message })
  } finally {
    sharing.value = false
  }
}

watch(() => lastSession.value?.title, (title) => {
  if (title) shareMessage.value = `完成了一段專注：${title}`
})

watch(shareMessage, () => {
  if (shareStatus.value === 'success') shareStatus.value = 'idle'
  shareError.value = ''
})
</script>

<template>
  <!-- Running: Full-bleed Dark Sanctuary Stage -->
  <section
    v-if="state === 'running'"
    class="relative flex w-full flex-col items-center justify-center px-4 sm:px-8"
    :class="uiStage.zenMode
      ? 'min-h-dvh py-6'
      : 'min-h-[calc(100dvh-72px-57px)] py-5 pb-20 sm:py-6 sm:pb-10'"
  >
    <!-- Floating Zen Exit Button -->
    <button
      v-if="uiStage.zenMode"
      type="button"
      class="fixed right-4 top-4 z-50 inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-emerald-200/20 bg-[#0C1A16]/80 px-4 py-1.5 text-xs font-medium text-sanctuary-secondary backdrop-blur transition hover:border-emerald-200/40 hover:text-sanctuary-text sm:right-6 sm:top-6"
      @click="uiStage.setZenMode(false)"
    >
      <svg class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8">
        <path stroke-linecap="round" stroke-linejoin="round" d="M7 4H4v3m9-3h3v3M4 13v3h3m9-3v3h-3" />
      </svg>
      退出沉浸
    </button>

    <!-- Stage Header -->
    <header
      v-if="!uiStage.zenMode"
      class="flex w-full max-w-4xl flex-col items-center justify-between gap-3 sm:flex-row"
    >
      <div class="flex flex-col items-center gap-1 text-center sm:items-start sm:text-left">
        <div class="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-emerald-300/90">
          <span>{{ selectedIntent?.name ?? '專注模式' }}</span>
          <span class="opacity-40">·</span>
          <span class="tabular-nums">預計 {{ minutesPlanned }} 分鐘</span>
        </div>
        <h1 class="text-xl font-semibold tracking-tight text-sanctuary-text sm:text-2xl">
          {{ activeTitle }}
        </h1>
      </div>

      <button
        type="button"
        class="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-emerald-200/20 bg-white/[0.04] px-4 py-1.5 text-xs font-medium text-sanctuary-secondary transition hover:border-emerald-200/40 hover:text-sanctuary-text"
        @click="uiStage.toggleZenMode()"
      >
        <svg class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8">
          <path stroke-linecap="round" stroke-linejoin="round" d="M4 8V4h4m8 4V4h-4M4 12v4h4m8-4v4h-4" />
        </svg>
        沉浸模式
      </button>
    </header>

    <!-- Centerpiece 3D Breathing Sphere + Progress Ring + Countdown -->
    <div class="my-4 flex w-full max-w-md flex-col items-center gap-4 sm:my-5 sm:gap-5">
      <div
        class="relative flex aspect-square w-full max-w-[230px] cursor-pointer items-center justify-center rounded-full sm:max-w-[290px] lg:max-w-[305px]"
        role="button"
        tabindex="0"
        aria-label="切換氛圍色盤"
        @keydown.enter.prevent="cycleSpherePalette()"
        @keydown.space.prevent="cycleSpherePalette()"
      >
        <ThreeBreathingSphere
          :palette-index="spherePaletteIndex"
          :paused="isPaused"
          :reduced-motion="prefersReducedMotion"
          @breath-change="(p) => (breathPhase = p)"
          @sphere-click="cycleSpherePalette"
        />

        <!-- Ultra-refined SVG Progress Ring -->
        <svg class="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 240 240" aria-hidden="true">
          <circle
            cx="120"
            cy="120"
            r="112"
            fill="none"
            stroke="rgba(167, 243, 208, 0.12)"
            stroke-width="2.2"
          />
          <circle
            cx="120"
            cy="120"
            r="112"
            fill="none"
            :stroke="activePalette.ring"
            stroke-width="3"
            stroke-linecap="round"
            pathLength="100"
            :style="{
              strokeDasharray: 100,
              strokeDashoffset: Math.max(0, 100 - progressPercent),
              transition: 'stroke-dashoffset 0.5s linear, stroke 0.5s ease',
              filter: `drop-shadow(0 0 6px ${activePalette.glow})`,
            }"
            transform="rotate(-90 120 120)"
          />
        </svg>
      </div>

      <!-- Countdown & Breath Cue -->
      <div class="flex flex-col items-center gap-2 text-center">
        <p class="font-mono text-5xl font-semibold tracking-tight text-sanctuary-text tabular-nums sm:text-6xl">
          {{ formattedCountdown }}
        </p>
        <div class="inline-flex items-center gap-2 rounded-full border border-emerald-200/15 bg-white/[0.05] px-3.5 py-1 text-xs font-medium text-sanctuary-secondary">
          <span
            class="h-1.5 w-1.5 rounded-full transition-colors duration-500"
            :style="{ backgroundColor: isPaused ? '#FBBF24' : activePalette.swatch }"
            aria-hidden="true"
          />
          <span>{{ breathCueLabel }}</span>
        </div>
      </div>

      <!-- Palette Swatches -->
      <div class="flex items-center justify-center gap-2" role="group" aria-label="切換氛圍色盤">
        <button
          v-for="(palette, idx) in SPHERE_PALETTES"
          :key="palette.id"
          type="button"
          :aria-pressed="spherePaletteIndex === idx"
          :aria-label="`切換為${palette.name}`"
          :title="palette.name"
          class="inline-flex h-9 w-9 items-center justify-center rounded-full border transition"
          :class="spherePaletteIndex === idx
            ? 'border-emerald-200/50 bg-white/10'
            : 'border-white/10 bg-white/[0.02] hover:border-white/30'"
          @click="selectSpherePalette(idx)"
        >
          <span
            class="h-3.5 w-3.5 rounded-full"
            :style="{ backgroundColor: palette.swatch }"
          />
        </button>
      </div>
    </div>

    <!-- Primary Controls -->
    <div class="flex flex-wrap items-center justify-center gap-3">
      <button
        type="button"
        class="inline-flex min-h-[46px] min-w-[116px] items-center justify-center gap-2 rounded-full bg-emerald-400 px-6 py-2.5 text-sm font-semibold text-[#07110E] transition hover:bg-emerald-300 active:scale-[0.98]"
        @click="togglePause"
      >
        <svg v-if="!isPaused" class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
          <path d="M7 5h4v14H7zM13 5h4v14h-4z" />
        </svg>
        <svg v-else class="h-4 w-4" viewBox="0 0 24 24" fill="currentColor">
          <path d="M8 5v14l11-7z" />
        </svg>
        {{ isPaused ? '繼續專注' : '暫停' }}
      </button>

      <button
        type="button"
        class="inline-flex min-h-[46px] min-w-[112px] items-center justify-center rounded-full border border-emerald-200/20 bg-white/[0.05] px-5 py-2.5 text-sm font-medium text-sanctuary-text transition hover:border-emerald-200/40 hover:bg-white/[0.1]"
        @click="finishNow"
      >
        提前完成
      </button>

      <button
        v-if="!uiStage.zenMode"
        type="button"
        class="inline-flex min-h-[46px] items-center justify-center rounded-full px-4 py-2.5 text-sm font-medium text-sanctuary-secondary transition hover:text-sanctuary-text"
        @click="cancelSession"
      >
        取消本次
      </button>
    </div>
  </section>

  <!-- Finished: Calm Warm Paper Review -->
  <section v-else class="mx-auto w-full max-w-4xl space-y-6 px-4 py-8 pb-24 sm:px-6 sm:py-10 sm:pb-24 animate-fade-up">
    <header class="space-y-2 text-center">
      <span class="badge">專注完成</span>
      <h1 class="text-3xl font-semibold tracking-tight text-paper-ink sm:text-4xl">
        辛苦了，好好喘口氣。
      </h1>
      <p class="text-sm text-paper-secondary">
        這段專注已經記錄下來，也可以留一句話給自己或分享至動態牆。
      </p>
    </header>

    <UiCard>
      <template #header>
        {{ logging ? '正在儲存紀錄' : lastSession ? '紀錄已儲存' : '本輪專注已結束' }}
      </template>
      <div class="space-y-4 text-sm text-paper-secondary">
        <div class="grid gap-4 sm:grid-cols-2">
          <div class="rounded-xl border border-paper-mist-line bg-paper-mist/70 p-4">
            <p class="text-[11px] font-semibold uppercase tracking-[0.16em] text-paper-pine">本次摘要</p>
            <p class="mt-2 break-words text-base font-semibold text-paper-ink">
              {{ lastSession?.title ?? activeTitle }}
            </p>
            <p class="mt-1 text-sm text-paper-secondary tabular-nums">
              計畫 {{ minutesPlanned }} 分鐘 · 實際 {{ lastSession?.minutesActual ?? minutesPlanned }} 分鐘
            </p>
            <p v-if="lastSession" class="mt-2 text-xs text-paper-subtle tabular-nums">
              完成於 {{ new Date(lastSession.finishedAt).toLocaleString() }}
            </p>
          </div>

          <div class="rounded-xl border border-paper-line bg-paper-soft p-4">
            <p class="text-[11px] font-semibold uppercase tracking-[0.16em] text-paper-subtle">休息建議</p>
            <p class="mt-2 text-base font-semibold text-paper-ink tabular-nums">
              建議休息 {{ breakMinutes }} 分鐘
            </p>
            <p v-if="selectedAmbient" class="mt-1 text-xs text-paper-secondary">
              搭配音景：{{ selectedAmbient.label }}
            </p>
          </div>
        </div>

        <div v-if="logging" class="flex items-center gap-3 rounded-xl border border-paper-mist-line bg-paper-mist/60 p-3 text-sm text-paper-pine">
          <UiSpinner size="sm" />
          正在儲存紀錄…
        </div>

        <p v-if="errorMessage" class="text-xs text-rose-700">{{ errorMessage }}</p>
      </div>
    </UiCard>

    <UiCard>
      <template #header>
        分享至社群
      </template>
      <div class="space-y-4">
        <textarea
          v-model="shareMessage"
          rows="3"
          placeholder="這段專注完成了什麼？"
          class="field h-24 resize-none"
        />
        <div class="flex flex-wrap items-center justify-between gap-3 text-xs text-paper-subtle">
          <p>{{ auth.isAuthed ? '分享給夥伴，記錄今天的穩定進展。' : '登入後即可分享至動態牆。' }}</p>
          <UiButton
            variant="primary"
            :loading="sharing"
            :disabled="!shareMessage.trim()"
            @click="shareToWall"
          >
            {{ shareStatus === 'success' ? '已分享' : '發佈分享' }}
          </UiButton>
        </div>
        <p v-if="shareError" class="text-xs text-rose-700">{{ shareError }}</p>
        <p v-else-if="shareStatus === 'success'" class="text-xs font-medium text-paper-pine">已發布到動態牆。</p>
      </div>
    </UiCard>

    <div class="grid min-w-0 gap-4 md:grid-cols-2">
      <EncouragementGenerator />
      <SupportImageGenerator />
    </div>

    <div class="flex flex-wrap items-center justify-center gap-3 pt-2">
      <UiButton variant="primary" class="min-w-[9rem]" :disabled="logging" @click="startAnother">
        再開始一輪
      </UiButton>
      <UiButton variant="ghost" class="min-w-[9rem]" @click="goToDone">
        查看歷史紀錄
      </UiButton>
    </div>
  </section>
</template>
