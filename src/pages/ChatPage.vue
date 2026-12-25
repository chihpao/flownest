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
const messageDraft = ref('')
const loadingContacts = ref(false)
const loadingMessages = ref(false)
const sending = ref(false)
const chatLoginLink = computed(() => loginLocation('chat'))
const error = ref('')
const followingsLoaded = ref(false)

const messagesUnsub = ref<Unsubscribe | null>(null)
const messageListRef = ref<HTMLDivElement | null>(null)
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

const activeConversation = computed(() => conversations.value.find((c) => c.chatId === activeChatId.value) ?? null)
const activePartner = computed(() => activeConversation.value?.partner ?? null)

function toMillis(value: any): number | null {
  if (!value) return null
  if (typeof value === 'number') return value
  if (value instanceof Date) return value.getTime()
  if (value instanceof Timestamp) return value.toMillis()
  if (typeof value.toMillis === 'function') {
    try { return value.toMillis() } catch { return null }
  }
  return null
}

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
  return new Date(millis).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
}

function messagePreview(item: ConversationItem) {
  const isMine = item.lastSenderId === myUid.value
  const prefix = isMine ? '我：' : ''
  if (item.lastMessageType === 'share') {
    const base = (item.lastShare?.title ?? item.lastShare?.url ?? item.lastMessage ?? '').trim()
    if (!base) return prefix + '分享了一則內容'
    return prefix + (base.length > 42 ? `${base.slice(0, 42)}…` : base)
  }
  const message = (item.lastMessage ?? '').replace(/\s+/g, ' ').trim()
  if (!message) return prefix + '發送了一則訊息'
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
      '" target="_blank" rel="noopener noreferrer" class="underline decoration-current/60 hover:decoration-current">' +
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
  if (others.size) void ensureContacts(Array.from(others))
}

function stopMessages() {
  if (messagesUnsub.value) {
    messagesUnsub.value()
    messagesUnsub.value = null
  }
}

function resetState() {
  stopMessages()
  contactMap.value = {}
  threadMap.value = {}
  messages.value = []
  activeChatId.value = null
  followingsLoaded.value = false
}

function scrollMessagesToBottom(behavior: ScrollBehavior = 'auto') {
  nextTick(() => {
    const el = messageListRef.value
    if (!el) return
    el.scrollTo({ top: el.scrollHeight, behavior })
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
  if (activeChatId.value === chatId) return
  chatThreads.clearThreadUnread(chatId, uid)
  activeChatId.value = chatId
}

async function handleSend() {
  if (!isAuthed.value) {
    await pushLogin('chat').catch(() => {})
    return
  }
  const partner = activePartner.value
  if (!partner) return
  const text = messageDraft.value.trim()
  if (!text || sending.value) return
  sending.value = true
  error.value = ''
  try {
    let payload: SendMessageInput = text
    const url = extractFirstUrl(text)
    if (url) {
      const preview = await fetchLinkPreview(url)
      if (preview) payload = { text, type: 'share', share: preview }
    }
    await sendMessage(partner.uid, payload)
    messageDraft.value = ''
    scrollMessagesToBottom('smooth')
  } catch (err: any) {
    error.value = err?.message ?? String(err)
  } finally {
    sending.value = false
  }
}

watch(myUid, (uid) => {
  resetState()
  if (!uid) return
  void loadFollowings()
}, { immediate: true })

watch(() => chatThreads.threads, (items) => {
  applyThreads(items)
}, { immediate: true })

watch(() => chatThreads.error, (message) => {
  if (message) error.value = message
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
  const uid = myUid.value
  loadingMessages.value = false
  if (!chatId || !uid) return
  error.value = ''
  loadingMessages.value = true
  chatThreads.clearThreadUnread(chatId, uid)
  messagesUnsub.value = listenToMessages(chatId, (items) => {
    messages.value = items
    loadingMessages.value = false
    scrollMessagesToBottom('auto')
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

    <div class="grid gap-5 lg:grid-cols-[minmax(0,290px)_minmax(0,1fr)]">
      <!-- Contacts / Threads -->
      <aside class="paper-card p-4">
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

        <ul v-else-if="conversations.length" class="mt-3 space-y-1.5">
          <li v-for="conversation in conversations" :key="conversation.chatId">
            <button
              type="button"
              class="flex min-h-[56px] w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition"
              :class="conversation.chatId === activeChatId
                ? 'bg-paper-pine text-white'
                : 'hover:bg-paper-muted'"
              @click="selectConversation(conversation.partner.uid)"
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
        </ul>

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
      <section class="paper-card flex min-h-[420px] flex-col overflow-hidden">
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
              <p class="truncate text-sm font-semibold text-paper-ink">{{ activePartner.displayName }}</p>
              <p class="text-xs text-paper-subtle">保持專注，也別忘了適時休息。</p>
            </div>
          </header>

          <div ref="messageListRef" class="flex-1 space-y-3 overflow-y-auto bg-paper-soft/50 px-5 py-5">
            <div v-if="loadingMessages" class="grid min-h-[180px] place-content-center text-sm text-paper-subtle">
              載入訊息中…
            </div>

            <div v-else-if="messages.length === 0" class="grid min-h-[180px] place-content-center text-center text-sm text-paper-subtle">
              開始第一則訊息，打個招呼吧。
            </div>

            <ul v-else class="space-y-3">
              <li
                v-for="message in messages"
                :key="message.id"
                class="flex"
                :class="message.senderId === myUid ? 'justify-end' : 'justify-start'"
              >
                <div class="max-w-[78%] space-y-1">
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
                  <p
                    class="text-[11px] text-paper-subtle tabular-nums"
                    :class="message.senderId === myUid ? 'text-right' : 'text-left'"
                  >
                    {{ formatMessageTime(message.timestamp) }}
                  </p>
                </div>
              </li>
            </ul>
          </div>

          <footer class="border-t border-paper-line bg-paper-surface px-4 py-3.5 sm:px-5">
            <form class="flex items-end gap-2.5" @submit.prevent="handleSend">
              <textarea
                v-model="messageDraft"
                rows="2"
                placeholder="輸入訊息…"
                class="field h-16 flex-1 resize-none py-2.5"
                @keydown.enter.exact.prevent="handleSend"
              />
              <button
                type="submit"
                class="inline-flex min-h-[42px] shrink-0 items-center justify-center rounded-full bg-paper-pine px-5 py-2 text-sm font-semibold text-white transition hover:bg-paper-pine-hover disabled:cursor-not-allowed disabled:opacity-50"
                :disabled="sending || !messageDraft.trim()"
              >
                {{ sending ? '傳送中…' : '發送' }}
              </button>
            </form>
          </footer>
        </template>
      </section>
    </div>
  </div>
</template>
