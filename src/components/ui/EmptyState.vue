<script setup lang="ts">
defineProps<{
  title: string
  description?: string
}>()
</script>

<template>
  <div class="paper-card text-center">
    <div class="space-y-4 px-6 py-10 sm:px-8">
      <div
        v-if="$slots.icon"
        class="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-paper-mist-line bg-paper-mist text-paper-pine"
      >
        <slot name="icon" />
      </div>

      <div class="space-y-1.5">
        <h3 class="text-base font-semibold text-paper-ink">
          {{ title }}
        </h3>
        <p v-if="description" class="mx-auto max-w-sm text-sm text-paper-secondary">
          {{ description }}
        </p>
      </div>

      <div v-if="$slots.action" class="pt-1">
        <slot name="action" />
      </div>
    </div>
  </div>
</template>
