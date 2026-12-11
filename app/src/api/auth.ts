/** Auth endpoints (anonymous — no session token required). */
import { apiDelete, apiErrorCode, apiGet, apiPatch, apiPost } from '@/src/lib/api'
import type { AuthResult, AuthTokens, GuardianScope, SafeUser } from '@/src/types/api'

/** Sign-up creates an account that must verify its e-mail before it can sign in. */
export type RegisterResult = { user: SafeUser; requiresEmailVerification: true }

export function login(email: string, password: string): Promise<AuthResult> {
  return apiPost<AuthResult>('/auth/login', { email, password }, { anonymous: true })
}

/**
 * What the sign-up screen records with a new account: the terms box (required), the version of the
 * terms the links open, and the separate marketing box (off unless ticked).
 */
export type SignUpConsent = { acceptTerms?: boolean; termsVersion?: number; marketingConsent?: boolean }

export function register(payload: {
  email: string
  password: string
  roles: Array<'DESIGNER' | 'JEWELER'>
  firstName?: string
  lastName?: string
  /** E.164; stored with the account (there is no session to send it later). */
  phone?: string
  /** YYYY-MM-DD (the client's QA 01.05). */
  birthDate?: string
  /** A minor's parent or guardian: the approval link is mailed there. */
  guardianEmail?: string
} & SignUpConsent): Promise<RegisterResult> {
  return apiPost<RegisterResult>('/auth/register', payload, { anonymous: true })
}

/** Mails a fresh verification link (always answers OK, whether or not the account exists). */
export function resendVerification(email: string): Promise<{ ok?: boolean }> {
  return apiPost('/auth/resend-verify', { email }, { anonymous: true })
}

/** Sign-in refused because the e-mail address has not been verified yet. */
export function isEmailNotVerified(err: unknown): boolean {
  return apiErrorCode(err) === 'EMAIL_NOT_VERIFIED'
}

export function forgotPassword(email: string): Promise<{ ok?: boolean }> {
  return apiPost('/auth/forgot-password', { email }, { anonymous: true })
}

export function updateMe(payload: {
  firstName?: string
  lastName?: string
  phone?: string
}): Promise<SafeUser> {
  return apiPatch<SafeUser>('/users/me', payload)
}

/** The user's settings (notifications, language, ring size system), or the defaults. */
export type UserPreferences = {
  locale: string
  preferredSizeStandard: string | null
  notifyPushEnabled: boolean
  notifyEmailEnabled: boolean
  notifyChatEnabled: boolean
  notifyMarketingEnabled: boolean
}

export function getPreferences(signal?: AbortSignal): Promise<UserPreferences> {
  return apiGet<UserPreferences>('/users/me/preferences', { signal })
}

export function updatePreferences(payload: Partial<UserPreferences>): Promise<UserPreferences> {
  return apiPatch<UserPreferences>('/users/me/preferences', payload)
}

/** What is kept about the user (QA 07.07). */
export type MyData = {
  account: { email: string; firstName: string | null; lastName: string | null; phone: string | null; createdAt: string }
  consents: Array<{ kind: string; granted: boolean; documentVersion: number | null; createdAt: string }>
  counts: { designs: number; conversations: number; subscriptions: number }
}

export function getMyData(signal?: AbortSignal): Promise<MyData> {
  return apiGet<MyData>('/users/me/data', { signal })
}

/** Deletes the account (QA 07.08): its personal data anonymized, its sessions ended. */
export function deleteAccount(): Promise<unknown> {
  return apiDelete('/users/me')
}

export function getMe(signal?: AbortSignal): Promise<SafeUser> {
  return apiGet<SafeUser>('/auth/me', { signal })
}

/** Where I stand with the terms (the client's QA 01.04, message 09.46). */
export type TermsStatus = {
  currentVersion: number | null
  acceptedVersion: number | null
  publishedAt: string | null
  changeSummary: string | null
  mustAccept: boolean
  notice: boolean
}

export function getTermsStatus(signal?: AbortSignal): Promise<TermsStatus> {
  return apiGet<TermsStatus>('/users/me/terms-status', { signal })
}

/** Accepts (or, told of it, acknowledges) the terms in force. */
export function acceptTerms(version: number): Promise<{ ok: true }> {
  return apiPost('/users/me/terms/accept', { version })
}

/** The birth date of an account that has none, given once (and a minor's parent's address). */
export function setAge(payload: { birthDate: string; guardianEmail?: string }): Promise<SafeUser> {
  return apiPatch<SafeUser>('/users/me/age', payload)
}

/** A minor asks the parent to approve a part of the app: the parent is mailed a link. */
export function requestGuardianApproval(scope: GuardianScope): Promise<{ ok: true }> {
  return apiPost('/users/me/guardian/request', { scope })
}

export function getPublicUser(
  id: string,
  signal?: AbortSignal,
): Promise<{ id: string; firstName: string | null; lastName: string | null; email: string }> {
  return apiGet(`/users/${id}`, { signal })
}

export function logout(refreshToken: string): Promise<{ ok?: boolean }> {
  return apiPost('/auth/logout', { refreshToken }, { anonymous: true, skipRefresh: true })
}

export function refreshSession(refreshToken: string): Promise<{ tokens: AuthTokens }> {
  return apiPost('/auth/refresh', { refreshToken }, { anonymous: true, skipRefresh: true })
}

export function switchRole(role: 'DESIGNER' | 'JEWELER'): Promise<AuthResult> {
  return apiPost<AuthResult>('/auth/switch-role', { role })
}

/** Adds a role to the account (idempotent); the active role does not change — see `switchRole`. */
export function addRole(role: 'DESIGNER' | 'JEWELER'): Promise<AuthResult> {
  return apiPost<AuthResult>('/auth/roles', { role })
}

/** The server reads the identity (and a verified e-mail) from the ID token only. */
export function oauthGoogle(payload: {
  idToken: string
  firstName?: string
  lastName?: string
} & SignUpConsent): Promise<AuthResult> {
  return apiPost<AuthResult>('/auth/oauth/google', payload, { anonymous: true })
}

/** POST /auth/oauth/apple — Sign in with Apple (iOS). The name is sent only on the first sign-in. */
export function oauthApple(payload: {
  idToken: string
  firstName?: string
  lastName?: string
} & SignUpConsent): Promise<AuthResult> {
  return apiPost<AuthResult>('/auth/oauth/apple', payload, { anonymous: true })
}

export function changePassword(payload: {
  currentPassword: string
  newPassword: string
}): Promise<{ ok?: boolean }> {
  return apiPatch('/users/me/password', payload)
}
