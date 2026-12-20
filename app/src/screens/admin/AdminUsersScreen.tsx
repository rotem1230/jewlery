import { useCallback, useRef, useState } from 'react'
import { StyleSheet, TextInput, View } from 'react-native'
import { useFocusEffect, useNavigation } from '@react-navigation/native'
import { listAdminUsers } from '@/src/api/admin'
import { adminAgeLabel, adminRoleNames, AdminCard, AdminScreen, AdminText, AdminTitle } from '@/src/components/admin/AdminLayout'
import { Button } from '@/src/components/ui/Button'
import { useAsyncData } from '@/src/hooks/useAsyncData'
import { useTranslation } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'

/** The admin's users (the client's QA 08.01; images §7 "manage users"): search, open one. */
export function AdminUsersScreen() {
  const { t } = useTranslation()
  const navigation = useNavigation()
  const [draft, setDraft] = useState('')
  const [q, setQ] = useState('')
  // Pages loaded so far (30 each): "more" loads the next.
  const [pages, setPages] = useState(1)
  const users = useAsyncData(
    async (signal) => {
      const loaded = await Promise.all(Array.from({ length: pages }, (_, i) => listAdminUsers({ q: q || undefined, page: i + 1 }, signal)))
      return { items: loaded.flatMap((page) => page.items), total: loaded[0]?.pagination.total ?? 0 }
    },
    { deps: [q, pages] },
  )
  const opened = useRef(false)
  const { refresh } = users
  useFocusEffect(useCallback(() => {
    if (opened.current) void refresh()
    opened.current = true
  }, [refresh]))
  const items = users.data?.items ?? []
  const search = () => {
    setPages(1)
    setQ(draft.trim())
  }
  return (
    <AdminScreen title={t('admUsers')} loading={users.loading} error={users.error} refreshing={users.refreshing} onRefresh={users.refresh} onRetry={users.retry}>
      <View style={styles.search}>
        <TextInput
          testID="admin-users-search"
          style={styles.input}
          placeholder={t('admUsersSearch')}
          autoCapitalize="none"
          autoCorrect={false}
          value={draft}
          onChangeText={setDraft}
          onSubmitEditing={search}
        />
        <Button testID="admin-users-go" size="sm" onPress={search}>
          {t('admSearch')}
        </Button>
      </View>
      {items.length === 0 ? <AdminText muted>{t('admEmpty')}</AdminText> : null}
      {items.map((user) => (
        <AdminCard key={user.id} onPress={() => (navigation as { navigate: (screen: string, params: object) => void }).navigate('AdminUser', { userId: user.id })}>
          <AdminTitle>{user.name ?? user.email}</AdminTitle>
          <AdminText>{user.email}</AdminText>
          <AdminText muted>{[adminRoleNames(user.roles), user.status === 'SUSPENDED' ? t('admSuspended') : null, adminAgeLabel(user.ageStatus)].filter(Boolean).join(' · ')}</AdminText>
        </AdminCard>
      ))}
      {items.length < (users.data?.total ?? 0) ? (
        <Button testID="admin-users-more" variant="outline" size="sm" onPress={() => setPages((n) => n + 1)}>
          {`${items.length} / ${users.data?.total ?? 0}`}
        </Button>
      ) : null}
    </AdminScreen>
  )
}

const styles = StyleSheet.create({
  search: { flexDirection: 'row-reverse', gap: 8, alignItems: 'center' },
  input: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    textAlign: 'right',
    fontFamily: 'Heebo',
    backgroundColor: colors.surface,
  },
})
