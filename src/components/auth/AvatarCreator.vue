<template>
  <Teleport to="body">
    <transition name="avatar-overlay">
      <div v-if="open" class="avatar-overlay" @keydown.esc="handleSkip">
        <section class="avatar-panel space-y-5" role="dialog" aria-modal="true" aria-labelledby="flow-avatar-title">
          <header class="space-y-1.5">
            <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-paper-pine">AI Avatar Studio</p>
            <h2 id="flow-avatar-title" class="text-xl font-semibold text-paper-ink">搭配出你的專注夥伴</h2>
            <p class="text-sm text-paper-secondary">
              選角色、風格與配色。按下生成才會送出這三個選項給 AI，預覽不會自動設為頭像。
            </p>
          </header>

          <form class="space-y-4" @submit.prevent="handleGenerate">
            <div class="space-y-3">
              <fieldset class="space-y-1.5">
                <legend class="text-xs font-semibold text-paper-ink">角色</legend>
                <div class="grid grid-cols-3 gap-2">
                  <button
                    v-for="item in AVATAR_CHARACTERS"
                    :key="item.id"
                    type="button"
                    :disabled="busy"
                    :aria-pressed="choices.character === item.id"
                    class="min-h-[42px] rounded-xl border px-2 py-2 text-sm font-medium transition disabled:opacity-50"
                    :class="choices.character === item.id
                      ? 'border-paper-pine bg-paper-mist text-paper-pine ring-1 ring-inset ring-paper-pine/20'
                      : 'border-paper-line bg-paper-surface text-paper-secondary hover:border-paper-pine/35 hover:text-paper-ink'"
                    @click="choices.character = item.id"
                  >
                    {{ item.label }}
                  </button>
                </div>
              </fieldset>

              <fieldset class="space-y-1.5">
                <legend class="text-xs font-semibold text-paper-ink">風格</legend>
                <div class="grid grid-cols-3 gap-2">
                  <button
                    v-for="item in AVATAR_STYLES"
                    :key="item.id"
                    type="button"
                    :disabled="busy"
                    :aria-pressed="choices.style === item.id"
                    class="min-h-[42px] rounded-xl border px-2 py-2 text-sm font-medium transition disabled:opacity-50"
                    :class="choices.style === item.id
                      ? 'border-paper-pine bg-paper-mist text-paper-pine ring-1 ring-inset ring-paper-pine/20'
                      : 'border-paper-line bg-paper-surface text-paper-secondary hover:border-paper-pine/35 hover:text-paper-ink'"
                    @click="choices.style = item.id"
                  >
                    {{ item.label }}
                  </button>
                </div>
              </fieldset>

              <fieldset class="space-y-1.5">
                <legend class="text-xs font-semibold text-paper-ink">配色</legend>
                <div class="grid grid-cols-3 gap-2">
                  <button
                    v-for="item in AVATAR_PALETTES"
                    :key="item.id"
                    type="button"
                    :disabled="busy"
                    :aria-pressed="choices.palette === item.id"
                    class="min-h-[42px] rounded-xl border px-2 py-2 text-sm font-medium transition disabled:opacity-50"
                    :class="choices.palette === item.id
                      ? 'border-paper-pine bg-paper-mist text-paper-pine ring-1 ring-inset ring-paper-pine/20'
                      : 'border-paper-line bg-paper-surface text-paper-secondary hover:border-paper-pine/35 hover:text-paper-ink'"
                    @click="choices.palette = item.id"
                  >
                    {{ item.label }}
                  </button>
                </div>
              </fieldset>
            </div>
            <div class="flex flex-wrap gap-2.5">
              <button
                type="submit"
                class="inline-flex min-h-[42px] items-center justify-center rounded-full bg-paper-pine px-5 py-2 text-sm font-semibold text-white transition hover:bg-paper-pine-hover disabled:opacity-50"
                :disabled="busy"
              >
                {{ generating ? '正在處理…' : '產生 AI 頭像' }}
              </button>
              <button
                type="button"
                class="inline-flex min-h-[42px] items-center justify-center rounded-full border border-paper-mist-line bg-paper-mist px-5 py-2 text-sm font-semibold text-paper-pine transition hover:bg-paper-mist/70 disabled:opacity-50"
                :disabled="busy"
                @click="handlePreset"
              >
                預覽內建頭像
              </button>
            </div>
          </form>

          <p v-if="error" role="status" class="text-sm text-rose-700">{{ error }}</p>

          <figure v-if="imageData" class="flex flex-wrap items-center gap-4 rounded-xl border border-paper-mist-line bg-paper-mist/70 p-4">
            <img :src="imageData" :alt="fromAI ? 'AI 頭像預覽' : '內建頭像預覽'" class="h-24 w-24 rounded-full border border-paper-line object-cover" />
            <figcaption class="space-y-2 text-sm text-paper-ink">
              <p class="text-xs text-paper-secondary">{{ fromAI ? 'AI 產生' : '內建頭像，非 AI 產生' }} · 192 × 192 JPEG</p>
              <button
                type="button"
                class="inline-flex min-h-[40px] items-center justify-center rounded-full bg-paper-pine px-5 py-1.5 text-sm font-semibold text-white transition hover:bg-paper-pine-hover disabled:opacity-50"
                :disabled="busy"
                @click="handleSave"
              >
                {{ saving ? '正在儲存…' : '設為頭像' }}
              </button>
            </figcaption>
          </figure>

          <div class="flex justify-end border-t border-paper-line pt-4">
            <button
              type="button"
              class="inline-flex min-h-[40px] items-center justify-center rounded-full border border-paper-line bg-paper-surface px-5 py-1.5 text-sm font-medium text-paper-secondary transition hover:bg-paper-muted hover:text-paper-ink disabled:opacity-50"
              :disabled="saving"
              @click="handleSkip"
            >
              之後再說
            </button>
          </div>
        </section>
      </div>
    </transition>
  </Teleport>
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
const choices = reactive<AvatarChoices>({ character: 'cat', style: 'ink', palette: 'moss' })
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
  transition: opacity 0.2s ease;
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
  padding: 1.25rem;
  background: rgba(7, 17, 14, 0.45);
  backdrop-filter: blur(6px);
  z-index: 1000;
}

.avatar-panel {
  width: min(640px, 100%);
  max-height: calc(100vh - 2.5rem);
  overflow-y: auto;
  border-radius: 1.25rem;
  background: #ffffff;
  padding: 1.75rem;
  box-shadow: 0 18px 42px -18px rgba(7, 17, 14, 0.28);
  border: 1px solid #e5e7e2;
}
</style>
