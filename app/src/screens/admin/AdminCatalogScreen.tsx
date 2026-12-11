import { useState } from 'react'
import { Alert, Switch, View } from 'react-native'
import { listAdminCatalog, setCatalogActive, type CatalogKind } from '@/src/api/admin'
import { AdminCard, AdminChips, AdminScreen, AdminText } from '@/src/components/admin/AdminLayout'
import { useAsyncData } from '@/src/hooks/useAsyncData'
import { parseApiError } from '@/src/lib/api'
import { useTranslation } from '@/src/i18n'

/** Hiding a component that is not available (the client's images §7): it leaves the design tools. */
export function AdminCatalogScreen() {
  const { t } = useTranslation()
  const [kind, setKind] = useState<CatalogKind>('stones')
  const rows = useAsyncData((signal) => listAdminCatalog(kind, signal), { deps: [kind] })
  const [pending, setPending] = useState<string | null>(null)
  const options: Array<{ key: CatalogKind; label: string }> = [
    { key: 'stones', label: t('admCatalogStones') },
    { key: 'metals', label: t('admCatalogMetals') },
    { key: 'settings', label: t('admCatalogSettings') },
    { key: 'elements', label: t('admCatalogElements') },
    { key: 'finish-types', label: t('admCatalogFinishes') },
  ]

  const toggle = async (id: string, isActive: boolean) => {
    if (pending) return
    setPending(id)
    try {
      await setCatalogActive(kind, id, isActive)
      await rows.refresh()
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err))
    } finally {
      setPending(null)
    }
  }

  return (
    <AdminScreen title={t('admCatalog')} loading={rows.loading} error={rows.error} refreshing={rows.refreshing} onRefresh={rows.refresh} onRetry={rows.retry}>
      <AdminChips options={options} value={kind} onChange={setKind} />
      <AdminCard>
        {(rows.data ?? []).map((row) => (
          <View key={row.id} style={{ flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between' }}>
            <AdminText muted={!row.isActive}>{row.labelHe}</AdminText>
            <Switch testID={`catalog-${row.id}`} value={row.isActive} disabled={pending !== null} onValueChange={(next) => void toggle(row.id, next)} />
          </View>
        ))}
      </AdminCard>
    </AdminScreen>
  )
}
