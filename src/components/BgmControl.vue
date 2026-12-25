<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import { useBgm } from './useBgm'
import { AMBIENT_TRACKS } from '@/config/sessionPresets'
import { useUiStage } from '@/stores/useUiStage'

const PROGRESS_STEPS = 1000

const route = useRoute()
const uiStage = useUiStage()
const { isPlaying, toggle, volume, setVolume, source, setSource, play, currentTime, duration, seekTo } = useBgm()

const expanded = ref(false)
const rootRef = ref<HTMLElement | null>(null)

const isDarkTheme = computed(() => route.name === 'welcome' || (route.name === 'timer' && uiStage.timerRunning))
const isZen = computed(() => route.name === 'timer' && uiStage.zenMode)

const activeTrack = computed(() => {
  const src = source.value
  if (!src) return AMBIENT_TRACKS[0]
  return AMBIENT_TRACKS.find((track) => src.includes(track.url)) ?? AMBIENT_TRACKS[0]
})

const title = computed(() => activeTrack.value?.label ?? '環境音')
const isSeekable = computed(() => duration.value != null && duration.value > 0)

const computedProgress = computed(() => {
  if (!isSeekable.value || !duration.value) return PROGRESS_STEPS
  const ratio = Math.min(1, Math.max(0, currentTime.value / duration.value))
  return Math.round(ratio * PROGRESS_STEPS)
})

const progressValue = ref(PROGRESS_STEPS)
const isScrubbing = ref(false)

watch(isSeekable, (seekable) => {
  if (!seekable) {
    progressValue.value = PROGRESS_STEPS
    isScrubbing.value = false
  }
}, { immediate: true })

watch(computedProgress, (val) => {
  if (!isScrubbing.value) progressValue.value = val
}, { immediate: true })

const formattedCurrentTime = computed(() => formatTime(currentTime.value))
const formattedDuration = computed(() => (isSeekable.value && duration.value ? formatTime(duration.value) : 'LIVE'))
const volumePercent = computed(() => `${Math.round(volume.value * 100)}%`)

function handleVolumeInput(event: Event) {
  const target = event.target as HTMLInputElement | null
  if (!target) return
  const value = Number(target.value)
  if (Number.isFinite(value)) setVolume(value)
}

function handleProgressInput(event: Event) {
  if (!isSeekable.value) return
  const target = event.target as HTMLInputElement | null
  if (!target) return
  const value = Number(target.value)
  if (!Number.isFinite(value)) return
  isScrubbing.value = true
  progressValue.value = value
}

function handleProgressChange(event: Event) {
  if (!isSeekable.value || !duration.value) {
    isScrubbing.value = false
    return
  }
  const target = event.target as HTMLInputElement | null
  if (!target) return
  const value = Number(target.value)
  if (!Number.isFinite(value)) {
    isScrubbing.value = false
    return
  }
  seekTo(duration.value * (value / PROGRESS_STEPS))
  isScrubbing.value = false
}

async function selectTrack(url: string) {
  try {
    await setSource(url)
    if (isPlaying.value) {
      await play()
    }
  } catch {}
}

