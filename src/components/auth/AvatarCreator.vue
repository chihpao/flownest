<template>
  <transition name="avatar-overlay">
    <div v-if="open" class="avatar-overlay" @keydown.esc="handleSkip">
      <section class="avatar-panel" role="dialog" aria-modal="true" aria-labelledby="flow-avatar-title">
        <header class="space-y-1">
          <p class="text-xs font-semibold uppercase tracking-[0.22em] text-emerald-700">AI 頭像工作室</p>
          <h2 id="flow-avatar-title" class="text-xl font-semibold text-slate-800">搭配出你的專注夥伴</h2>
          <p class="text-sm text-slate-600">選角色、風格與配色。按下生成才會送這三個選項給 AI；不會送出帳號或其他資料。預覽不會自動設為頭像。</p>
        </header>

        <form class="space-y-4" @submit.prevent="handleGenerate">
          <div class="grid gap-3 sm:grid-cols-3">
            <label class="grid gap-1 text-sm font-medium text-slate-700">
              角色
              <select v-model="choices.character" class="min-w-0 rounded-xl border-slate-200 bg-white px-3 text-sm" :disabled="busy">
                <option v-for="item in AVATAR_CHARACTERS" :key="item.id" :value="item.id">{{ item.label }}</option>
              </select>
            </label>
            <label class="grid gap-1 text-sm font-medium text-slate-700">
              風格
              <select v-model="choices.style" class="min-w-0 rounded-xl border-slate-200 bg-white px-3 text-sm" :disabled="busy">
                <option v-for="item in AVATAR_STYLES" :key="item.id" :value="item.id">{{ item.label }}</option>
              </select>
            </label>
            <label class="grid gap-1 text-sm font-medium text-slate-700">
              配色
              <select v-model="choices.palette" class="min-w-0 rounded-xl border-slate-200 bg-white px-3 text-sm" :disabled="busy">
                <option v-for="item in AVATAR_PALETTES" :key="item.id" :value="item.id">{{ item.label }}</option>
              </select>
            </label>
          </div>
          <div class="flex flex-wrap gap-2">
            <button type="submit" class="rounded-full bg-emerald-700 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50" :disabled="busy">
              {{ generating ? '正在處理…' : '產生 AI 頭像' }}
            </button>
            <button type="button" class="rounded-full border border-emerald-300 px-5 py-2 text-sm text-emerald-800 disabled:opacity-50" :disabled="busy" @click="handlePreset">
              預覽內建頭像
            </button>
          </div>
        </form>
        <p v-if="error" role="status" class="text-sm text-rose-700">{{ error }}</p>

        <figure v-if="imageData" class="flex flex-wrap items-center gap-4 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4">
          <img :src="imageData" :alt="fromAI ? 'AI 頭像預覽' : '內建頭像預覽'" class="h-28 w-28 rounded-full object-cover" />
          <figcaption class="space-y-2 text-sm text-emerald-800">
            <p>{{ fromAI ? 'AI 產生' : '內建頭像，非 AI 產生' }} · 192 × 192 JPEG</p>
            <button type="button" class="rounded-full bg-emerald-700 px-5 py-2 text-sm font-semibold text-white disabled:opacity-50" :disabled="busy" @click="handleSave">
              {{ saving ? '正在儲存…' : '設為頭像' }}
            </button>
          </figcaption>
        </figure>
        <button type="button" class="rounded-full border border-slate-300 px-5 py-2 text-sm text-slate-700 disabled:opacity-50" :disabled="saving" @click="handleSkip">
          之後再說
        </button>
      </section>
    </div>
  </transition>
</template>

<script setup lang="ts">
import { computed, reactive, watch, ref } from 'vue'
import { generateAvatar } from '@/api/avatar'
import { useAuth } from '@/stores/useAuth'
import { AVATAR_CHARACTERS, AVATAR_STYLES, AVATAR_PALETTES, builtInAvatar, compressAvatar, type AvatarChoices } from '@/config/avatar'

const props = defineProps<{ open: boolean }>()
const emit = defineEmits<{
  (e: 'skip'): void
  (e: 'saved', data: string): void
}>()
const auth = useAuth()
const choices = reactive<AvatarChoices>({ character:'cat', style:'ink', palette:'moss' })
const generating = ref(false)
const saving = ref(false)
const error = ref('')
const imageData = ref<string | null>(null)
const fromAI = ref(false)
const busy = computed(() => generating.value || saving.value)
let requestVersion = 0

watch(() => props.open, (open) => {
  if (!open) {
    requestVersion++
    error.value = ''
    imageData.value = null
    generating.value = false
  }
})
watch(choices, () => { imageData.value = null; error.value = '' })

async function createPreview(ai: boolean) {
  if (busy.value) return
  const version = ++requestVersion
  generating.value = true
  error.value = ''
  try {
    if (ai && !auth.user) throw new Error('請先登入再產生 AI 頭像。')
    const current = { ...choices }
    const source = ai ? await generateAvatar(current, await auth.user!.getIdToken()) : builtInAvatar(current)
    const preview = await compressAvatar(source)
    if (requestVersion !== version) return
    imageData.value = preview
    fromAI.value = ai
  } catch (e: unknown) {
    if (requestVersion === version) error.value = e instanceof Error ? e.message : '暫時無法建立頭像。'
  } finally {
    if (requestVersion === version) generating.value = false
  }
}

function handleGenerate() { return createPreview(true) }
function handlePreset() { return createPreview(false) }

async function handleSave() {
  if (!imageData.value || busy.value) return
  saving.value = true
  error.value = ''
  const selected = imageData.value
  try {
    await auth.updateAvatar(selected)
    emit('saved', selected)
  } catch {
    error.value = '頭像未儲存，請稍後再試。'
  } finally { saving.value = false }
}
function handleSkip() { if (!saving.value) emit('skip') }
</script>

<style scoped>
.avatar-overlay-enter-active,
.avatar-overlay-leave-active {
  transition: opacity 0.25s ease;
}

.avatar-overlay-enter-from,
.avatar-overlay-leave-to {
  opacity: 0;
}

.avatar-overlay {
  position: fixed;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 1.5rem;
  background: rgba(15, 23, 42, 0.28);
  backdrop-filter: blur(8px);
  z-index: 40;
}

.avatar-panel {
  width: min(720px, 100%);
  max-height: calc(100vh - 3rem);
  overflow-y: auto;
  border-radius: 1.5rem;
  background: linear-gradient(160deg, rgba(240, 253, 250, 0.96), rgba(236, 254, 255, 0.9));
  padding: 2rem;
  box-shadow: 0 35px 65px -25px rgba(16, 185, 129, 0.3);
  border: 1px solid rgba(16, 185, 129, 0.18);
}
</style>
