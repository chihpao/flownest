<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, ref, watch } from 'vue'
import { Timestamp, type Unsubscribe } from 'firebase/firestore'
import { useAuth } from '@/stores/useAuth'
import { useLoginRedirect } from '@/composables/useLoginRedirect'
import { useChatThreads } from '@/stores/useChatThreads'
import { fetchFollowingIds } from '@/api/posts'
import { fetchUsersByIds, type UserProfile } from '@/api/users'
import ChatSharePreview from '@/components/chat/ChatSharePreview.vue'
import { extractFirstUrl, fetchLinkPreview } from '@/utils/linkPreview'
import { createChatDrafts } from '@/utils/chatDrafts'
import { quoteInDraft } from '@/utils/chatQuote'
import { chatDayLabels, chatAvailableDays, matchesChatDay } from '@/utils/chatDayGroups'
import { shouldSendComposerKey } from '@/utils/composerKeys'
import { countIncomingAfterTail } from '@/utils/chatIncoming'
import { matchesConversationSearch, matchesHistorySender, type SenderScope } from '@/utils/conversationSearch'
import {
  buildChatId,
  listenToMessages,
  markThreadAsRead,
  sendMessage,
  type ChatMessage,
  type ChatThreadData,
  type ChatMessageType,
  type ChatSharePayload,
  type SendMessageInput,
} from '@/api/chat'

interface ChatPartner {
  uid: string
  displayName: string
  photoURL: string
  email: string
}

interface ConversationItem {
  chatId: string
  partner: ChatPartner
  lastMessage: string
  lastSenderId: string
  lastMessageAt: number | null
  lastMessageType: ChatMessageType
  lastShare: ChatSharePayload | null
  unreadCount: number
}

const auth = useAuth()
const chatThreads = useChatThreads()
const { pushLogin, loginLocation } = useLoginRedirect()

const contactMap = ref<Record<string, ChatPartner>>({})
const threadMap = ref<Record<string, ChatThreadData>>({})
const activeChatId = ref<string | null>(null)
const messages = ref<ChatMessage[]>([])
const drafts = createChatDrafts()
const draftVersion = ref(0)
const messageDraft = computed({
  get: () => { void draftVersion.value; return drafts.get(activeChatId.value) },
  set: (value: string) => { drafts.set(activeChatId.value, value); draftVersion.value++ }
})
// Draft metadata only: never expose the text in the contact list.
function hasDraft(chatId: string) {
  void draftVersion.value
  return drafts.get(chatId).trim().length > 0
}
const loadingContacts = ref(false)
const loadingMessages = ref(false)
const sending = ref(false)
const chatLoginLink = computed(() => loginLocation('chat'))
const error = ref('')
const longComposer = ref(false)
const composerRef = ref<HTMLTextAreaElement | null>(null)
function toggleComposerMode() {
  longComposer.value = !longComposer.value
  void nextTick(() => composerRef.value?.focus({ preventScroll: true }))
}
function handleComposerEnter(event: KeyboardEvent) {
  if (!shouldSendComposerKey(event, longComposer.value)) return
  event.preventDefault()
  void handleSend()
}
const followingsLoaded = ref(false)

const messagesUnsub = ref<Unsubscribe | null>(null)
const messageListRef = ref<HTMLDivElement | null>(null)
const readingHistory = ref(false)
const newWhileReading = ref(0)
const historyQuery = ref('')
const historyIndex = ref(0)
const historySender = ref<SenderScope>('all')
const historyDay = ref('')
const historyDays = computed(() => chatAvailableDays(messages.value.map(m => toMillis(m.timestamp))))
const historyMatches = computed(() => historyQuery.value.trim()
  ? messages.value.map((m, i) => matchesHistorySender(historySender.value, m.senderId, auth.user?.uid ?? null) && matchesChatDay(historyDay.value, toMillis(m.timestamp)) && matchesConversationSearch(historyQuery.value, m.text ?? '', m.share?.title ?? '') ? i : -1).filter(i => i >= 0)
  : [])
