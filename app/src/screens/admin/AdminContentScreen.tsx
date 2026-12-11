import { useCallback } from 'react'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import { listContentPages } from '@/src/api/admin'
import { AdminCard, AdminScreen, AdminText, AdminTitle } from '@/src/components/admin/AdminLayout'
import { useAsyncData } from '@/src/hooks/useAsyncData'
import { useTranslation } from '@/src/i18n'

/** The content pages and their versions (the client's images §7: about, FAQ, terms). */
export function AdminContentScreen() {
  const { t } = useTranslation()
  const navigation = useNavigation()
  const pages = useAsyncData((signal) => listContentPages(signal))
  // Back from editing: the new version shows.
  const refresh = pages.refresh
  useFocusEffect(
    useCallback(() => {
      void refresh()
    }, [refresh]),
  )
  return (
    <AdminScreen title={t('admContent')} loading={pages.loading} error={pages.error} refreshing={pages.refreshing} onRefresh={pages.refresh} onRetry={pages.retry}>
      {(pages.data ?? []).length === 0 ? <AdminText muted>{t('admEmpty')}</AdminText> : null}
      {(pages.data ?? []).map((page) => (
        <AdminCard key={page.id} onPress={() => (navigation as { navigate: (screen: string, params: object) => void }).navigate('AdminContentEdit', { pageId: page.id })}>
          <AdminTitle>{page.title}</AdminTitle>
          <AdminText muted>{[page.slug, page.locale, `v${page.version}`, page.status === 'PUBLISHED' ? t('admContentPublished') : page.status === 'ARCHIVED' ? t('admContentArchived') : t('admContentDraft')].join(' · ')}</AdminText>
        </AdminCard>
      ))}
    </AdminScreen>
  )
}
