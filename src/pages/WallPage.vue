<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { collection, getDocs, limit, onSnapshot, orderBy, query, startAfter, type DocumentSnapshot, type Unsubscribe } from 'firebase/firestore'
import NewPostBar from '@/components/posts/NewPostBar.vue'
import PostCard from '@/components/posts/PostCard.vue'
import { db } from '@/lib/firebase'
import { useAuth } from '@/stores/useAuth'
import { useLoginRedirect } from '@/composables/useLoginRedirect'
import { fetchFollowingIds, fetchLikedPostIds, followUser, likePost, unfollowUser, unlikePost } from '@/api/posts'

interface WallPost {
  id: string
  authorId: string
  authorName: string
  authorAvatar?: string | null
  contentText: string
  createdAtLabel: string
  imageUrl?: string | null
  likeCount: number
  liked: boolean
  likePending: boolean
  canLike: boolean
  canFollow: boolean
  following: boolean
  followPending: boolean
  durationSec?: number | null
  finishedAtLabel?: string | null
}

const PAGE_SIZE = 10

const auth = useAuth()
const { pushLogin } = useLoginRedirect()

const loading = ref(true)
const error = ref('')
const notice = ref('')
const viewMode = ref<'all' | 'circle'>('all')
const loadingMore = ref(false)
const hasMore = ref(true)

let stop: Unsubscribe | null = null
const headDocs = ref<DocumentSnapshot[]>([])
const olderDocs = ref<DocumentSnapshot[]>([])
const likedLookup = ref<Record<string, boolean>>({})
const likePending = ref<Record<string, boolean>>({})
const likeOverrides = ref<Record<string, number>>({})
const followLookup = ref<Record<string, boolean>>({})
const followPending = ref<Record<string, boolean>>({})
const followingIds = ref<string[]>([])
const followingIdSet = computed(() => new Set(followingIds.value))

const currentUid = computed(() => auth.user?.uid ?? null)
const isAuthed = computed(() => auth.isAuthed)

function formatErrorMessage(err: unknown): string {
  const raw = (err as { message?: string } | null)?.message ?? String(err ?? '')
  if (/requires an index/i.test(raw)) {
    return '此頁面暫時無法載入貼文，請稍後再試或重新整理。'
  }
  return raw || '載入資料時發生問題，請稍後再試。'
}

function toMillis(value: any): number | null {
  if (!value) return null
  if (typeof value === 'number') return value
  if (value instanceof Date) return value.getTime()
  if (typeof value.toMillis === 'function') {
    try { return value.toMillis() } catch { return null }
  }
  return null
}

function formatTimestamp(value: any) {
  const millis = toMillis(value)
  if (!millis) return '剛剛'
  return new Date(millis).toLocaleString()
}

function mapDocToPost(docSnap: DocumentSnapshot): WallPost {
  const data: any = docSnap.data() ?? {}
  const id = docSnap.id
  const authorId = data.authorId ?? ''
  const likeCount = likeOverrides.value[id] ?? data.likeCount ?? 0
  const liked = !!likedLookup.value[id]
  const following = authorId ? !!(followLookup.value[authorId] ?? followingIdSet.value.has(authorId)) : false
  const finishedLabel = data.finishedAt ? formatTimestamp(data.finishedAt) : null

  return {
    id,
    authorId,
    authorName: data.authorName ?? '匿名使用者',
    authorAvatar: data.authorAvatar ?? null,
    contentText: data.contentText ?? '',
    createdAtLabel: formatTimestamp(data.createdAt),
    imageUrl: data.imageUrl ?? null,
    likeCount,
    liked,
    likePending: !!likePending.value[id],
    canLike: isAuthed.value,
    canFollow: !!(isAuthed.value && authorId && authorId !== currentUid.value),
    following,
    followPending: !!followPending.value[authorId],
    durationSec: typeof data.durationSec === 'number' ? data.durationSec : null,
    finishedAtLabel: finishedLabel,
  }
}

const posts = computed(() => {
  const headIds = new Set(headDocs.value.map((doc) => doc.id))
  const mappedHead = headDocs.value.map(mapDocToPost)
  const mappedOlder = olderDocs.value
    .filter((doc) => !headIds.has(doc.id))
    .map(mapDocToPost)
  return [...mappedHead, ...mappedOlder]
})

const circlePosts = computed(() => {
  if (!followingIds.value.length) return []
  const allowed = followingIdSet.value
  return posts.value.filter((post) => allowed.has(post.authorId))
})

const visiblePosts = computed(() => (viewMode.value === 'circle' ? circlePosts.value : posts.value))

function detachListener() {
  if (stop) {
    stop()
    stop = null
  }
}

