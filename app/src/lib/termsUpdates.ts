import { Alert } from 'react-native'
import { acceptTerms } from '@/src/api/auth'
import type { TranslationKey } from '@/src/i18n'
import type { TermsUpdate } from '@/src/store/store'

type Translate = (key: TranslationKey) => string

/** DD.MM.YYYY (Israel time) of the date a version applies from. */
function dateOf(iso: string | null): string {
  if (!iso) return ''
  const parts = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', day: '2-digit', month: '2-digit', year: 'numeric' }).formatToParts(new Date(iso))
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? ''
  return `${get('day')}.${get('month')}.${get('year')}`
}

/** The client's message 09.46: the version, the date it applies from, and the summary of the change. */
export function termsUpdateText(update: TermsUpdate, t: Translate): string {
  return t('termsUpdateBody')
    .replace('{{version}}', String(update.version))
    .replace('{{date}}', dateOf(update.publishedAt))
    .replace('{{summary}}', update.changeSummary ?? '—')
}

/**
 * A newer version that need not be accepted again: told once — "עיון" opens the terms, "הבנתי"
 * acknowledges that version (kept, so it is not told again).
 */
export function termsNotice(update: TermsUpdate, t: Translate, onRead: () => void): void {
  Alert.alert(t('termsUpdateTitle'), termsUpdateText(update, t), [
    { text: t('termsRead'), onPress: () => onRead() },
    { text: t('termsUnderstood'), onPress: () => void acceptTerms(update.version).catch(() => undefined) },
  ])
}
