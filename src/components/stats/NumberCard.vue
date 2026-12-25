<script setup lang="ts">
defineProps<{
  label: string
  value: string
  description?: string
}>()
</script>

<template>
  <div class="paper-card p-5 sm:p-6">
    <p class="text-[11px] font-semibold uppercase tracking-[0.18em] text-paper-pine">{{ label }}</p>
    <p class="mt-2.5 text-3xl font-semibold tracking-tight text-paper-ink tabular-nums">{{ value }}</p>
    <p v-if="description" class="mt-1.5 text-xs text-paper-subtle">{{ description }}</p>
  </div>
</template>
