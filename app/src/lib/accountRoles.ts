/** Account roles on the profile screen: expanding (PRD 5.1), switching, and the per-role menu. */
import type { UserRole } from '@/src/constants/roles'
import type { TranslationKey } from '@/src/i18n'
import type { ProfileStackParamList } from '@/src/navigation/types'

/** A role a user can take on themselves (the server refuses ADMIN). */
export type MarketplaceRole = 'DESIGNER' | 'JEWELER'

/** The marketplace role the account does not hold yet, if it holds exactly one of them. */
export function roleToAdd(roles: readonly UserRole[]): MarketplaceRole | null {
  const designer = roles.includes('DESIGNER')
  const jeweler = roles.includes('JEWELER')
  if (designer && !jeweler) return 'JEWELER'
  if (jeweler && !designer) return 'DESIGNER'
  return null
}

/** The other marketplace role to switch to, when the account holds both. */
export function roleToSwitch(
  user: { roles: readonly UserRole[]; activeRole: UserRole } | null | undefined,
): MarketplaceRole | null {
  if (!user?.roles.includes('DESIGNER') || !user.roles.includes('JEWELER')) return null
  return user.activeRole === 'JEWELER' ? 'DESIGNER' : 'JEWELER'
}

type NoParamProfileRoute = {
  [K in keyof ProfileStackParamList]: undefined extends ProfileStackParamList[K] ? K : never
}[keyof ProfileStackParamList]

/** What a menu item does when it is not a screen of the profile stack. */
export type ProfileMenuAction = 'profile' | 'shareApp' | 'rateUs' | 'appVersion' | 'deleteAccount'

export type ProfileMenuItem = {
  id: string
  labelKey: TranslationKey
  /** A screen of the profile stack. */
  route?: NoParamProfileRoute
  /** A tab of the designer's app. */
  tab?: 'MyDesigns'
  action?: ProfileMenuAction
  /** Shown in red (deleting the account). */
  danger?: boolean
}

/**
 * The settings menu, in the order of the client's list (images §4): the profile, the designer's
 * designs, the subscription, the designer's AI renders left, notifications, language, units, the
 * guide, questions, contact, about, privacy, terms, sharing and rating the app, its version, and
 * deleting the account (in red). Favourites are not built yet. An admin's account begins with the
 * admin screens; a jeweler's has no designs or renders of a designer.
 */
export function profileMenuItems(activeRole: UserRole | undefined, roles: readonly UserRole[] = []): ProfileMenuItem[] {
  const designer = activeRole !== 'JEWELER'
  const admin: ProfileMenuItem[] = roles.includes('ADMIN') ? [{ id: 'admin', labelKey: 'profileAdmin', route: 'AdminHome' }] : []
  const items: Array<ProfileMenuItem | null> = [
    { id: 'profile', labelKey: 'settingsProfile', action: 'profile' },
    designer ? { id: 'myDesigns', labelKey: 'settingsMyDesigns', tab: 'MyDesigns' } : null,
    { id: 'subscription', labelKey: 'settingsSubscription', route: 'Pricing' },
    designer ? { id: 'renderBalance', labelKey: 'settingsRenderBalance', route: 'RenderBalance' } : null,
    { id: 'notifications', labelKey: 'settingsNotifications', route: 'NotificationSettings' },
    { id: 'language', labelKey: 'settingsLanguage', route: 'LanguageSettings' },
    { id: 'units', labelKey: 'settingsUnits', route: 'UnitSettings' },
    { id: 'userGuide', labelKey: 'settingsUserGuide', route: 'UserGuide' },
    { id: 'faq', labelKey: 'profileFaq', route: 'Faq' },
    { id: 'contact', labelKey: 'settingsContact', route: 'ContactSupport' },
    { id: 'about', labelKey: 'settingsAbout', route: 'About' },
    { id: 'privacy', labelKey: 'settingsPrivacy', route: 'PrivacyCenter' },
    { id: 'terms', labelKey: 'settingsTerms', route: 'Terms' },
    { id: 'shareApp', labelKey: 'settingsShareApp', action: 'shareApp' },
    { id: 'rateUs', labelKey: 'settingsRateUs', action: 'rateUs' },
    { id: 'appVersion', labelKey: 'settingsAppVersion', action: 'appVersion' },
    { id: 'deleteAccount', labelKey: 'settingsDeleteAccount', action: 'deleteAccount', danger: true },
  ]
  return [...admin, ...items.filter((item): item is ProfileMenuItem => item !== null)]
}