const selectedHistoryMessage = computed(() => messages.value[historyMatches.value[historyIndex.value]] ?? null)
function quoteHistoryMessage() {
  const message = selectedHistoryMessage.value
  if (message) quoteMessage(message)
}
function quoteMessage(message: ChatMessage) {
  if (!message?.text?.trim() || !activeChatId.value || sending.value) return
  const sender = message.senderId === myUid.value ? '我' : activePartner.value?.displayName ?? '夥伴'
  messageDraft.value = quoteInDraft(messageDraft.value, message.text, sender)
  longComposer.value = true
  void nextTick(() => {
    composerRef.value?.focus()
    composerRef.value?.setSelectionRange(messageDraft.value.length, messageDraft.value.length)
  })
}
function jumpHistory(offset: number = 0) {
  const count = historyMatches.value.length
  if (!count) return
  historyIndex.value = (historyIndex.value + offset + count) % count
  const index = historyMatches.value[historyIndex.value]
  void nextTick(() => {
    const el = messageListRef.value
    const row = el?.querySelector<HTMLElement>('[data-message-index="' + index + '"]')
    if (!el || !row) return
    el.scrollTop += row.getBoundingClientRect().top - el.getBoundingClientRect().top - 12
    syncMessageScroll()
  })
}
watch([historyQuery, historySender, historyDay], () => {historyIndex.value=0; if(historyQuery.value.trim()) jumpHistory(); else {historyDay.value=''; historySender.value='all'}})
watch(historyDays, days => { if (historyDay.value && !days.includes(historyDay.value)) historyDay.value = '' })
watch(historyMatches, matches => { if(historyIndex.value >= matches.length) historyIndex.value = Math.max(0, matches.length - 1) })
watch(activeChatId, () => {historyQuery.value=''; historyIndex.value=0; historySender.value='all'; historyDay.value=''})

function syncMessageScroll() {
  const el = messageListRef.value
  readingHistory.value = !!el && el.scrollHeight - el.clientHeight - el.scrollTop > 48
  if (!readingHistory.value && !historyQuery.value.trim()) newWhileReading.value = 0
}

const contactFetchPending = new Set<string>()

const myUid = computed(() => auth.user?.uid ?? null)
const isAuthed = computed(() => auth.isAuthed)
const contactList = computed(() => Object.values(contactMap.value))

const conversations = computed<ConversationItem[]>(() => {
  const uid = myUid.value
  if (!uid) return []
  const items: ConversationItem[] = []
  for (const partner of contactList.value) {
    if (partner.uid === uid) continue
    const chatId = buildChatId(uid, partner.uid)
    const thread = threadMap.value[chatId]
    const lastMessage = thread?.lastMessage ?? ''
    const lastSenderId = thread?.lastSenderId ?? ''
    const lastMessageAt = toMillis(thread?.lastMessageAt ?? thread?.updatedAt ?? null)
    const lastMessageType: ChatMessageType = thread?.lastMessageType ?? 'text'
    const lastShare = thread?.lastShare ?? null
    const unreadCount = thread?.unreadCount?.[uid] ?? 0
    items.push({ chatId, partner, lastMessage, lastSenderId, lastMessageAt, lastMessageType, lastShare, unreadCount })
  }
  items.sort((a, b) => {
    const diff = (b.lastMessageAt ?? 0) - (a.lastMessageAt ?? 0)
    if (diff !== 0) return diff
    return a.partner.displayName.localeCompare(b.partner.displayName)
  })
  return items
})

const contactFilter = ref<'all' | 'draft' | 'unread'>('all')
const contactQuery = ref('')
const mobileContactsOpen = ref(true)
const chatHeadingRef = ref<HTMLElement | null>(null)
function closeMobileContacts() {
  mobileContactsOpen.value = false
  if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1023px)').matches) {
    void nextTick(() => chatHeadingRef.value?.focus({ preventScroll: true }))
  }
}
const filteredConversations = computed(() => conversations.value.filter(item =>
  (contactFilter.value === 'all' || (contactFilter.value === 'draft' ? hasDraft(item.chatId) : item.unreadCount > 0)) &&
  matchesConversationSearch(contactQuery.value, item.partner.displayName, messagePreview(item))
))
const draftCount = computed(() => conversations.value.filter(item => hasDraft(item.chatId)).length)
const unreadConversationCount = computed(() => conversations.value.filter(item => item.unreadCount > 0).length)
const activeConversation = computed(() => conversations.value.find((c) => c.chatId === activeChatId.value) ?? null)
const activePartner = computed(() => activeConversation.value?.partner ?? null)

