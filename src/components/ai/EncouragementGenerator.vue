<template>
  <section class="paper-card flex flex-col gap-4 p-5 text-left">
    <header class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <h3 class="text-base font-semibold text-paper-ink">專注鼓勵</h3>
        <p class="text-xs text-paper-subtle">每次專注結束後，留一句話給自己。</p>
      </div>
      <button
        type="button"
        class="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium text-paper-pine transition hover:bg-paper-mist"
        @click="toggleHistory"
      >
        {{ showHistory ? '收合歷史' : '檢視歷史' }} ({{ historyCount }})
      </button>
    </header>

    <div class="rounded-xl border border-paper-mist-line bg-paper-mist/70 p-4">
      <div v-if="store.encouragementLoading" class="flex items-center gap-2 text-sm text-paper-pine">
        <span class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-paper-pine/40 border-t-transparent" />
        生成鼓勵中…
      </div>
      <div v-else-if="latest" class="space-y-2">
        <p class="whitespace-pre-line text-sm font-medium leading-relaxed text-paper-ink">{{ displayText(latest) }}</p>
        <p class="break-words text-xs text-paper-pine/90">
          {{ latest.model === 'flownest-preset' ? 'AI 暫時無法使用，已顯示內建鼓勵語。' : 'AI 產生' }}
        </p>
      </div>
      <div v-else class="text-sm text-paper-secondary">
        專注完成後，這裡會出現一段加油話。
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-3">
      <button
        type="button"
        class="inline-flex min-h-[38px] items-center justify-center rounded-full bg-paper-pine px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-paper-pine-hover disabled:cursor-not-allowed disabled:opacity-50"
        :disabled="!store.hasSessionContext || store.encouragementLoading"
        @click="regenerate"
      >
        重新生成
      </button>
      <p class="text-xs text-paper-subtle">依最近專注資料調整語氣。</p>
    </div>

    <p v-if="store.encouragementError" class="text-xs text-rose-700">{{ store.encouragementError }}</p>

    <ul v-if="showHistory && history.length" class="space-y-2 text-xs text-paper-secondary">
      <li
        v-for="entry in history"
        :key="entry.id"
        class="rounded-xl border border-paper-line bg-paper-soft p-3"
      >
        <p class="whitespace-pre-line font-medium text-paper-ink">{{ displayText(entry) }}</p>
        <p class="mt-1 text-[11px] text-paper-subtle tabular-nums">
          {{ formatDate(entry.createdAt) }} · {{ entry.model === 'flownest-preset' ? '內建鼓勵語' : 'AI 產生' }}
        </p>
      </li>
    </ul>
    <p v-else-if="showHistory" class="text-xs text-paper-subtle">目前還沒有歷史紀錄。</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useAiCoach, type EncouragementEntry } from '@/stores/useAiCoach'

const store = useAiCoach()
store.init()

const showHistory = ref(false)
const latest = computed(() => store.latestEncouragement)
const history = computed(() => store.encouragementHistory.slice(1, 6))
const historyCount = computed(() => store.encouragementHistory.length)

function formatDate(value: string) {
  try { return new Date(value).toLocaleString() } catch { return value }
}

function displayText(entry: EncouragementEntry) {
  if (entry.locale === 'zh' && entry.translatedText) return entry.translatedText
  return entry.englishText
}

function toggleHistory() {
  showHistory.value = !showHistory.value
}

async function regenerate() {
  if (!store.hasSessionContext || store.encouragementLoading) return
  try { await store.regenerateEncouragement() } catch {}
}
</script>
