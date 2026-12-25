import { defineStore } from 'pinia'
import { ref } from 'vue'

export const useUiStage = defineStore('uiStage', () => {
  const timerRunning = ref(false)
  const zenMode = ref(false)

  function setTimerRunning(running: boolean) {
    timerRunning.value = running
    if (!running) {
      zenMode.value = false
    }
  }

  function setZenMode(enabled: boolean) {
    zenMode.value = enabled && timerRunning.value
  }

  function toggleZenMode() {
    if (!timerRunning.value) return
    zenMode.value = !zenMode.value
  }

  function reset() {
    timerRunning.value = false
    zenMode.value = false
  }

  return {
    timerRunning,
    zenMode,
    setTimerRunning,
    setZenMode,
    toggleZenMode,
    reset,
  }
})
