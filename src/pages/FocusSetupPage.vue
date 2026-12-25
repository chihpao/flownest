<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { UiButton, UiCard } from '@/components/ui'
import { useBgm } from '@/components/useBgm'
import { AMBIENT_TRACKS, FOCUS_INTENTS, findAmbientById, findIntentById } from '@/config/sessionPresets'

const router = useRouter()
const { isPlaying, play: playBgm, setSource, source } = useBgm()

const title = ref('')
const selectedIntentId = ref(FOCUS_INTENTS[2]?.id ?? FOCUS_INTENTS[0].id)
const presetDurations = [15, 25, 35, 45, 50]
const selectedDuration = ref(findIntentById(selectedIntentId.value).recommendedMinutes)
const customDuration = ref<string | number>('')
const selectedAmbientId = ref(AMBIENT_TRACKS[0]?.id ?? '')

const selectedIntent = computed(() => findIntentById(selectedIntentId.value))
const selectedAmbient = computed(() => findAmbientById(selectedAmbientId.value) ?? AMBIENT_TRACKS[0])
const customDurationText = computed(() => String(customDuration.value ?? '').trim())

const previewTitle = computed(() => {
  const trimmed = title.value.trim()
  return trimmed.length ? trimmed : selectedIntent.value.name
})

const parsedCustom = computed(() => {
  const raw = customDurationText.value
  if (!raw) return null
  const num = Number(raw)
  if (!Number.isFinite(num)) return NaN
  return Math.min(600, Math.max(5, Math.round(num)))
})

const effectiveMinutes = computed<number | null>(() => {
  if (customDurationText.value === '') return selectedDuration.value
  return parsedCustom.value !== null && !Number.isNaN(parsedCustom.value)
    ? parsedCustom.value
    : null
})

const isCustomValid = computed(() => parsedCustom.value !== null && !Number.isNaN(parsedCustom.value))
const canStart = computed(() => effectiveMinutes.value !== null && !!selectedAmbient.value)

onMounted(() => {
  if (!selectedAmbient.value) return
  const current = source.value
  const matched = current ? AMBIENT_TRACKS.find((track) => track.url && current.includes(track.url)) : null
  if (matched) {
    selectedAmbientId.value = matched.id
    return
  }
  const desired = selectedAmbient.value.url
  if (desired && (!current || !current.includes(desired))) {
    setSource(desired).catch(() => {})
  }
})

function handleIntentSelect(id: string) {
  selectedIntentId.value = id
  const intent = findIntentById(id)
  selectedDuration.value = intent.recommendedMinutes
  customDuration.value = ''
}

function handleTimeSelect(minutes: number) {
  selectedDuration.value = minutes
  customDuration.value = ''
}

async function handleAmbientSelect(id: string) {
  selectedAmbientId.value = id
  const track = AMBIENT_TRACKS.find((item) => item.id === id)
  if (!track) return
  try {
    await setSource(track.url)
    if (isPlaying.value) await playBgm()
  } catch {}
}

async function handleStart() {
  if (!canStart.value || effectiveMinutes.value === null || !selectedAmbient.value) return
  const query: Record<string, string> = {
    m: String(effectiveMinutes.value),
    intent: selectedIntent.value.id,
    break: String(selectedIntent.value.suggestedBreak),
    ambient: selectedAmbient.value.id,
  }
  const trimmed = title.value.trim()
  if (trimmed) query.title = trimmed
  if (isPlaying.value) query.autoplay = '1'
  await router.push({ name: 'timer', query })
}
</script>