function attachListener() {
  detachListener()
  const q = query(
    collection(db, 'posts'),
    orderBy('createdAt', 'desc'),
    limit(PAGE_SIZE)
  )

  stop = onSnapshot(q, (snap) => {
    loading.value = false
    const idsBefore = new Set(headDocs.value.map((doc) => doc.id))
    headDocs.value = snap.docs
    const currentIds = new Set(snap.docs.map((doc) => doc.id))
    if (idsBefore.size || olderDocs.value.length) {
      olderDocs.value = olderDocs.value.filter((doc) => !currentIds.has(doc.id))
    }
    if (snap.size < PAGE_SIZE) {
      hasMore.value = olderDocs.value.length > 0 ? hasMore.value : snap.size === PAGE_SIZE
    } else {
      hasMore.value = true
    }
  }, (err) => {
    loading.value = false
    error.value = formatErrorMessage(err)
  })
}

async function refreshRelationships() {
  if (!auth.user) {
    likedLookup.value = {}
    likeOverrides.value = {}
    followLookup.value = {}
    followingIds.value = []
    return
  }
  const [liked, follows] = await Promise.all([
    fetchLikedPostIds(),
    fetchFollowingIds(),
  ])

  const likedObj: Record<string, boolean> = {}
  liked.forEach((id) => { likedObj[id] = true })
  likedLookup.value = likedObj

  const followObj: Record<string, boolean> = {}
  follows.forEach((id) => { followObj[id] = true })
  followLookup.value = followObj
  followingIds.value = Array.from(follows)
}

async function loadInitial() {
  loading.value = true
  error.value = ''
  hasMore.value = true
  olderDocs.value = []
  likeOverrides.value = {}
  await refreshRelationships()
  attachListener()
}

const lastDoc = computed(() => {
  const combined = [...headDocs.value, ...olderDocs.value]
  return combined[combined.length - 1] ?? null
})

async function loadMore() {
  if (loadingMore.value || !hasMore.value) return
  const cursor = lastDoc.value
  if (!cursor) {
    hasMore.value = false
    return
  }
  loadingMore.value = true
  try {
    const nextQuery = query(
      collection(db, 'posts'),
      orderBy('createdAt', 'desc'),
      startAfter(cursor),
      limit(PAGE_SIZE)
    )
    const snap = await getDocs(nextQuery)
    if (snap.empty) {
      hasMore.value = false
      return
    }
    const existingIds = new Set([...headDocs.value, ...olderDocs.value].map((doc) => doc.id))
    const newDocs = snap.docs.filter((doc) => !existingIds.has(doc.id))
    olderDocs.value = [...olderDocs.value, ...newDocs]
    if (snap.size < PAGE_SIZE) {
      hasMore.value = false
    }
  } catch (err: any) {
    error.value = formatErrorMessage(err)
  } finally {
    loadingMore.value = false
  }
}

function handlePosted() {
  notice.value = '已發布貼文。'
  window.setTimeout(() => {
    notice.value = ''
  }, 3000)
}

async function toggleLike(postId: string, liked: boolean) {
  if (!auth.user) {
    await pushLogin('support').catch(() => {})
    return
  }
  if (likePending.value[postId]) return
  likePending.value = { ...likePending.value, [postId]: true }
  try {
    const result = liked ? await unlikePost(postId) : await likePost(postId)
    likeOverrides.value = { ...likeOverrides.value, [postId]: result.likeCount }
    likedLookup.value = { ...likedLookup.value, [postId]: !liked }
  } catch (err: any) {
    error.value = formatErrorMessage(err)
  } finally {
    const updated = { ...likePending.value }
    delete updated[postId]
    likePending.value = updated
  }
}

async function toggleFollow(authorId: string, following: boolean) {
  if (!auth.user) {
    await pushLogin('follow').catch(() => {})
    return
  }
  if (!authorId || authorId === currentUid.value) return
  if (followPending.value[authorId]) return
  followPending.value = { ...followPending.value, [authorId]: true }
  try {
    if (following) {
      await unfollowUser(authorId)
    } else {
      await followUser(authorId)
    }
    followLookup.value = { ...followLookup.value, [authorId]: !following }
    if (!following) {
      if (!followingIdSet.value.has(authorId)) {
        followingIds.value = [...followingIds.value, authorId]
      }
    } else {
      followingIds.value = followingIds.value.filter((id) => id !== authorId)
    }
  } catch (err: any) {
    error.value = formatErrorMessage(err)
  } finally {
    const updated = { ...followPending.value }
    delete updated[authorId]
    followPending.value = updated
  }
}

onMounted(() => {
  loadInitial().catch(() => {})
})

onBeforeUnmount(() => {
  detachListener()
})

watch(isAuthed, (authed) => {
  if (!authed) viewMode.value = 'all'
})

watch(() => auth.user?.uid, async () => {
  await refreshRelationships()
})
</script>

