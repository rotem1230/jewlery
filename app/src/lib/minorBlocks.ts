import { canSellSubscriptions } from '@/src/lib/subscriptionSales'
import { Alert, Share } from 'react-native'
import { requestGuardianApproval } from '@/src/api/auth'
import type { TranslationKey } from '@/src/i18n'
import { ApiError, apiErrorCode, parseApiError } from '@/src/lib/api'
import type { AgeStatus, GuardianScope } from '@/src/types/api'

type Translate = (key: TranslationKey) => string

/** A previous guardian approval cannot override the adult-only policy. */
export function gateFor(status: AgeStatus | undefined, termsToAccept = false): 'AGE' | 'BLOCKED' | 'TERMS' | null {
  if (status === 'UNKNOWN') return 'AGE'
  if (status === 'MINOR_PENDING' || status === 'MINOR_APPROVED') return 'BLOCKED'
  if (termsToAccept) return 'TERMS'
  return null
}

/** Mails the parent a link for `scope` and says so (or why not). */
export async function askGuardian(scope: GuardianScope, t: Translate): Promise<void> {
  try {
    await requestGuardianApproval(scope)
    Alert.alert(t('guardianTitle'), t('guardianAskSent'))
  } catch (err) {
    Alert.alert(t('authErrorTitle'), parseApiError(err))
  }
}

function scopeOf(err: unknown): GuardianScope {
  try {
    const scope = (JSON.parse((err as ApiError).body) as { scope?: unknown }).scope
    return scope === 'GALLERY' || scope === 'JEWELERS' ? scope : 'USE'
  } catch {
    return 'USE'
  }
}

/**
 * When `err` is the server refusing a minor, says it in the client's words and offers what to do
 * (messages 09.05, 09.19, 09.24, 09.28). True when it was one (and was shown).
 */
export function showMinorBlock(err: unknown, t: Translate): boolean {
  if (!(err instanceof ApiError)) return false
  const code = apiErrorCode(err)
  if (code === 'MINOR_CANNOT_PURCHASE') {
    if (!canSellSubscriptions()) {
      Alert.alert(t('guardianTitle'), t('adultOnlyAction'))
      return true
    }
    Alert.alert(t('guardianTitle'), t('minorCannotPurchase'), [
      { text: t('back'), style: 'cancel' },
      { text: t('guardianAskToBuy'), onPress: () => Share.share({ message: t('guardianAskToBuyMessage') }).catch(() => undefined) },
    ])
    return true
  }
  if (code === 'MINOR_NOT_REACHABLE') {
    Alert.alert(t('authErrorTitle'), t('minorNotReachable'))
    return true
  }
  if (code !== 'GUARDIAN_APPROVAL_REQUIRED') return false
  const scope = scopeOf(err)
  const body = scope === 'GALLERY' ? t('guardianGallery') : scope === 'JEWELERS' ? t('guardianJewelers') : t('minorNeedsGuardian')
  Alert.alert(t('guardianTitle'), body, [
    { text: t('guardianAsk'), onPress: () => askGuardian(scope, t) },
    { text: scope === 'GALLERY' ? t('guardianKeepPrivate') : t('back'), style: 'cancel' },
  ])
  return true
}
