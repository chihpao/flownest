<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import NumberCard from '@/components/stats/NumberCard.vue'
import PieChart from '@/components/stats/PieChart.vue'
import TrendChart from '@/components/stats/TrendChart.vue'
import { useSessions } from '@/stores/useSessions'
import {
  sumMinutes,
  countByDuration,
  groupByDay,
  groupByWeek,
  formatters,
  sessionStatsHelpers,
} from '@/utils/sessionsStats'

type ViewMode = 'dashboard' | 'list'

const sessions = useSessions()
const viewMode = ref<ViewMode>('dashboard')

onMounted(() => {
  sessions.listenMine().catch(() => {})
})

const totalSessions = computed(() => sessions.items.length)
const totalMinutes = computed(() => sumMinutes(sessions.items))
const totalMinutesLabel = computed(() => formatters.minutesToHoursLabel(totalMinutes.value))
const averageMinutes = computed(() => (totalSessions.value ? Math.round(totalMinutes.value / totalSessions.value) : 0))

const durationSlices = computed(() => countByDuration(sessions.items).map((entry) => ({
  label: `${entry.minutes} 分鐘`,
  value: entry.count,
})))

const lastSevenDays = computed(() => groupByDay(sessions.items)
  .slice(-7)
  .map((entry) => ({
    label: formatters.dayLabel(entry.date),
    value: entry.minutes,
  })))

const recentWeeks = computed(() => groupByWeek(sessions.items)
  .slice(-6)
  .map((entry) => ({
    label: formatters.weekLabel(entry.week),
    value: entry.minutes,
  })))

const latestDescription = computed(() => {
  const latest = sessions.latestSession
  if (!latest) return '最近尚未有專注紀錄'
  const millis = sessionStatsHelpers.toMillis(latest.finishedAt)
  if (!millis) return '最近尚未有專注紀錄'
  return `最近一筆完成於 ${new Date(millis).toLocaleString()}`
})

const listSessions = computed(() => sessions.items.map((item) => {
  const finishedAt = sessionStatsHelpers.toMillis(item.finishedAt)
  return {
    id: item.id,
    title: item.title,
    minutesPlanned: item.minutesPlanned,
    minutesActual: item.minutesActual,
    finishedLabel: finishedAt ? new Date(finishedAt).toLocaleString() : '時間未知',
    source: item.source,
  }
}))

const hasSessions = computed(() => totalSessions.value > 0)

function setView(mode: ViewMode) {
  viewMode.value = mode
}
</script>

<template>
  <div class="space-y-8 animate-fade-up">
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="space-y-1.5">
        <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-paper-pine">Focus Records</p>
        <h1 class="text-2xl font-semibold tracking-tight text-paper-ink sm:text-3xl">完成紀錄</h1>
        <p class="text-sm text-paper-secondary">{{ latestDescription }}</p>
      </div>

      <div v-if="hasSessions" class="chip-toggle self-start sm:self-auto" role="tablist" aria-label="檢視模式">
        <button
          type="button"
          role="tab"
          :aria-selected="viewMode === 'dashboard'"
          class="min-h-[36px] rounded-full px-4 py-1.5 text-sm font-medium transition"
          :class="viewMode === 'dashboard' ? 'bg-paper-pine text-white shadow-sm' : 'text-paper-secondary hover:text-paper-ink'"
          @click="setView('dashboard')"
        >
          儀表板
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="viewMode === 'list'"
          class="min-h-[36px] rounded-full px-4 py-1.5 text-sm font-medium transition"
          :class="viewMode === 'list' ? 'bg-paper-pine text-white shadow-sm' : 'text-paper-secondary hover:text-paper-ink'"
          @click="setView('list')"
        >
          條列
        </button>
      </div>
    </header>

    <div v-if="!hasSessions" class="paper-card flex flex-col items-center gap-4 px-6 py-16 text-center">
      <div class="flex h-12 w-12 items-center justify-center rounded-full border border-paper-mist-line bg-paper-mist text-paper-pine">
        <svg class="h-5 w-5" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.8">
          <circle cx="10" cy="10" r="7" />
          <path stroke-linecap="round" d="M10 6v4l2.5 2" />
        </svg>
      </div>
      <div class="space-y-1.5">
        <h2 class="text-base font-semibold text-paper-ink">尚未建立任何專注紀錄</h2>
        <p class="max-w-sm text-sm text-paper-secondary">完成第一段專注後，累積時數與趨勢圖表會自動呈現在這裡。</p>
      </div>
      <RouterLink
        to="/setup"
        class="inline-flex min-h-[44px] items-center justify-center rounded-full bg-paper-pine px-6 py-2 text-sm font-semibold text-white transition hover:bg-paper-pine-hover"
      >
        開始第一段專注
      </RouterLink>
    </div>

    <template v-else>
      <div v-if="viewMode === 'dashboard'" class="space-y-6">
        <div class="grid gap-4 md:grid-cols-3">
          <NumberCard label="完成次數" :value="`${totalSessions}`" description="每一段都在累積節奏" />
          <NumberCard label="累積專注時數" :value="totalMinutesLabel" :description="`共 ${totalMinutes} 分鐘`" />
          <NumberCard label="平均每次專注" :value="`${averageMinutes} 分鐘`" description="穩穩前進，不求勉強" />
        </div>

        <div class="grid gap-6 lg:grid-cols-2">
          <PieChart :data="durationSlices" />
          <TrendChart title="最近 6 週總專注時數（分鐘）" :points="recentWeeks" />
        </div>

        <section class="paper-card p-6">
          <h2 class="text-sm font-semibold text-paper-ink">最近 7 天專注分布</h2>
          <div v-if="lastSevenDays.length" class="mt-4 grid gap-2.5 sm:grid-cols-2">
            <div
              v-for="day in lastSevenDays"
              :key="day.label"
              class="flex items-center justify-between rounded-xl border border-paper-line bg-paper-soft px-4 py-3 text-sm"
            >
              <span class="text-paper-secondary tabular-nums">{{ day.label }}</span>
              <span class="font-semibold text-paper-pine tabular-nums">{{ Math.round(day.value) }} 分鐘</span>
            </div>
          </div>
          <p v-else class="mt-3 text-xs text-paper-subtle">最近七天沒有專注紀錄。</p>
        </section>
      </div>

      <ul v-else class="space-y-3">
        <li
          v-for="session in listSessions"
          :key="session.id"
          class="paper-card p-5 transition hover:border-paper-pine/35"
        >
          <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div class="min-w-0 space-y-1">
              <h2 class="truncate text-base font-semibold text-paper-ink">{{ session.title }}</h2>
              <p class="text-xs text-paper-subtle tabular-nums">完成於 {{ session.finishedLabel }}</p>
            </div>
            <div class="flex flex-wrap gap-2 text-xs font-medium">
              <span class="rounded-full border border-paper-mist-line bg-paper-mist px-3 py-1 text-paper-pine tabular-nums">
                實際 {{ session.minutesActual }} 分鐘
              </span>
              <span class="rounded-full border border-paper-line bg-paper-soft px-3 py-1 text-paper-secondary tabular-nums">
                計畫 {{ session.minutesPlanned }} 分鐘
              </span>
              <span class="rounded-full border border-paper-line bg-paper-soft px-3 py-1 text-paper-subtle">
                {{ session.source === 'guest' ? '本機暫存' : '雲端同步' }}
              </span>
            </div>
          </div>
        </li>
      </ul>
    </template>
  </div>
</template>
