<script setup lang="ts">
import Button from './Button.vue'
import { useToast } from '@/composables/useToast'
import type { ToastMessage } from '@/composables/useToast'

const { toasts, toast } = useToast()

function iconPath(type: string) {
  switch (type) {
    case 'success':
      return 'M5 11l3 3 7-7'
    case 'error':
      return 'M6 6l8 8M14 6l-8 8'
    default:
      return 'M12 18h.01M12 10a4 4 0 00-4 4v1h8v-1a4 4 0 00-4-4z'
  }
}

function runAction(item: ToastMessage) {
  item.action?.handler?.()
  toast.dismiss(item.id)
}
</script>

<template>
  <div class="pointer-events-none fixed inset-x-0 top-5 z-[1100] flex justify-center px-4 sm:top-6">
    <TransitionGroup name="toast-slide" tag="div" class="flex w-full max-w-sm flex-col gap-2.5">
      <article
        v-for="item in toasts"
        :key="item.id"
        class="pointer-events-auto overflow-hidden rounded-2xl border border-paper-line bg-paper-surface/95 p-3.5 shadow-float backdrop-blur"
      >
        <div class="flex items-start gap-3">
          <div
            class="grid h-8 w-8 shrink-0 place-content-center rounded-full text-white"
            :class="{
              'bg-paper-pine': item.type === 'success',
              'bg-sky-700': item.type === 'info',
              'bg-rose-700': item.type === 'error',
            }"
          >
            <svg class="h-4 w-4" fill="none" stroke="currentColor" stroke-width="2" viewBox="0 0 20 20">
              <path stroke-linecap="round" stroke-linejoin="round" :d="iconPath(item.type)" />
            </svg>
          </div>
          <div class="min-w-0 flex-1 space-y-1">
            <h3 class="text-sm font-semibold text-paper-ink">
              {{ item.title }}
            </h3>
            <p v-if="item.description" class="text-xs leading-relaxed text-paper-secondary">
              {{ item.description }}
            </p>
            <div v-if="item.action" class="pt-1.5">
              <Button variant="ghost" class="min-h-[32px] px-3 py-1 text-xs" @click="runAction(item)">
                {{ item.action.label }}
              </Button>
            </div>
          </div>
          <button
            type="button"
            class="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-paper-subtle transition hover:bg-paper-muted hover:text-paper-ink"
            aria-label="關閉通知"
            @click="toast.dismiss(item.id)"
          >
            <svg class="h-3.5 w-3.5" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8">
              <path stroke-linecap="round" d="M4 4l8 8M12 4L4 12" />
            </svg>
          </button>
        </div>
      </article>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toast-slide-enter-active,
.toast-slide-leave-active {
  transition: all 0.2s ease;
}

.toast-slide-enter-from {
  opacity: 0;
  transform: translateY(-8px) scale(0.97);
}

.toast-slide-leave-to {
  opacity: 0;
  transform: translateY(-6px) scale(0.97);
}

.toast-slide-move {
  transition: transform 0.2s ease;
}
</style>
