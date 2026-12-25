<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'
import PrimaryButton from '@/components/PrimaryButton.vue'
import { postAchievement } from '@/api/posts'
import { useAuth } from '@/stores/useAuth'
import { useSessions } from '@/stores/useSessions'
import { useLoginRedirect } from '@/composables/useLoginRedirect'
import { sessionStatsHelpers } from '@/utils/sessionsStats'

const emit = defineEmits<{ posted: [string] }>()

const auth = useAuth()
const sessions = useSessions()
const { pushLogin } = useLoginRedirect()
const content = ref('')
const busy = ref(false)
const error = ref('')
const selectedSessionId = ref<string>('')

const isAuthed = computed(() => auth.isAuthed)

const sessionOptions = computed(() => {
  return sessions.items
    .slice()
    .map((item) => {
      const finishedAt = sessionStatsHelpers.toMillis(item.finishedAt)
      const finishedLabel = finishedAt ? new Date(finishedAt).toLocaleString() : '尚未完成'
      return {
        id: item.id,
        title: item.title,
        minutes: item.minutesActual || item.minutesPlanned,
        finishedLabel,
      }
    })
})

const hasSessions = computed(() => sessionOptions.value.length > 0)

const selectedSession = computed(() => {
  if (!selectedSessionId.value) return null
  return sessions.items.find((item) => item.id === selectedSessionId.value) ?? null
})

watch(content, () => {
  if (error.value) error.value = ''
})

watch(selectedSessionId, () => {
  if (error.value) error.value = ''
})

watch(sessionOptions, (options) => {
  if (!options.length) {
    selectedSessionId.value = ''
    return
  }
  const exists = options.some((option) => option.id === selectedSessionId.value)
  if (!exists) selectedSessionId.value = options[0]?.id ?? ''
}, { immediate: true })

onMounted(() => {
  if (!sessions.items.length) {
    sessions.listenMine().catch(() => {})
  }
})

async function handleSubmit() {
  if (!isAuthed.value) {
    await pushLogin('share').catch(() => {})
    return
  }
  const text = content.value.trim()
  if (!text) {
    error.value = '請先寫下想分享的想法或內容。'
    return
  }
  busy.value = true
  try {
    const target = selectedSession.value
    const durationSec = target ? Math.max(1, Math.round(target.minutesActual || target.minutesPlanned || 0)) * 60 : undefined
    const finishedAt = target ? sessionStatsHelpers.toMillis(target.finishedAt) ?? undefined : undefined

    const { postId } = await postAchievement({
      contentText: text,
      imageUrl: null,
      durationSec,
      finishedAt,
    })
    content.value = ''
    emit('posted', postId)
  } catch (err: any) {
    error.value = err?.message ?? String(err)
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="paper-card p-5">
    <template v-if="isAuthed">
      <div class="flex items-start justify-between gap-2">
        <div>
          <h2 class="text-base font-semibold text-paper-ink">分享專注腳步</h2>
          <p class="mt-0.5 text-xs text-paper-secondary">挑選一段紀錄，加上一句重點或心情。</p>
        </div>
      </div>

      <div class="mt-4 space-y-3">
        <div v-if="hasSessions" class="max-h-52 space-y-2 overflow-y-auto pr-1">
          <label
            v-for="option in sessionOptions"
            :key="option.id"
            class="flex cursor-pointer items-start gap-2.5 rounded-xl border px-3.5 py-2.5 text-sm transition"
            :class="selectedSessionId === option.id
              ? 'border-paper-pine bg-paper-mist/70'
              : 'border-paper-line bg-paper-soft hover:border-paper-pine/35'"
          >
            <input
              v-model="selectedSessionId"
              type="radio"
              :value="option.id"
              class="mt-1 h-4 w-4 border-paper-line text-paper-pine focus:ring-paper-pine/30"
            />
            <div class="min-w-0 flex-1">
              <p class="truncate font-semibold text-paper-ink">{{ option.title }}</p>
              <p class="text-xs text-paper-subtle tabular-nums">{{ option.minutes }} 分鐘 · {{ option.finishedLabel }}</p>
            </div>
          </label>
        </div>
        <div
          v-else
          class="rounded-xl border border-dashed border-paper-mist-line bg-paper-mist/45 px-4 py-3 text-xs text-paper-secondary"
        >
          尚無可附帶的專注紀錄，仍可直接寫下今天的進度。
        </div>

        <textarea
          v-model="content"
          rows="3"
          placeholder="這段專注完成了什麼？"
          class="field resize-none"
        />
      </div>

      <div class="mt-4 flex items-center justify-between gap-3">
        <p class="text-[11px] text-paper-subtle">會自動帶入時長與完成時間</p>
        <PrimaryButton class="!w-auto px-5" :disabled="busy" label="發布" @click="handleSubmit" />
      </div>
      <p v-if="error" class="mt-2 text-xs text-rose-700">{{ error }}</p>
    </template>

    <div v-else class="flex flex-col items-center gap-3 py-2 text-center">
      <h2 class="text-base font-semibold text-paper-ink">登入後即可分享</h2>
      <p class="max-w-xs text-xs leading-relaxed text-paper-secondary">
        記錄你的專注成果、留下一句鼓勵，與社群夥伴一起保持節奏。
      </p>
      <PrimaryButton label="立即登入" class="!w-auto px-6" @click="() => pushLogin('share').catch(() => {})" />
    </div>
  </div>
</template>
