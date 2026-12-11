/** Chat endpoints (authenticated via the session token). */
import { apiDelete, apiGet, apiPost, buildQuery } from '@/src/lib/api'
import type { ChatMessage, ConversationItem, MessagePage, Paginated } from '@/src/types/api'

export type ListConversationsParams = {
  q?: string
  designId?: string
  peerUserId?: string
  from?: string
  to?: string
  page?: number
}

/** Conversations, newest first by `lastMessageAt` (server-sorted). */
export function listConversations(
  params?: ListConversationsParams,
  signal?: AbortSignal,
): Promise<Paginated<ConversationItem>> {
  return apiGet<Paginated<ConversationItem>>(`/conversations${buildQuery(params ?? {})}`, { signal })
}

export function getConversationMessages(
  conversationId: string,
  opts?: { cursor?: string; limit?: number; signal?: AbortSignal },
): Promise<MessagePage> {
  const { signal, ...params } = opts ?? {}
  return apiGet<MessagePage>(`/conversations/${conversationId}/messages${buildQuery(params)}`, {
    signal,
  })
}

export function sendConversationMessage(conversationId: string, body: string): Promise<ChatMessage> {
  return apiPost<ChatMessage>(`/conversations/${conversationId}/messages`, { type: 'TEXT', body })
}

export function sendImageMessage(conversationId: string, uploadId: string): Promise<ChatMessage> {
  return apiPost<ChatMessage>(`/conversations/${conversationId}/messages`, {
    type: 'IMAGE',
    imageUploadId: uploadId,
  })
}

export function sendAudioMessage(conversationId: string, uploadId: string): Promise<ChatMessage> {
  return apiPost<ChatMessage>(`/conversations/${conversationId}/messages`, {
    type: 'AUDIO',
    imageUploadId: uploadId,
  })
}

/** Marks the conversation read up to now (clears the unread badge). */
/** One of my conversations, with whether I blocked the other side. */
export function getConversation(conversationId: string, signal?: AbortSignal): Promise<{ id: string; blockedByMe?: boolean }> {
  return apiGet(`/conversations/${conversationId}`, { signal })
}

/** Reports the conversation to support (the client's QA 05.08, message 09.44). */
export function reportConversation(conversationId: string, reason?: string): Promise<{ ok: true }> {
  return apiPost(`/conversations/${conversationId}/report`, reason ? { reason } : {})
}

/** Blocks the other side: no messages either way, no new contact, until unblocked. */
export function blockConversation(conversationId: string): Promise<{ blocked: true }> {
  return apiPost(`/conversations/${conversationId}/block`, {})
}

export function unblockConversation(conversationId: string): Promise<{ blocked: false }> {
  return apiDelete(`/conversations/${conversationId}/block`)
}

export function markConversationRead(conversationId: string): Promise<{ ok: boolean }> {
  return apiPost<{ ok: boolean }>(`/conversations/${conversationId}/read`, {})
}

/** Find-or-create a conversation for a design + the other participant(s). */
export function createConversation(
  designId: string,
  participantUserIds: string[],
): Promise<ConversationItem> {
  return apiPost<ConversationItem>('/conversations', { designId, participantUserIds })
}