<template>
  <div class="space-y-8 animate-fade-up">
    <header class="space-y-2">
      <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-paper-pine">Focus Setup</p>
      <h1 class="text-2xl font-semibold tracking-tight text-paper-ink sm:text-3xl">規劃下一段專注時段</h1>
      <p class="text-sm text-paper-secondary">
        挑選適合當下的節奏、填寫標題與環境音景，準備好就進入沉浸舞台。
      </p>
    </header>

    <div class="grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,0.85fr)] lg:items-start">
      <!-- Main Configuration Column -->
      <div class="space-y-6">
        <UiCard>
          <template #header>
            情境節奏
          </template>
          <div class="grid gap-3 sm:grid-cols-2" role="radiogroup" aria-label="專注情境節奏">
            <button
              v-for="intent in FOCUS_INTENTS"
              :key="intent.id"
              type="button"
              role="radio"
              :aria-checked="selectedIntentId === intent.id"
              class="flex flex-col items-start gap-1.5 rounded-xl border p-4 text-left transition"
              :class="selectedIntentId === intent.id
                ? 'border-paper-pine bg-paper-mist/80 ring-1 ring-inset ring-paper-pine/25'
                : 'border-paper-line bg-paper-surface hover:border-paper-pine/35 hover:bg-paper-soft'"
              @click="handleIntentSelect(intent.id)"
            >
              <div class="flex w-full items-center justify-between gap-2">
                <span class="text-sm font-semibold text-paper-ink">{{ intent.name }}</span>
                <span
                  class="rounded-full px-2 py-0.5 text-[11px] font-semibold tabular-nums"
                  :class="selectedIntentId === intent.id
                    ? 'bg-paper-pine text-white'
                    : 'bg-paper-muted text-paper-secondary'"
                >
                  {{ intent.recommendedMinutes }} 分
                </span>
              </div>
              <p class="text-xs leading-relaxed text-paper-secondary">{{ intent.description }}</p>
              <p class="text-[11px] text-paper-subtle tabular-nums">建議休息 {{ intent.suggestedBreak }} 分鐘</p>
            </button>
          </div>
        </UiCard>

        <UiCard>
          <template #header>
            任務與時長
          </template>
          <div class="space-y-6">
            <div class="space-y-2">
              <label for="focus-title" class="text-sm font-semibold text-paper-ink">專注標題</label>
              <input
                id="focus-title"
                v-model="title"
                type="text"
                autocomplete="off"
                :placeholder="`例如：${selectedIntent.name}`"
                class="field min-h-[44px]"
              />
            </div>

            <div class="space-y-3">
              <p class="text-sm font-semibold text-paper-ink">專注時長</p>
              <div class="grid grid-cols-3 gap-2 sm:grid-cols-5">
                <button
                  v-for="minutes in presetDurations"
                  :key="minutes"
                  type="button"
                  :aria-pressed="customDurationText === '' && selectedDuration === minutes"
                  class="min-h-[44px] rounded-xl border px-3 py-2 text-sm font-semibold tabular-nums transition"
                  :class="customDurationText === '' && selectedDuration === minutes
                    ? 'border-paper-pine bg-paper-pine text-white'
                    : 'border-paper-line bg-paper-surface text-paper-ink hover:border-paper-pine/40 hover:bg-paper-mist/50'"
                  @click="handleTimeSelect(minutes)"
                >
                  {{ minutes }}m
                </button>
              </div>
            </div>

            <div class="space-y-2.5 rounded-xl border border-dashed border-paper-mist-line bg-paper-mist/45 p-4">
              <label for="custom-duration" class="block text-[11px] font-semibold uppercase tracking-[0.16em] text-paper-pine">
                自訂時長
              </label>
              <div class="flex items-center gap-3">
                <input
                  id="custom-duration"
                  v-model="customDuration"
                  type="number"
                  inputmode="numeric"
                  min="5"
                  max="600"
                  placeholder="5 - 600"
                  class="field min-h-[44px] max-w-[160px] text-center text-base font-semibold tabular-nums"
                  aria-describedby="custom-duration-help"
                />
                <span class="text-sm font-medium text-paper-secondary">分鐘</span>
              </div>
              <p id="custom-duration-help" class="text-xs text-paper-subtle">
                {{ isCustomValid || customDurationText === '' ? '建議維持在 25 到 90 分鐘，最能保持穩定節奏。' : '請輸入 5 到 600 之間的數字。' }}
              </p>
            </div>
          </div>
        </UiCard>
      </div>

      <!-- Ambient & Summary Column -->
      <div class="space-y-6 lg:sticky lg:top-24">
        <UiCard>
          <template #header>
            環境音景
          </template>
          <ul class="space-y-2">
            <li v-for="track in AMBIENT_TRACKS" :key="track.id">
              <button
                type="button"
                :aria-pressed="track.id === selectedAmbientId"
                class="flex min-h-[56px] w-full items-start justify-between gap-3 rounded-xl border px-3.5 py-3 text-left transition"
                :class="track.id === selectedAmbientId
                  ? 'border-paper-pine bg-paper-mist/85 ring-1 ring-inset ring-paper-pine/20'
                  : 'border-paper-line bg-paper-surface hover:border-paper-pine/35 hover:bg-paper-soft'"
                @click="handleAmbientSelect(track.id)"
              >
                <span class="min-w-0 space-y-0.5">
                  <span
                    class="block text-sm font-semibold"
                    :class="track.id === selectedAmbientId ? 'text-paper-pine' : 'text-paper-ink'"
                  >
                    {{ track.label }}
                  </span>
                  <span class="block text-xs leading-relaxed text-paper-secondary">
                    {{ track.description }}
                  </span>
                </span>
                <span
                  class="mt-1 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition"
                  :class="track.id === selectedAmbientId
                    ? 'border-paper-pine bg-paper-pine text-white'
                    : 'border-paper-line bg-paper-surface'"
                  aria-hidden="true"
                >
                  <svg v-if="track.id === selectedAmbientId" class="h-3 w-3" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2.2">
                    <path stroke-linecap="round" stroke-linejoin="round" d="M3.5 8.5l3 3 6-6" />
                  </svg>
                </span>
              </button>
            </li>
          </ul>
        </UiCard>

        <UiCard>
          <template #header>
            設定摘要
          </template>
          <dl class="space-y-3 text-sm">
            <div class="flex items-center justify-between gap-4">
              <dt class="text-paper-subtle">節奏</dt>
              <dd class="font-semibold text-paper-ink">{{ selectedIntent.name }}</dd>
            </div>
            <div class="flex items-center justify-between gap-4">
              <dt class="text-paper-subtle">標題</dt>
              <dd class="truncate font-semibold text-paper-ink">{{ previewTitle }}</dd>
            </div>
            <div class="flex items-center justify-between gap-4">
              <dt class="text-paper-subtle">預計時長</dt>
              <dd class="font-semibold text-paper-ink tabular-nums">{{ effectiveMinutes ?? '—' }} 分鐘</dd>
            </div>
            <div class="flex items-center justify-between gap-4">
              <dt class="text-paper-subtle">環境音</dt>
              <dd class="truncate font-semibold text-paper-ink">{{ selectedAmbient?.label ?? '預設' }}</dd>
            </div>
          </dl>

          <template #footer>
            <div class="space-y-2.5">
              <UiButton
                type="button"
                variant="primary"
                class="min-h-[46px] w-full justify-center text-sm"
                :disabled="!canStart"
                @click="handleStart"
              >
                進入專注舞台
              </UiButton>
              <p class="text-center text-xs text-paper-subtle">
                完成後會自動儲存紀錄並產生休息建議。
              </p>
            </div>
          </template>
        </UiCard>
      </div>
    </div>
  </div>
</template>
