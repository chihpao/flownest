<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink } from 'vue-router'

const props = defineProps<{
  authorId: string
  authorName: string
  authorAvatar?: string | null
  contentText: string
  createdAtLabel: string
  imageUrl?: string | null
  likeCount: number
  liked: boolean
  likePending?: boolean
  canLike: boolean
  canFollow: boolean
  following: boolean
  followPending?: boolean
  durationSec?: number | null
  finishedAtLabel?: string | null
}>()

const emit = defineEmits<{ 'toggle-like': []; 'toggle-follow': [] }>()

const durationLabel = computed(() => {
  if (!props.durationSec) return ''
  const minutes = Math.max(1, Math.round(props.durationSec / 60))
  return `${minutes} 分鐘`
})

const avatarError = ref(false)

watch(() => props.authorAvatar, () => {
  avatarError.value = false
})

const avatarFallback = computed(() => {
  const base = props.authorName?.trim() || '友'
  return base.slice(0, 1).toUpperCase()
})
</script>

<template>
  <article class="paper-card p-5 transition hover:border-paper-pine/30 sm:p-6">
    <header class="mb-4 flex flex-wrap items-center justify-between gap-3">
      <RouterLink :to="`/u/${authorId}`" class="flex min-w-0 items-center gap-3 group">
        <span
          v-if="props.authorAvatar && !avatarError"
          class="h-10 w-10 shrink-0 overflow-hidden rounded-full border border-paper-line"
        >
          <img :src="props.authorAvatar" :alt="`${props.authorName} avatar`" class="h-full w-full object-cover" @error="avatarError = true" />
        </span>
        <span
          v-else
          class="grid h-10 w-10 shrink-0 place-content-center rounded-full border border-paper-mist-line bg-paper-mist text-sm font-semibold text-paper-pine"
        >
          {{ avatarFallback }}
        </span>
        <div class="min-w-0">
          <p class="truncate text-sm font-semibold text-paper-ink group-hover:text-paper-pine">{{ authorName }}</p>
          <time class="block text-xs text-paper-subtle tabular-nums">{{ createdAtLabel }}</time>
        </div>
      </RouterLink>

      <div class="flex items-center gap-2">
        <button
          v-if="canFollow"
          type="button"
          class="inline-flex min-h-[36px] items-center justify-center rounded-full border px-3 py-1 text-xs font-semibold transition"
          :class="following
            ? 'border-paper-mist-line bg-paper-mist text-paper-pine'
            : 'border-paper-line bg-paper-surface text-paper-secondary hover:border-paper-pine/40 hover:text-paper-pine'"
          :disabled="followPending"
          @click="emit('toggle-follow')"
        >
          {{ following ? '已追蹤' : '追蹤' }}
        </button>
        <button
          type="button"
          class="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium tabular-nums transition disabled:opacity-60"
          :class="liked
            ? 'border-rose-200 bg-rose-50 text-rose-700'
            : 'border-paper-line bg-paper-soft text-paper-secondary hover:border-rose-200 hover:bg-rose-50/70 hover:text-rose-600'"
          :disabled="likePending || !canLike"
          :aria-pressed="liked"
          @click="emit('toggle-like')"
        >
          <svg class="h-3.5 w-3.5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
            <path d="M3.172 5.172a4 4 0 015.656 0L10 6.343l1.172-1.171a4 4 0 115.656 5.656L10 18.657l-6.828-6.829a4 4 0 010-5.656z" />
          </svg>
          {{ likeCount }}
        </button>
      </div>
    </header>

    <p class="whitespace-pre-line break-words text-sm leading-relaxed text-paper-ink sm:text-[15px]">
      {{ contentText }}
    </p>

    <div v-if="imageUrl" class="mt-4 overflow-hidden rounded-xl border border-paper-line">
      <img :src="imageUrl" alt="貼文附圖" class="h-52 w-full object-cover" loading="lazy" />
    </div>

    <footer v-if="durationLabel || finishedAtLabel" class="mt-4 flex flex-wrap items-center gap-2 border-t border-paper-line/70 pt-3 text-xs text-paper-subtle">
      <span
        v-if="durationLabel"
        class="inline-flex items-center gap-1 rounded-full border border-paper-mist-line bg-paper-mist px-2.5 py-0.5 font-semibold text-paper-pine tabular-nums"
      >
        <svg class="h-3 w-3" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
          <path d="M10 2a8 8 0 100 16 8 8 0 000-16zm.75 4a.75.75 0 00-1.5 0v4c0 .199.079.39.22.53l2.5 2.5a.75.75 0 101.06-1.06L10.75 9.69V6z" />
        </svg>
        {{ durationLabel }}
      </span>
      <span v-if="finishedAtLabel" class="tabular-nums">
        完成於 {{ finishedAtLabel }}
      </span>
    </footer>
  </article>
</template>
