<script setup lang="ts">
import { computed } from 'vue'
import type { ChatSharePayload } from '@/api/chat'

const props = defineProps<{ share: ChatSharePayload; variant?: 'incoming' | 'outgoing' }>()

const previewImage = computed(() => props.share.imageUrl || props.share.thumbnailUrl || '')

const hostLabel = computed(() => {
  const fallback = (props.share.siteName || '').trim()
  if (fallback) return fallback
  try {
    const parsed = new URL(props.share.url)
    return parsed.hostname.replace(/^www\./, '')
  } catch {
    return props.share.url
  }
})

const containerClass = computed(() => props.variant === 'outgoing'
  ? 'border-paper-pine/60 bg-paper-pine-hover text-white hover:bg-paper-pine'
  : 'border-paper-line bg-paper-surface text-paper-ink hover:border-paper-pine/40'
)

const titleClass = computed(() => props.variant === 'outgoing' ? 'text-white' : 'text-paper-ink')
const descriptionClass = computed(() => props.variant === 'outgoing' ? 'text-white/80' : 'text-paper-secondary')
const metaClass = computed(() => props.variant === 'outgoing' ? 'text-emerald-200' : 'text-paper-pine')
</script>

<template>
  <a
    :href="share.url"
    target="_blank"
    rel="noopener noreferrer"
    class="block overflow-hidden rounded-xl border transition"
    :class="containerClass"
  >
    <div v-if="previewImage" class="h-36 w-full overflow-hidden border-b border-current/10 bg-black/5">
      <img :src="previewImage" alt="分享連結預覽" class="h-full w-full object-cover" loading="lazy" />
    </div>
    <div class="space-y-1.5 px-3.5 py-3">
      <p v-if="share.title" class="text-sm font-semibold" :class="titleClass">
        {{ share.title }}
      </p>
      <p v-if="share.description" class="text-xs leading-snug" :class="descriptionClass">
        {{ share.description }}
      </p>
      <div class="flex items-center gap-2 text-[11px] font-medium uppercase tracking-wide" :class="metaClass">
        <img v-if="share.iconUrl" :src="share.iconUrl" alt="" class="h-3.5 w-3.5 rounded" loading="lazy" />
        <span class="truncate">{{ hostLabel }}</span>
        <svg class="h-3 w-3 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" stroke-width="2">
          <path stroke-linecap="round" stroke-linejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </div>
    </div>
  </a>
</template>
