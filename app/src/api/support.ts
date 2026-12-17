import { apiPost } from '@/src/lib/api'

export type SupportRequest = { name: string; phone: string; email: string; message: string }

/** The contact form, to the support mailbox (POST /support/requests; at most five an hour). */
export function sendSupportRequest(request: SupportRequest): Promise<{ id: string }> {
  return apiPost<{ id: string }>('/support/requests', request)
}
