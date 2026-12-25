<script setup lang="ts">
import { computed } from 'vue'
import type { RouteLocationRaw } from 'vue-router'

type ClickEvent = {
  (e: 'click', event: MouseEvent): void
}

const props = defineProps<{ label: string; to?: RouteLocationRaw; disabled?: boolean }>()
const emit = defineEmits<ClickEvent>()
const isLink = computed(() => !!props.to && !props.disabled)

const handleClick = (event: MouseEvent) => {
  if (props.disabled) {
    event.preventDefault()
    event.stopPropagation()
    return
  }
  emit('click', event)
}
</script>

<template>
  <component
    :is="isLink ? 'router-link' : 'button'"
    :to="isLink ? props.to : undefined"
    :type="isLink ? undefined : 'button'"
    :disabled="isLink ? undefined : props.disabled"
    :aria-disabled="isLink && props.disabled ? 'true' : undefined"
    class="inline-flex min-h-[42px] w-full items-center justify-center rounded-full bg-paper-pine px-5 py-2.5 text-center text-sm font-semibold text-white shadow-sm transition
           enabled:hover:bg-paper-pine-hover enabled:active:scale-[0.985]
           disabled:cursor-not-allowed disabled:opacity-50"
    @click="handleClick"
  >
    {{ props.label }}
  </component>
</template>
