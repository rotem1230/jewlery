import { useEffect, useState } from 'react'
import { Alert, Pressable, StyleSheet, Text, View } from 'react-native'
import { blockConversation, getConversation, reportConversation, unblockConversation } from '@/src/api/chat'
import { useTranslation } from '@/src/i18n'
import { parseApiError } from '@/src/lib/api'
import { colors } from '@/src/theme/tokens'

type Props = {
  conversationId: string
  /** The chat hides its composer while I block the other side. */
  onBlockedChange: (blocked: boolean) => void
}

/**
 * The chat's fixed note and its actions (the client's QA 05.08; messages 09.25, 09.44): no card
 * details, passwords or needless sensitive details; report the conversation; block the other side
 * (and unblock).
 */
export function ChatSafetyBar({ conversationId, onBlockedChange }: Props) {
  const { t } = useTranslation()
  const [blocked, setBlocked] = useState(false)
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    let cancelled = false
    getConversation(conversationId)
      .then((conversation) => {
        if (cancelled) return
        const value = Boolean(conversation.blockedByMe)
        setBlocked(value)
        onBlockedChange(value)
      })
      .catch(() => undefined)
    return () => {
      cancelled = true
    }
    // Loaded once per conversation; the callback's identity does not matter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversationId])

  const apply = (value: boolean) => {
    setBlocked(value)
    onBlockedChange(value)
  }

  const run = async (work: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    try {
      await work()
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err))
    } finally {
      setBusy(false)
    }
  }

  const doBlock = () =>
    run(async () => {
      await blockConversation(conversationId)
      apply(true)
    })

  const onBlock = () =>
    Alert.alert(t('chatBlock'), t('chatBlockConfirm'), [
      { text: t('cancel'), style: 'cancel' },
      { text: t('chatBlock'), style: 'destructive', onPress: () => doBlock() },
    ])

  const onUnblock = () =>
    run(async () => {
      await unblockConversation(conversationId)
      apply(false)
    })

  const onReport = () =>
    Alert.alert(t('chatReport'), t('chatReportConfirm'), [
      { text: t('cancel'), style: 'cancel' },
      {
        text: t('chatReport'),
        onPress: () =>
          run(async () => {
            await reportConversation(conversationId)
            Alert.alert(t('chatReport'), t('chatReported'), [
              { text: t('close'), style: 'cancel' },
              ...(blocked ? [] : [{ text: t('chatBlock'), style: 'destructive' as const, onPress: () => doBlock() }]),
            ])
          }),
      },
    ])

  return (
    <View style={styles.bar}>
      <Text style={styles.note}>{blocked ? t('chatBlocked') : t('chatSafetyNote')}</Text>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={onReport} disabled={busy} hitSlop={8}>
          <Text style={styles.action}>{t('chatReport')}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={blocked ? onUnblock : onBlock} disabled={busy} hitSlop={8}>
          <Text style={styles.action}>{blocked ? t('chatUnblock') : t('chatBlock')}</Text>
        </Pressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  bar: {
    marginHorizontal: 16,
    marginTop: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: colors.surfaceMuted,
    gap: 6,
  },
  note: { fontFamily: 'Heebo', fontSize: 13, lineHeight: 18, color: colors.ink, textAlign: 'right', writingDirection: 'rtl' },
  actions: { flexDirection: 'row-reverse', gap: 16 },
  action: { fontFamily: 'Heebo', fontSize: 13, fontWeight: '500', color: colors.brand },
})