function formatTime(seconds: number) {
  if (!Number.isFinite(seconds) || seconds < 0) return '0:00'
  const totalSeconds = Math.floor(seconds)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const secs = totalSeconds % 60
  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${minutes}:${String(secs).padStart(2, '0')}`
}

function handleClickOutside(event: MouseEvent) {
  if (!expanded.value || !rootRef.value) return
  if (!rootRef.value.contains(event.target as Node)) {
    expanded.value = false
  }
}

function handleKeydown(event: KeyboardEvent) {
  if (event.key === 'Escape' && expanded.value) {
    expanded.value = false
  }
}

onMounted(() => {
  document.addEventListener('click', handleClickOutside)
  document.addEventListener('keydown', handleKeydown)
})

onBeforeUnmount(() => {
  document.removeEventListener('click', handleClickOutside)
  document.removeEventListener('keydown', handleKeydown)
})
</script>

<template>
  <div
    ref="rootRef"
    class="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2 transition-opacity duration-300 sm:bottom-6 sm:right-6"
    style="padding-bottom: env(safe-area-inset-bottom);"
    :class="isZen && !expanded ? 'opacity-45 hover:opacity-100 focus-within:opacity-100' : 'opacity-100'"
  >
    <!-- Expanded Popover Panel -->
    <Transition name="capsule-pop">
      <section
        v-if="expanded"
        aria-label="環境音控制面板"
        class="w-[min(320px,calc(100vw-2rem))] rounded-2xl border p-4 shadow-float backdrop-blur-xl"
        :class="isDarkTheme
          ? 'border-emerald-200/15 bg-[#0C1A16]/95 text-sanctuary-text'
          : 'border-paper-line bg-paper-surface/95 text-paper-ink'"
      >
        <header class="mb-3 flex items-center justify-between">
          <div>
            <p
              class="text-[10px] font-semibold uppercase tracking-[0.2em]"
              :class="isDarkTheme ? 'text-emerald-300/80' : 'text-paper-pine'"
            >
              環境聲景
            </p>
            <p class="text-sm font-semibold">{{ title }}</p>
          </div>
          <button
            type="button"
            class="inline-flex h-8 w-8 items-center justify-center rounded-full transition"
            :class="isDarkTheme ? 'text-sanctuary-secondary hover:bg-white/10' : 'text-paper-subtle hover:bg-paper-muted'"
            aria-label="收合環境音控制"
            @click="expanded = false"
          >
            <svg class="h-4 w-4" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8">
              <path stroke-linecap="round" d="M5 12l5-5 5 5" transform="rotate(180 10 10)" />
            </svg>
          </button>
        </header>

        <!-- Track Switcher -->
        <ul class="mb-4 space-y-1">
          <li v-for="track in AMBIENT_TRACKS" :key="track.id">
            <button
              type="button"
              class="flex min-h-[40px] w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs font-medium transition"
              :class="[
                activeTrack?.id === track.id
                  ? (isDarkTheme
                    ? 'bg-emerald-400/20 text-emerald-200 ring-1 ring-inset ring-emerald-300/30'
                    : 'bg-paper-mist text-paper-pine ring-1 ring-inset ring-paper-mist-line')
                  : (isDarkTheme
                    ? 'text-sanctuary-secondary hover:bg-white/5 hover:text-sanctuary-text'
                    : 'text-paper-secondary hover:bg-paper-muted hover:text-paper-ink'),
              ]"
              @click="selectTrack(track.url)"
            >
              <span class="truncate">{{ track.label }}</span>
              <span
                v-if="activeTrack?.id === track.id"
                class="ml-2 h-1.5 w-1.5 shrink-0 rounded-full"
                :class="isDarkTheme ? 'bg-emerald-300' : 'bg-paper-pine'"
              />
            </button>
          </li>
        </ul>

        <!-- Progress Row -->
        <div class="mb-3 flex items-center gap-2 text-[11px] tabular-nums" :class="isDarkTheme ? 'text-sanctuary-secondary' : 'text-paper-subtle'">
          <span>{{ formattedCurrentTime }}</span>
          <input
            type="range"
            min="0"
            :max="PROGRESS_STEPS"
            :value="progressValue"
            :disabled="!isSeekable"
            aria-label="播放進度"
            class="h-1 flex-1 cursor-pointer appearance-none rounded-full disabled:cursor-default"
            :class="isDarkTheme ? 'bg-white/15 accent-emerald-400' : 'bg-paper-line accent-paper-pine'"
            @input="handleProgressInput"
            @change="handleProgressChange"
          />
          <span class="uppercase tracking-wider">{{ formattedDuration }}</span>
        </div>

        <!-- Volume Control -->
        <div class="flex items-center gap-2.5" role="group" aria-label="音量控制">
          <svg
            xmlns="http://www.w3.org/2000/svg"
            viewBox="0 0 24 24"
            fill="currentColor"
            class="h-4 w-4 shrink-0"
            :class="isDarkTheme ? 'text-sanctuary-secondary' : 'text-paper-subtle'"
            aria-hidden="true"
          >
            <path d="M4 9h3l4-4v14l-4-4H4z" />
            <path d="M16.5 12a3.5 3.5 0 01-2.47 3.35v-6.7A3.5 3.5 0 0116.5 12z" />
          </svg>
          <input
            type="range"
            min="0"
            max="1"
            step="0.01"
            :value="volume"
            aria-label="調整音量"
            class="h-1.5 flex-1 cursor-pointer appearance-none rounded-full"
            :class="isDarkTheme ? 'bg-white/15 accent-emerald-400' : 'bg-paper-line accent-paper-pine'"
            @input="handleVolumeInput"
          />
          <span class="w-9 text-right text-[11px] tabular-nums" :class="isDarkTheme ? 'text-sanctuary-secondary' : 'text-paper-subtle'">
            {{ volumePercent }}
          </span>
        </div>
      </section>
    </Transition>

    <!-- Collapsed Compact Pill -->
    <div
      class="flex h-10 items-center gap-1 rounded-full border p-1 shadow-float backdrop-blur-xl transition-colors duration-300 sm:h-11 sm:gap-1.5 sm:p-1.5 sm:pr-2"
      :class="isDarkTheme
        ? 'border-emerald-200/18 bg-[#0C1A16]/88 text-sanctuary-text'
        : 'border-paper-line bg-paper-surface/95 text-paper-ink'"
    >
      <button
        type="button"
        class="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition active:scale-95"
        :class="isDarkTheme
          ? 'bg-emerald-400 text-[#07110E] hover:bg-emerald-300'
          : 'bg-paper-pine text-white hover:bg-paper-pine-hover'"
        :aria-label="isPlaying ? '暫停背景音樂' : '播放背景音樂'"
        @click="toggle"
      >
        <svg v-if="!isPlaying" class="h-3.5 w-3.5 translate-x-[0.5px]" viewBox="0 0 24 24" fill="currentColor">
          <path d="M8 5v14l11-7z" />
        </svg>
        <svg v-else class="h-3.5 w-3.5" viewBox="0 0 24 24" fill="currentColor">
          <path d="M7 5h4v14H7zM13 5h4v14h-4z" />
        </svg>
      </button>

      <button
        type="button"
        class="flex h-8 items-center gap-1 rounded-full px-1 text-xs font-medium transition sm:min-h-[32px] sm:gap-2 sm:px-2"
        :class="isDarkTheme ? 'hover:bg-white/5' : 'hover:bg-paper-muted'"
        :aria-expanded="expanded"
        :aria-label="expanded ? '收合環境音控制' : '展開環境音控制'"
        @click="expanded = !expanded"
      >
        <span
          class="h-1.5 w-1.5 shrink-0 rounded-full transition"
          :class="isPlaying
            ? (isDarkTheme ? 'bg-emerald-300 animate-pulse' : 'bg-paper-pine animate-pulse')
            : (isDarkTheme ? 'bg-sanctuary-muted' : 'bg-paper-line')"
          aria-hidden="true"
        />
        <span class="hidden max-w-[110px] truncate sm:inline">{{ title }}</span>
        <svg
          class="h-3.5 w-3.5 shrink-0 opacity-70 transition-transform duration-200"
          :class="expanded ? 'rotate-180' : ''"
          viewBox="0 0 20 20"
          fill="none"
          stroke="currentColor"
          stroke-width="1.8"
          aria-hidden="true"
        >
          <path stroke-linecap="round" stroke-linejoin="round" d="M5 12l5-5 5 5" />
        </svg>
      </button>
    </div>
  </div>
</template>

<style scoped>
.capsule-pop-enter-active,
.capsule-pop-leave-active {
  transition: opacity 0.18s ease, transform 0.2s cubic-bezier(0.22, 1, 0.36, 1);
}

.capsule-pop-enter-from,
.capsule-pop-leave-to {
  opacity: 0;
  transform: translateY(8px) scale(0.97);
}
</style>
