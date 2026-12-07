import type { ConversationItem, Paginated } from '@/src/types/api'

/** The most inbox pages read to count unread chats (20 chats a page: the newest 100 chats). */
export const UNREAD_CHATS_MAX_PAGES = 5

/**
 * How many chats have messages I have not read: the inbox's per-chat `unreadCount`, summed by
 * chat over its pages (newest first), up to UNREAD_CHATS_MAX_PAGES pages.
 */
export async function countUnreadChats(
  loadPage: (page: number) => Promise<Paginated<ConversationItem>>,
): Promise<number> {
  let count = 0
  for (let page = 1; page <= UNREAD_CHATS_MAX_PAGES; page += 1) {
    const result = await loadPage(page)
    count += result.items.filter((conversation) => conversation.unreadCount > 0).length
    if (page >= result.pagination.totalPages) break
  }
  return count
}

/** The number on the chats tab: none when all is read, "99+" past 99. */
export function unreadChatsBadge(count: number): string | undefined {
  if (count <= 0) return undefined
  return count > 99 ? '99+' : String(count)
}