function toMillis(value: any): number | null {
  if (!value) return null
  if (typeof value === 'number') return value
  if (value instanceof Date) return value.getTime()
  if (value instanceof Timestamp) return value.toMillis()
  if (typeof value.toMillis === 'function') {
    try {
      return value.toMillis()
    } catch {
      return null
    }
  }
  return null
}

const messageDayLabels = computed(() => chatDayLabels(messages.value.map(message => toMillis(message.timestamp))))

function formatTimeLabel(millis: number | null) {
  if (!millis) return ''
  const date = new Date(millis)
  const now = new Date()
  if (date.toDateString() === now.toDateString()) {
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  }
  return date.toLocaleDateString(undefined, { month: '2-digit', day: '2-digit' })
}

function formatMessageTime(timestamp?: Timestamp) {
  const millis = toMillis(timestamp)
  if (!millis) return ''
  const date = new Date(millis)
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function messagePreview(item: ConversationItem) {
  const isMine = item.lastSenderId === myUid.value
  const prefix = isMine ? '我: ' : ''
  if (item.lastMessageType === 'share') {
    const base = (item.lastShare?.title ?? item.lastShare?.url ?? item.lastMessage ?? '').trim()
    if (!base) return prefix + '分享了一則內容'
    return prefix + (base.length > 42 ? `${base.slice(0, 42)}…` : base)
  }
  const message = (item.lastMessage ?? '').replace(/\s+/g, ' ').trim()
  if (!message) {
    return prefix + '發送了一則訊息'
  }
  return prefix + (message.length > 42 ? `${message.slice(0, 42)}…` : message)
}

const MESSAGE_LINK_REGEX = /https?:\/\/[^\s]+/gi

function formatMessageBody(text?: string) {
  if (!text) return ''
  const escaped = escapeHtml(text)
  const withLinks = escaped.replace(
    MESSAGE_LINK_REGEX,
    (match) =>
      '<a href="' +
      match +
      '" target="_blank" rel="noopener noreferrer" class="underline decoration-emerald-300 hover:decoration-emerald-500">' +
      match +
      '</a>'
  )
  return withLinks.replace(/\r?\n/g, '<br />')
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function initialsFrom(partner: ChatPartner) {
  const source = partner.displayName || partner.email || ''
  return source ? source.charAt(0).toUpperCase() : '友'
}

async function ensureContacts(uids: string[]) {
  const uid = myUid.value
  const missing = uids.filter((id) => id && id !== uid && !contactMap.value[id] && !contactFetchPending.has(id))
  if (!missing.length) return
  missing.forEach((id) => contactFetchPending.add(id))
  try {
    const profiles = await fetchUsersByIds(missing)
    if (Object.keys(profiles).length) {
      const updated = { ...contactMap.value }
      for (const [id, profile] of Object.entries<UserProfile>(profiles)) {
        updated[id] = {
          uid: id,
          displayName: profile.displayName || profile.email || '匿名使用者',
          photoURL: profile.photoURL,
          email: profile.email,
        }
      }
      contactMap.value = updated
    }
  } catch (err: any) {
    error.value = err?.message ?? String(err)
  } finally {
    missing.forEach((id) => contactFetchPending.delete(id))
  }
}

async function loadFollowings() {
  if (!isAuthed.value) {
    contactMap.value = {}
    followingsLoaded.value = true
    return
  }
  loadingContacts.value = true
  try {
    const ids = await fetchFollowingIds()
    await ensureContacts(Array.from(ids))
  } catch (err: any) {
    error.value = err?.message ?? String(err)
  } finally {
    followingsLoaded.value = true
    loadingContacts.value = false
  }
}

function applyThreads(list: ChatThreadData[]) {
  const map: Record<string, ChatThreadData> = {}
  const others = new Set<string>()
  const uid = myUid.value
  for (const thread of list) {
    map[thread.id] = thread
    if (uid) {
      thread.participantIds.forEach((id) => {
        if (id && id !== uid) others.add(id)
      })
    }
  }
  threadMap.value = map
  if (others.size) {
    void ensureContacts(Array.from(others))
  }
}


function stopMessages() {
  if (messagesUnsub.value) {
    messagesUnsub.value()
    messagesUnsub.value = null
  }
}

function resetState() {
  mobileContactsOpen.value = true
  contactFilter.value = 'all'
  stopMessages()
  contactMap.value = {}
  threadMap.value = {}
  messages.value = []
  readingHistory.value = false
  newWhileReading.value = 0
  activeChatId.value = null
  drafts.reset()
  draftVersion.value++
  followingsLoaded.value = false
}

function scrollMessagesToBottom(behavior: ScrollBehavior = 'auto') {
  nextTick(() => {
    const el = messageListRef.value
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior })
    syncMessageScroll()
  })
}

