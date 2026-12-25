<script setup lang="ts">
import { computed } from 'vue'

type PieSlice = {
  label: string
  value: number
  color?: string
}

const props = defineProps<{
  data: PieSlice[]
}>()

const palette = ['#0F5E4D', '#2D8A76', '#64A899', '#C59B5F', '#7D8F88', '#A3B3AC']

const total = computed(() => props.data.reduce((sum, item) => sum + Math.max(0, item.value), 0))

const slices = computed(() => {
  const totalValue = total.value || 1
  let cursor = 0
  return props.data.map((item, index) => {
    const ratio = Math.max(0, item.value) / totalValue
    const start = cursor
    const end = cursor + ratio
    cursor = end
    return {
      ...item,
      color: item.color ?? palette[index % palette.length],
      start,
      end,
      ratio,
    }
  })
})

const gradient = computed(() => {
  if (!slices.value.length || total.value === 0) {
    return 'radial-gradient(circle at center, #EAF4F0 0%, #E5E7E2 100%)'
  }
  const stops = slices.value.map((slice) => {
    const start = `${(slice.start * 100).toFixed(2)}%`
    const end = `${(slice.end * 100).toFixed(2)}%`
    return `${slice.color} ${start} ${end}`
  })
  return `conic-gradient(${stops.join(', ')})`
})
</script>

<template>
  <div class="paper-card flex flex-col gap-5 p-6">
    <header class="text-sm font-semibold text-paper-ink">時長分布比例</header>
    <div class="flex flex-col items-center gap-6 sm:flex-row">
      <div class="relative h-36 w-36 shrink-0 rounded-full" :style="{ backgroundImage: gradient }">
        <div class="absolute inset-[22%] rounded-full bg-paper-surface" aria-hidden="true" />
      </div>
      <ul class="w-full flex-1 space-y-2.5 text-sm text-paper-secondary">
        <li v-for="slice in slices" :key="slice.label" class="flex items-center gap-3">
          <span class="inline-flex h-2.5 w-2.5 shrink-0 rounded-full" :style="{ backgroundColor: slice.color }" />
          <span class="flex-1 truncate">{{ slice.label }}</span>
          <span class="font-semibold text-paper-ink tabular-nums">{{ (slice.ratio * 100).toFixed(0) }}%</span>
        </li>
        <li v-if="!slices.length || total === 0" class="text-xs text-paper-subtle">尚無資料</li>
      </ul>
    </div>
  </div>
</template>
