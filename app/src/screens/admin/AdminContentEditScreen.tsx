import { useEffect, useState } from 'react'
import { Alert, StyleSheet, Switch, TextInput, View } from 'react-native'
import { useNavigation, useRoute } from '@react-navigation/native'
import { createContentPage, getAdminContentPage, publishContentPage, updateContentPage } from '@/src/api/admin'
import { AdminScreen, AdminText } from '@/src/components/admin/AdminLayout'
import { Button } from '@/src/components/ui/Button'
import { useAsyncData } from '@/src/hooks/useAsyncData'
import { parseApiError } from '@/src/lib/api'
import { blocksToText, textToBlocks } from '@/src/lib/cmsText'
import { useTranslation } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'

/**
 * Editing a content page (the client's images §7; QA 01.04, 09.46). A published page is never
 * changed in place: saving creates the next version — for the terms, with a summary of the change
 * and whether every user must accept it again.
 */
export function AdminContentEditScreen() {
  const { t } = useTranslation()
  const navigation = useNavigation()
  const route = useRoute()
  const pageId = (route.params as { pageId: string }).pageId
  const page = useAsyncData((signal) => getAdminContentPage(pageId, signal), { deps: [pageId] })
  const data = page.data
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [summary, setSummary] = useState('')
  const [requires, setRequires] = useState(false)
  const [busy, setBusy] = useState(false)
  // A new version already created by an attempt whose publish failed: the retry publishes it.
  const [createdId, setCreatedId] = useState<string | null>(null)
  // The fields start from the page once it loads (a failed load leaves nothing to save).
  useEffect(() => {
    if (!data) return
    setTitle(data.title)
    setBody(blocksToText(data.body))
    setSummary(data.status === 'PUBLISHED' ? '' : data.changeSummary ?? '')
    setRequires(data.status === 'PUBLISHED' ? false : data.requiresAcceptance)
  }, [data])
  const published = data?.status === 'PUBLISHED'
  const isTerms = data?.slug === 'tos'

  const save = async (publish: boolean) => {
    if (!data || busy) return
    const blocks = textToBlocks(body)
    if (!title.trim() || blocks.blocks.length === 0) {
      Alert.alert(t('authErrorTitle'), t('validationRequired'))
      return
    }
    setBusy(true)
    try {
      const fields = {
        title: title.trim(),
        body: blocks,
        ...(isTerms ? { requiresAcceptance: requires, changeSummary: summary.trim() || undefined } : {}),
      }
      let savedId: string
      if (published && createdId) {
        savedId = (await updateContentPage(createdId, fields)).id
      } else if (published) {
        savedId = (await createContentPage({ slug: data.slug, locale: data.locale, ...fields })).id
        setCreatedId(savedId)
      } else {
        savedId = (await updateContentPage(data.id, fields)).id
      }
      if (publish) await publishContentPage(savedId)
      navigation.goBack()
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <AdminScreen title={data?.title ?? t('admContent')} loading={page.loading} error={page.error} refreshing={page.refreshing} onRefresh={page.refresh} onRetry={page.retry}>
      {data ? (
        <>
          {published ? <AdminText muted>{t('admContentPublishedNote')}</AdminText> : null}
          <AdminText>{t('admContentTitle')}</AdminText>
          <TextInput testID="content-title" style={styles.input} value={title} onChangeText={setTitle} maxLength={200} />
          <AdminText>{t('admContentBody')}</AdminText>
          <TextInput testID="content-body" style={[styles.input, styles.body]} value={body} onChangeText={setBody} multiline textAlignVertical="top" />
          {isTerms ? (
            <>
              <AdminText>{t('admContentSummary')}</AdminText>
              <TextInput testID="content-summary" style={styles.input} value={summary} onChangeText={setSummary} maxLength={1000} />
              <View style={styles.row}>
                <Switch testID="content-requires" value={requires} onValueChange={setRequires} />
                <AdminText>{t('admContentRequires')}</AdminText>
              </View>
            </>
          ) : null}
          {!published ? (
            <Button testID="content-save" variant="outline" disabled={busy} onPress={() => void save(false)}>
              {t('admContentSaveDraft')}
            </Button>
          ) : null}
          <Button testID="content-publish" disabled={busy} onPress={() => void save(true)}>
            {t('admContentPublish')}
          </Button>
        </>
      ) : null}
    </AdminScreen>
  )
}

const styles = StyleSheet.create({
  input: {
    borderWidth: 1,
    borderColor: colors.borderSubtle,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    textAlign: 'right',
    writingDirection: 'rtl',
    fontFamily: 'Heebo',
    backgroundColor: colors.surface,
  },
  body: { minHeight: 280 },
  row: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
})