function selectConversation(partnerId: string) {
  if (!isAuthed.value) {
    void pushLogin('chat').catch(() => {})
    return
  }
  const uid = myUid.value
  if (!uid) return
  const chatId = buildChatId(uid, partnerId)
  if (activeChatId.value !== chatId) {
    chatThreads.clearThreadUnread(chatId, uid)
    activeChatId.value = chatId
  }
  closeMobileContacts()
}

async function handleSend() {
  if (!isAuthed.value) {
    await pushLogin('chat').catch(() => {})
    return
  }
  const partner = activePartner.value
  const chatId = activeChatId.value
  const sender = myUid.value
  if (!partner || !chatId || !sender) return
  const rawText = messageDraft.value
  const text = rawText.trim()
  if (!text || sending.value) return
  sending.value = true
  error.value = ''
  try {
    let payload: SendMessageInput = text
    const url = extractFirstUrl(text)
    if (url) {
      const preview = await fetchLinkPreview(url)
      if (preview) {
        payload = { text, type: 'share', share: preview }
      }
    }
    if (myUid.value !== sender) return
    await sendMessage(partner.uid, payload)
    if (myUid.value !== sender) return
    drafts.clearIfUnchanged(chatId, rawText)
    draftVersion.value++
    if (activeChatId.value === chatId) scrollMessagesToBottom('auto')
  } catch (err: any) {
    error.value = err?.message ?? String(err)
  } finally {
    sending.value = false
  }
}

watch(myUid, (uid) => {
  resetState()
  contactQuery.value = ''
  contactFilter.value = 'all'
  if (!uid) return
  void loadFollowings()
}, { immediate: true })

watch(() => chatThreads.threads, (items) => {
  applyThreads(items)
}, { immediate: true })

watch(() => chatThreads.error, (message) => {
  if (message) {
    error.value = message
  }
})

watch(conversations, (list) => {
  if (!isAuthed.value) return
  if (!list.length) {
    activeChatId.value = null
    return
  }
  if (activeChatId.value) return
  activeChatId.value = list[0]?.chatId ?? null
}, { immediate: true })

const threadToListen = computed(() => {
  const id = activeChatId.value
  return id && threadMap.value[id] && myUid.value ? id : null
})

watch(threadToListen, (chatId, prev) => {
  if (chatId === prev) return
  stopMessages()
  messages.value = []
  readingHistory.value = false
  newWhileReading.value = 0
  const uid = myUid.value
  loadingMessages.value = false
  if (!chatId || !uid) return
  error.value = ''
  loadingMessages.value = true
  chatThreads.clearThreadUnread(chatId, uid)
  messagesUnsub.value = listenToMessages(chatId, (items) => {
    // Snapshot before updating the list; new messages must not interrupt reading older ones.
    if (activeChatId.value !== chatId || myUid.value !== uid) return
    const shouldFollow = loadingMessages.value || (!historyQuery.value.trim() && !readingHistory.value)
    if (!shouldFollow) newWhileReading.value += countIncomingAfterTail(messages.value, items, uid)
    else newWhileReading.value = 0
    messages.value = items
    loadingMessages.value = false
    if (shouldFollow) scrollMessagesToBottom('auto')
    else void nextTick(syncMessageScroll)
    void markThreadAsRead(chatId, uid).catch(() => {})
    chatThreads.clearThreadUnread(chatId, uid)
  }, (err) => {
    loadingMessages.value = false
    error.value = err?.message ?? String(err)
  })
})

onBeforeUnmount(() => {
  resetState()
})
</script>

