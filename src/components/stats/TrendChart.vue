<script setup lang="ts">
import { computed } from 'vue'

type TrendPoint = {
  label: string
  value: number
}

const props = defineProps<{
  title?: string
  points: TrendPoint[]
}>()

const maxValue = computed(() => {
  const values = props.points.map((p) => Math.max(0, p.value))
  return values.length ? Math.max(...values) : 0
})

const normalized = computed(() => {
  const max = maxValue.value || 1
  return props.points.map((item) => ({
    ...item,
    percent: Math.round((Math.max(0, item.value) / max) * 100),
  }))
})
</script>

<template>
  <div class="paper-card p-6">
    <header v-if="title" class="mb-5 text-sm font-semibold text-paper-ink">{{ title }}</header>
    <div v-if="normalized.length" class="flex items-end gap-3">
      <div
        v-for="point in normalized"
        :key="point.label"
        class="flex-1 text-center text-xs text-paper-subtle"
      >
        <div class="mx-auto flex h-32 w-6 items-end overflow-hidden rounded-full bg-paper-muted">
          <div
            class="w-full rounded-full bg-paper-pine transition-all duration-300"
            :style="{ height: `${Math.max(point.percent, 6)}%` }"
          />
        </div>
        <p class="mt-2 font-semibold text-paper-ink tabular-nums">{{ Math.round(point.value) }}</p>
        <p class="tabular-nums">{{ point.label }}</p>
      </div>
    </div>
    <p v-else class="text-xs text-paper-subtle">尚無趨勢資料</p>
  </div>
</template>
