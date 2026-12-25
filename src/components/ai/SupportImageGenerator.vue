<template>
  <section class="paper-card flex flex-col gap-4 p-5 text-left">
    <header class="flex items-start justify-between gap-3">
      <div class="min-w-0">
        <h3 class="text-base font-semibold text-paper-ink">專注靈感圖</h3>
        <p class="text-xs text-paper-subtle">為這一輪專注留一張圖。</p>
      </div>
      <button
        type="button"
        class="shrink-0 whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium text-paper-pine transition hover:bg-paper-mist"
        @click="toggleHistory"
      >
        {{ showHistory ? '收合歷史' : '檢視歷史' }} ({{ historyCount }})
      </button>
    </header>

    <figure class="space-y-2">
      <div class="flex min-h-[172px] items-center justify-center overflow-hidden rounded-xl border border-paper-line bg-paper-soft">
        <template v-if="store.imageLoading">
          <div class="flex items-center gap-2 text-sm text-paper-pine">
            <span class="h-3.5 w-3.5 animate-spin rounded-full border-2 border-paper-pine/40 border-t-transparent" />
            生成圖像中…
          </div>
        </template>
        <template v-else-if="latest">
          <img
            :src="latest.imageBase64"
            :alt="latest.model === 'flownest-preset' ? '靜謐日出插畫' : 'AI 產生的靈感插畫'"
            class="h-auto w-full object-cover"
          />
        </template>
        <template v-else>
          <p class="px-4 text-center text-sm text-paper-subtle">完成專注後，這裡會出現一張專屬靈感圖。</p>
        </template>
      </div>
      <figcaption v-if="latest && !store.imageLoading" class="text-xs text-paper-subtle">
        {{ latest.model === 'flownest-preset' ? '內建插畫，非 AI 產生。' : 'AI 產生' }}
      </figcaption>
    </figure>

    <div class="flex flex-wrap items-center gap-3">
      <button
        type="button"
        class="inline-flex min-h-[38px] items-center justify-center rounded-full border border-paper-mist-line bg-paper-mist px-4 py-1.5 text-xs font-semibold text-paper-pine transition hover:bg-paper-pine hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
        :disabled="!store.hasSessionContext || store.imageLoading"
        @click="regenerate"
      >
        產生 AI 插畫
      </button>
      <p class="text-xs text-paper-subtle">按下才會請求生成；任務標題與筆記不會傳送給 AI。</p>
    </div>

    <p v-if="store.imageError" class="text-xs text-rose-700">{{ store.imageError }}</p>

    <div v-if="showHistory && history.length" class="grid grid-cols-2 gap-3 sm:grid-cols-3">
      <figure v-for="entry in history" :key="entry.id" class="space-y-1">
        <div class="overflow-hidden rounded-xl border border-paper-line bg-paper-soft">
          <img
            :src="entry.imageBase64"
            :alt="`${entry.model === 'flownest-preset' ? '內建插畫' : 'AI 圖像'} ${formatDate(entry.createdAt)}`"
            class="h-24 w-full object-cover"
          />
        </div>
        <p class="truncate text-[11px] text-paper-subtle">
          {{ entry.model === 'flownest-preset' ? '內建插畫' : 'AI 產生' }}
        </p>
      </figure>
    </div>
    <p v-else-if="showHistory" class="text-xs text-paper-subtle">目前還沒有歷史紀錄。</p>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useAiCoach } from '@/stores/useAiCoach'

const store = useAiCoach()
store.init()

const showHistory = ref(false)
const latest = computed(() => store.latestImage)
const history = computed(() => store.supportImageHistory.slice(1, 6))
const historyCount = computed(() => store.supportImageHistory.length)

function formatDate(value: string) {
  try { return new Date(value).toLocaleString() } catch { return value }
}

function toggleHistory() {
  showHistory.value = !showHistory.value
}

async function regenerate() {
  if (!store.hasSessionContext || store.imageLoading) return
  try { await store.regenerateSupportImage() } catch {}
}
</script>