<template>
  <div class="space-y-6 animate-fade-up">
    <header class="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div class="space-y-1.5">
        <p class="text-[11px] font-semibold uppercase tracking-[0.2em] text-paper-pine">Private Messages</p>
        <h1 class="text-2xl font-semibold tracking-tight text-paper-ink sm:text-3xl">私人聊天</h1>
        <p class="text-sm text-paper-secondary">與追蹤的專注夥伴一對一交流心得與節奏。</p>
      </div>

      <router-link
        v-if="isAuthed"
        to="/wall"
        class="inline-flex min-h-[40px] self-start items-center justify-center rounded-full border border-paper-line bg-paper-surface px-5 py-2 text-sm font-medium text-paper-ink transition hover:border-paper-pine/40 hover:text-paper-pine sm:self-auto"
      >
        返回動態牆
      </router-link>
    </header>

    <div v-if="error" class="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
      {{ error }}
    </div>

    <div class="grid min-w-0 grid-cols-[minmax(0,1fr)] gap-5 lg:grid-cols-[minmax(0,290px)_minmax(0,1fr)]">
      <!-- Contacts / Threads -->
      <div v-if="isAuthed && activePartner" class="lg:hidden"><button type="button" aria-controls="conversation-list" :aria-expanded="mobileContactsOpen" class="btn btn-ghost min-h-11 w-full" @click="mobileContactsOpen = !mobileContactsOpen">{{ mobileContactsOpen ? '收合對話清單' : '切換對話 · ' + activePartner.displayName }}</button></div>
      <aside id="conversation-list" class="paper-card min-w-0 p-4 lg:block" :class="{ hidden: isAuthed && activePartner && !mobileContactsOpen }">
        <div class="flex items-center justify-between px-1">
          <h2 class="text-[11px] font-semibold uppercase tracking-[0.18em] text-paper-pine">我的圈子</h2>
          <span v-if="loadingContacts" class="text-xs text-paper-subtle">載入中…</span>
        </div>

        <div v-if="!isAuthed" class="mt-4 space-y-3 rounded-xl border border-paper-mist-line bg-paper-mist/60 p-4 text-sm text-paper-secondary">
          <p class="font-semibold text-paper-ink">登入後開啟私人聊天</p>
          <p class="text-xs leading-relaxed">追蹤感興趣的夥伴後，點一下就能開始一對一對話。</p>
          <router-link
            :to="chatLoginLink"
            class="inline-flex min-h-[40px] items-center justify-center rounded-full bg-paper-pine px-4 py-2 text-xs font-semibold text-white transition hover:bg-paper-pine-hover"
          >
            立即登入
          </router-link>
        </div>

        <div v-else-if="conversations.length" class="mt-3 space-y-3">
          <div class="flex min-w-0 items-center gap-1"><input v-model="contactQuery" type="search" aria-label="搜尋對話" placeholder="搜尋好友或最近訊息" class="field min-w-0 min-h-11" @keydown.esc="contactQuery = ''" /><button v-if="contactQuery" class="btn btn-ghost min-h-11 shrink-0 px-2" @click="contactQuery = ''">清除</button></div>
          <p v-if="contactQuery.trim()" role="status" class="text-xs text-paper-secondary">符合 {{ filteredConversations.length }} 則對話</p>
          <div class="grid grid-cols-3 gap-1 rounded-xl bg-paper-muted p-1" aria-label="對話分類">
          <button v-for="filter in [{ id: 'all', label: '全部', count: conversations.length }, { id: 'draft', label: '草稿', count: draftCount }, { id: 'unread', label: '未讀', count: unreadConversationCount }] as const" :key="filter.id" :aria-pressed="contactFilter === filter.id" type="button" class="min-h-11 rounded-lg text-xs font-semibold" :class="contactFilter === filter.id ? 'bg-paper-surface text-paper-pine shadow-sm' : 'text-paper-secondary'" @click="contactFilter=filter.id">{{ filter.label }} {{ filter.count }}</button>
          </div><p v-if="!filteredConversations.length" role="status" class="text-xs text-paper-secondary">找不到符合的對話。</p>
          <ul class="space-y-1.5">
          <li v-for="conversation in filteredConversations" :key="conversation.chatId">
            <button
              type="button"
              class="flex min-h-[56px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition"
              :class="conversation.chatId === activeChatId
                ? 'bg-paper-pine text-white'
                : 'hover:bg-paper-muted'"
              :aria-pressed="conversation.chatId === activeChatId" @click="selectConversation(conversation.partner.uid)"
            >
              <span
                class="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full text-sm font-semibold"
                :class="conversation.chatId === activeChatId
                  ? 'bg-white/20 text-white'
                  : 'border border-paper-mist-line bg-paper-mist text-paper-pine'"
              >
                <img
                  v-if="conversation.partner.photoURL"
                  :src="conversation.partner.photoURL"
                  alt=""
                  class="h-full w-full object-cover"
                />
                <span v-else>{{ initialsFrom(conversation.partner) }}</span>
              </span>
              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-2">
                  <p class="truncate text-sm font-semibold">
                    {{ conversation.partner.displayName }}
                  </p>
                  <span
                    class="shrink-0 text-[11px] tabular-nums"
                    :class="conversation.chatId === activeChatId ? 'text-white/75' : 'text-paper-subtle'"
                  >
                    {{ formatTimeLabel(conversation.lastMessageAt) }}
                  </span>
                </div>
                <div class="flex items-center gap-2">
                  <span v-if="hasDraft(conversation.chatId)" class="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-900">草稿</span>
                  <p
                    class="flex-1 truncate text-xs"
                    :class="conversation.chatId === activeChatId ? 'text-white/80' : 'text-paper-secondary'"
                  >
                    {{ messagePreview(conversation) }}
                  </p>
                  <span
                    v-if="conversation.unreadCount"
                    class="inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-white tabular-nums"
                  >
                    {{ conversation.unreadCount }}
                  </span>
                </div>
              </div>
            </button>
          </li>
        </ul></div>

        <div v-else-if="followingsLoaded" class="mt-4 space-y-3 rounded-xl border border-paper-line bg-paper-soft p-4 text-sm text-paper-secondary">
          <p class="font-semibold text-paper-ink">尚未追蹤任何夥伴</p>
          <p class="text-xs leading-relaxed">到動態牆追蹤幾位夥伴，回來就能開始聊天。</p>
          <router-link
            to="/wall"
            class="inline-flex min-h-[38px] items-center justify-center rounded-full bg-paper-pine px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-paper-pine-hover"
          >
            前往動態牆
          </router-link>
        </div>

        <div v-else class="mt-4 rounded-xl border border-paper-line bg-paper-soft p-4 text-xs text-paper-subtle">
          正在整理夥伴清單…
        </div>
      </aside>

      <!-- Active Conversation Pane -->
      <section class="paper-card flex min-w-0 min-h-[420px] flex-col overflow-hidden">
        <div v-if="!isAuthed" class="flex flex-1 flex-col items-center justify-center gap-3 p-10 text-center">
          <p class="text-base font-semibold text-paper-ink">登入後即可建立私人訊息</p>
          <p class="max-w-sm text-sm text-paper-secondary">加入 FlowNest 社群，追蹤專注夥伴並開啟安靜的一對一對談。</p>
          <router-link
            :to="chatLoginLink"
            class="mt-1 inline-flex min-h-[44px] items-center justify-center rounded-full bg-paper-pine px-6 py-2 text-sm font-semibold text-white transition hover:bg-paper-pine-hover"
          >
            立即登入
          </router-link>
        </div>

        <div v-else-if="!activePartner" class="flex flex-1 flex-col items-center justify-center gap-2 p-10 text-center">
          <p class="text-base font-semibold text-paper-ink">選一位夥伴開始聊天</p>
          <p class="max-w-sm text-sm text-paper-secondary">從左側選擇你追蹤的人，或前往動態牆認識新朋友。</p>
        </div>

        <template v-else>
          <header class="flex items-center gap-3 border-b border-paper-line px-5 py-3.5">
            <span class="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-full border border-paper-mist-line bg-paper-mist text-sm font-semibold text-paper-pine">
              <img
                v-if="activePartner.photoURL"
                :src="activePartner.photoURL"
                alt=""
                class="h-full w-full object-cover"
              />
              <span v-else>{{ initialsFrom(activePartner) }}</span>
            </span>
            <div class="min-w-0">
              <h2 ref="chatHeadingRef" tabindex="-1" class="truncate text-sm font-semibold text-paper-ink">{{ activePartner.displayName }}</h2>
              <p class="text-xs text-paper-subtle">保持專注，也別忘了適時休息。</p>
            </div>
          </header>

          <div class="border-b border-paper-line bg-paper-surface px-4 py-2 space-y-1">
          <label class="sr-only" for="history-query">搜尋此對話已載入訊息</label>
          <input id="history-query" v-model="historyQuery" class="field min-h-11" type="search" placeholder="搜尋此對話已載入訊息" @keydown.enter.prevent="jumpHistory(1)" @keydown.esc="historyQuery=''" />
          <fieldset v-if="historyQuery.trim()" class="flex flex-wrap gap-1" aria-label="依傳送者篩選">
            <legend class="sr-only">依傳送者篩選搜尋結果</legend>
            <button v-for="option in ([['all','全部'],['mine','我傳的'],['partner','對方傳的']] as const)" :key="option[0]" type="button" :aria-pressed="historySender === option[0]" class="btn min-h-11 px-3 focus-visible:ring-2 focus-visible:ring-paper-pine focus-visible:ring-offset-2" :class="historySender === option[0] ? 'bg-paper-pine text-white' : 'btn-ghost'" @click="historySender = option[0]">{{ option[1] }}</button>
          </fieldset>
          <div v-if="historyQuery.trim()" class="flex flex-wrap items-center gap-2">
            <label for="history-day" class="text-xs font-semibold text-paper-secondary">訊息日期</label>
            <select id="history-day" v-model="historyDay" class="field min-h-11 min-w-0 flex-1 focus-visible:ring-2 focus-visible:ring-paper-pine">
              <option value="">全部日期（已載入）</option>
              <option v-for="day in historyDays" :key="day" :value="day">{{ day }}</option>
            </select>
          </div>
          <div v-if="historyQuery.trim()" class="flex flex-wrap items-center justify-between gap-1"><p role="status" class="text-xs text-paper-secondary">{{ historyMatches.length ? (historyIndex + 1) + ' / ' + historyMatches.length + ' 則符合' : '找不到符合的訊息' }}</p><div class="flex gap-1"><button class="btn btn-ghost min-h-11 px-2" :disabled="historyMatches.length<2" @click="jumpHistory(-1)">上一則</button><button class="btn btn-ghost min-h-11 px-2" :disabled="historyMatches.length<2" @click="jumpHistory(1)">下一則</button></div></div>
          <div v-if="historyQuery.trim() && selectedHistoryMessage?.text?.trim()" class="flex min-w-0 flex-wrap items-center justify-between gap-2 rounded-lg border border-paper-mist-line bg-paper-mist/70 px-3 py-2">
            <div class="min-w-0 flex-1"><p class="text-xs font-semibold text-paper-pine">目前選取的訊息</p><p class="line-clamp-2 break-words text-sm text-paper-secondary">{{ selectedHistoryMessage.text }}</p></div>
            <button type="button" class="btn btn-ghost min-h-11 shrink-0 px-3 focus-visible:ring-2 focus-visible:ring-paper-pine focus-visible:ring-offset-2" :disabled="sending" @click="quoteHistoryMessage">引用到草稿</button>
            <p class="basis-full text-xs text-paper-secondary">只加入文字，不會直接傳送。</p>
          </div>
          </div>
          <div class="relative min-w-0 flex-1">
          <div ref="messageListRef" tabindex="0" aria-label="聊天訊息，向上捲動以閱讀較早的訊息" class="min-h-[180px] max-h-[min(55vh,30rem)] space-y-3 overflow-y-auto overscroll-contain bg-paper-soft/50 px-4 py-5" @scroll.passive="syncMessageScroll">
            <div v-if="loadingMessages" class="grid min-h-[180px] place-content-center text-sm text-paper-subtle">
              載入訊息中…
            </div>

            <div v-else-if="messages.length === 0" class="grid min-h-[180px] place-content-center text-center text-sm text-paper-subtle">
              開始第一則訊息，打個招呼吧。
            </div>

            <ul v-else class="space-y-3">
              <li
                v-for="(message,index) in messages"
                :key="message.id" :data-message-index="index"
                class="space-y-2 rounded-xl" :class="{ 'ring-2 ring-paper-pine ring-offset-2': historyMatches[historyIndex] === index }"
              >
                <div v-if="messageDayLabels[index]" data-chat-day class="flex items-center gap-3 py-1 text-xs font-semibold text-paper-secondary"><span class="h-px flex-1 bg-paper-line" aria-hidden="true"></span><span class="rounded-full border border-paper-mist-line bg-paper-mist px-3 py-1">{{ messageDayLabels[index] }}</span><span class="h-px flex-1 bg-paper-line" aria-hidden="true"></span></div>
                <div class="flex" :class="message.senderId === myUid ? 'justify-end' : 'justify-start'">
                <div class="max-w-[78%] min-w-0 space-y-1">
                  <div class="space-y-2">
                    <div
                      v-if="message.text"
                      class="rounded-2xl px-4 py-2.5 text-sm leading-relaxed"
                      :class="message.senderId === myUid
                        ? 'bg-paper-pine text-white'
                        : 'border border-paper-line bg-paper-surface text-paper-ink'"
                    >
                      <p class="whitespace-pre-line break-words" v-html="formatMessageBody(message.text)" />
                    </div>
                    <ChatSharePreview
                      v-if="message.type === 'share' && message.share"
                      :share="message.share"
                      :variant="message.senderId === myUid ? 'outgoing' : 'incoming'"
                    />
                  </div>
                  <div class="flex flex-wrap items-center gap-2" :class="message.senderId === myUid ? 'justify-end' : 'justify-start'">
                    <p class="text-[11px] text-paper-subtle tabular-nums">{{ formatMessageTime(message.timestamp) }}</p>
                    <button v-if="message.text?.trim()" type="button" class="inline-flex min-h-11 items-center gap-1 rounded-full px-3 text-xs font-medium text-paper-pine hover:bg-paper-mist focus-visible:ring-2 focus-visible:ring-paper-pine" :disabled="sending" :aria-label="'引用第 ' + (index + 1) + ' 則訊息到草稿'" @click="quoteMessage(message)">
                      <svg aria-hidden="true" class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 9 4 14l5 5M4 14h11a5 5 0 0 0 5-5V5"/></svg>引用
                    </button>
                  </div>
                </div>
              </div></li>
            </ul>
          </div>

          <div v-if="readingHistory || newWhileReading" class="pointer-events-none absolute inset-x-0 bottom-3 flex justify-center px-2"><button type="button" class="pointer-events-auto btn btn-ghost min-h-11 shadow-paper flex-wrap" @click="historyQuery = ''; newWhileReading = 0; scrollMessagesToBottom('auto')">回到最新訊息<span v-if="newWhileReading" aria-live="polite" class="rounded-full bg-paper-pine px-2 py-1 text-xs text-white">{{ newWhileReading > 99 ? '99+' : newWhileReading }} 則新訊息</span></button></div>
          </div>
          <footer class="border-t border-paper-line bg-paper-surface px-4 py-3.5 sm:px-5">
            <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
              <button type="button" class="btn btn-ghost min-h-11 px-3" :aria-pressed="longComposer" @click="toggleComposerMode">{{ longComposer ? '收合長文編輯' : '展開長文編輯' }}</button>
              <span class="text-xs tabular-nums text-paper-secondary">{{ messageDraft.length }} 字元</span>
            </div>
            <form class="flex min-w-0 items-end gap-2.5" @submit.prevent="handleSend">
              <textarea
                ref="composerRef" v-model="messageDraft"
                :rows="longComposer ? 6 : 2"
                placeholder="輸入訊息…"
                aria-label="撰寫私人訊息" class="field min-w-0 flex-1 resize-none py-2.5" :class="longComposer ? 'h-40' : 'h-16'"
                @keydown.enter="handleComposerEnter"
              />
              <button
                type="submit"
                class="inline-flex min-h-11 shrink-0 items-center justify-center rounded-full bg-paper-pine px-5 py-2 text-sm font-semibold text-white transition hover:bg-paper-pine-hover disabled:cursor-not-allowed disabled:opacity-50"
                :disabled="sending || !messageDraft.trim()"
              >
                {{ sending ? '傳送中…' : '發送' }}
              </button>
            </form><p class="mt-2 text-xs text-paper-secondary">換對話保留草稿 · {{ longComposer ? 'Enter 換行 · Ctrl/⌘ + Enter 發送' : 'Enter 發送 · Shift + Enter 換行' }}</p>
          </footer>
        </template>
      </section>
    </div>
  </div>
</template>