<template>
  <div class="space-y-8 animate-fade-up">
    <header class="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div class="space-y-1.5">
        <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-paper-pine">Community Wall</p>
        <h1 class="text-2xl font-semibold tracking-tight text-paper-ink sm:text-3xl">社群動態牆</h1>
        <p class="text-sm text-paper-secondary">看見彼此的專注腳步，互相留下安靜的鼓勵。</p>
      </div>

      <div class="chip-toggle self-start sm:self-auto" role="tablist" aria-label="動態篩選">
        <button
          type="button"
          role="tab"
          :aria-selected="viewMode === 'all'"
          class="min-h-[36px] rounded-full px-4 py-1.5 text-sm font-medium transition"
          :class="viewMode === 'all' ? 'bg-paper-pine text-white shadow-sm' : 'text-paper-secondary hover:text-paper-ink'"
          @click="viewMode = 'all'"
        >
          全部貼文
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="viewMode === 'circle'"
          class="min-h-[36px] rounded-full px-4 py-1.5 text-sm font-medium transition"
          :class="[
            viewMode === 'circle' ? 'bg-paper-pine text-white shadow-sm' : 'text-paper-secondary hover:text-paper-ink',
            !isAuthed ? 'opacity-65' : '',
          ]"
          @click="isAuthed ? (viewMode = 'circle') : pushLogin('support').catch(() => {})"
        >
          我的圈子
        </button>
      </div>
    </header>

    <div class="grid gap-6 lg:grid-cols-[minmax(0,1.55fr)_minmax(260px,0.95fr)] lg:items-start">
      <div class="space-y-5">
        <div v-if="notice" class="rounded-xl border border-paper-mist-line bg-paper-mist px-4 py-3 text-sm font-medium text-paper-pine">
          {{ notice }}
        </div>
        <div v-if="error" class="break-words [overflow-wrap:anywhere] rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
          {{ error }}
        </div>

        <p v-if="viewMode === 'circle'" class="text-xs text-paper-subtle">
          {{ isAuthed
            ? (followingIds.length ? `正在追蹤 ${followingIds.length} 位專注夥伴` : '追蹤幾位夥伴後就能看到他們的最新動態。')
            : '登入後即可查看你的圈子。' }}
        </p>

        <div v-if="loading" class="paper-card grid place-content-center p-12 text-sm text-paper-subtle">
          載入最新貼文中…
        </div>

        <div v-else-if="visiblePosts.length === 0" class="paper-card space-y-3 p-10 text-center">
          <p class="text-base font-semibold text-paper-ink">
            {{ viewMode === 'circle' ? '圈內好友暫時還沒有動態' : '目前還沒有最新貼文' }}
          </p>
          <p class="mx-auto max-w-sm text-sm text-paper-secondary">
            {{ viewMode === 'circle'
              ? (followingIds.length
                ? '稍後再回來看看，或切換回全部貼文探索其他夥伴的分享。'
                : '先到全部貼文逛逛，追蹤幾位與你節奏相近的夥伴吧。')
              : '成為第一個分享專注成果的人吧。' }}
          </p>
          <button
            v-if="viewMode === 'circle'"
            type="button"
            class="mt-2 inline-flex min-h-[40px] items-center justify-center rounded-full bg-paper-pine px-5 py-2 text-sm font-semibold text-white transition hover:bg-paper-pine-hover"
            @click="viewMode = 'all'"
          >
            查看全部貼文
          </button>
        </div>

        <ul v-else class="space-y-4">
          <li v-for="post in visiblePosts" :key="post.id">
            <PostCard
              :author-id="post.authorId"
              :author-name="post.authorName"
              :author-avatar="post.authorAvatar"
              :content-text="post.contentText"
              :created-at-label="post.createdAtLabel"
              :image-url="post.imageUrl"
              :like-count="post.likeCount"
              :liked="post.liked"
              :like-pending="post.likePending"
              :can-like="post.canLike"
              :can-follow="post.canFollow"
              :following="post.following"
              :follow-pending="post.followPending"
              :duration-sec="post.durationSec"
              :finished-at-label="post.finishedAtLabel"
              @toggle-like="toggleLike(post.id, post.liked)"
              @toggle-follow="toggleFollow(post.authorId, post.following)"
            />
          </li>
        </ul>

        <div v-if="posts.length && hasMore" class="flex justify-center pt-2">
          <button
            type="button"
            class="min-h-[42px] rounded-full border border-paper-line bg-paper-surface px-6 py-2 text-sm font-semibold text-paper-ink transition hover:border-paper-pine/40 hover:bg-paper-mist/60 hover:text-paper-pine disabled:opacity-50"
            :disabled="loadingMore"
            @click="loadMore"
          >
            {{ loadingMore ? '載入中…' : '載入更多' }}
          </button>
        </div>
      </div>

      <aside class="space-y-5 lg:sticky lg:top-24">
        <NewPostBar @posted="handlePosted" />

        <section class="paper-card p-5">
          <h2 class="text-[11px] font-semibold uppercase tracking-[0.18em] text-paper-pine">分享小提醒</h2>
          <ul class="mt-3 space-y-2.5 text-sm text-paper-secondary">
            <li class="flex gap-2.5">
              <span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-paper-pine/60" />
              挑選最近完成的成果，為每段專注留下重點。
            </li>
            <li class="flex gap-2.5">
              <span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-paper-pine/60" />
              簡短描述學到的事、心情或下一步計畫。
            </li>
            <li class="flex gap-2.5">
              <span class="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-paper-pine/60" />
              保持溫和尊重的交流，讓這裡成為安靜的後盾。
            </li>
          </ul>
        </section>
      </aside>
    </div>
  </div>
</template>
