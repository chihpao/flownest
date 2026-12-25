<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useSessions } from '@/stores/useSessions'

const sessions = useSessions()
const autoHideHandle = ref<number | null>(null)

const isVisible = computed(() => sessions.hasSyncNotice)
const message = computed(() => `已同步 ${sessions.syncNotice.count} 筆專注紀錄到雲端`)

function clearTimer() {
  if (autoHideHandle.value !== null) {
    window.clearTimeout(autoHideHandle.value)
    autoHideHandle.value = null
  }
}

function queueAutoHide() {
  clearTimer()
  autoHideHandle.value = window.setTimeout(() => {
    sessions.dismissSyncNotice()
  }, 6000)
}

watch(isVisible, (visible) => {
  if (visible) queueAutoHide()
  else clearTimer()
})

onBeforeUnmount(() => {
  clearTimer()
})

function dismiss() {
  sessions.dismissSyncNotice()
}
</script>

<template>
  <transition name="sync-banner-fade">
    <div v-if="isVisible" class="pointer-events-none fixed inset-x-0 top-4 z-[999] flex justify-center px-4 sm:top-5">
      <div class="pointer-events-auto flex items-center gap-3 rounded-full border border-paper-mist-line bg-paper-surface/95 px-4 py-2 text-xs font-medium text-paper-pine shadow-float backdrop-blur sm:text-sm">
        <span>{{ message }}</span>
        <button
          type="button"
          class="rounded-full bg-paper-pine px-3 py-1 text-xs font-semibold text-white transition hover:bg-paper-pine-hover"
          @click="dismiss"
        >
          知道了
        </button>
      </div>
    </div>
  </transition>
</template>

<style scoped>
.sync-banner-fade-enter-active,
.sync-banner-fade-leave-active {
  transition: opacity 0.2s ease, transform 0.2s ease;
}

.sync-banner-fade-enter-from,
.sync-banner-fade-leave-to {
  opacity: 0;
  transform: translateY(-6px);
}
</style>
