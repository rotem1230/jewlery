import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { Search } from 'lucide-react-native'
import { ScreenTopBar } from '@/src/components/layout/ScreenTopBar'
import { ChatRow } from '@/src/components/chats/ChatRow'
import { ChatListSkeleton } from '@/src/components/chats/ChatListSkeleton'
import { ErrorState } from '@/src/components/ui/ErrorState'
import { useConversations } from '@/src/hooks/useConversations'
import { useAppSelector } from '@/src/store/hooks'
import { colors, radii, spacing } from '@/src/theme/tokens'
import { useTranslation } from '@/src/i18n'
import type { ChatsStackParamList } from '@/src/navigation/types'

type StackNav = NativeStackNavigationProp<ChatsStackParamList>

/** How close to the end of the list the next page starts loading. */
const LOAD_MORE_EDGE = 240

export function ChatsScreen() {
  const { t } = useTranslation()
  const navigation = useNavigation<StackNav>()
  const isJeweler = useAppSelector((s) => s.auth.user?.activeRole === 'JEWELER')
  // Only the search narrows the list: the filter buttons were taken off (the meeting of 7.12).
  const {
    rows,
    loading,
    refreshing,
    loadingMore,
    error,
    hasMore,
    refresh,
    retry,
    loadMore,
    query,
    setQuery,
  } = useConversations()

  const onScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { layoutMeasurement, contentOffset, contentSize } = nativeEvent
    if (layoutMeasurement.height + contentOffset.y >= contentSize.height - LOAD_MORE_EDGE) loadMore()
  }

  const showSkeleton = loading && rows.length === 0
  const showError = !loading && rows.length === 0 && error
  const narrowed = query.trim().length > 0

  return (
    <View style={styles.root}>
      <ScreenTopBar
        title={t('chats')}
        onBack={() =>
          isJeweler
            ? navigation.getParent()?.navigate('MyOrders')
            : navigation.getParent()?.navigate('Home')
        }
      />

      <View style={styles.toolbar}>
        <View style={styles.searchShadow}>
          <View style={styles.search}>
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder={t('shChatSearchPlaceholder')}
              placeholderTextColor={colors.textSecondary}
              style={styles.searchInput}
              textAlign="right"
              returnKeyType="search"
            />
            <Search size={20} color={colors.textSecondary} strokeWidth={1.5} />
          </View>
        </View>
      </View>

      <ScrollView
        style={styles.list}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
        onScroll={hasMore ? onScroll : undefined}
        scrollEventThrottle={200}
      >
        {showSkeleton ? (
          <ChatListSkeleton />
        ) : showError ? (
          <View style={styles.errorWrap}>
            <ErrorState
              title={t('commonLoadingErrorTitle')}
              message={t('commonLoadingErrorMessage')}
              retryLabel={t('commonRetry')}
              onRetry={retry}
            />
          </View>
        ) : rows.length === 0 ? (
          <Text style={styles.empty}>{t(narrowed ? 'shChatFilteredEmpty' : 'chatsEmpty')}</Text>
        ) : (
          <>
            {rows.map((item, index) => (
              <ChatRow
                key={item.id}
                name={item.name}
                design={item.design}
                preview={item.preview}
                time={item.time}
                unread={item.unread}
                avatarUri={item.avatarUri}
                showDivider={index < rows.length - 1}
                onPress={() =>
                  navigation.navigate('ChatThread', {
                    chatId: item.id,
                    title: item.name,
                    peerLastReadAt: item.peerLastReadAt,
                  })
                }
              />
            ))}
            {hasMore ? (
              <Pressable
                onPress={loadMore}
                disabled={loadingMore}
                style={styles.loadMore}
                accessibilityRole="button"
              >
                {loadingMore ? (
                  <ActivityIndicator size="small" color={colors.brand} />
                ) : (
                  <Text style={styles.loadMoreLabel}>{t('shChatLoadMore')}</Text>
                )}
              </Pressable>
            ) : null}
          </>
        )}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.homeBg,
  },
  toolbar: {
    width: '100%',
    paddingHorizontal: spacing.page,
    paddingTop: spacing.xxxl,
    paddingBottom: spacing.lg,
    gap: spacing.lg,
    alignItems: 'stretch',
  },
  searchShadow: {
    width: '100%',
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    shadowColor: '#C7C7C7',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 10,
    elevation: 4,
  },
  search: {
    width: '100%',
    minHeight: 52,
    borderRadius: radii.md,
    backgroundColor: colors.surface,
    paddingHorizontal: 16,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  searchInput: {
    flex: 1,
    fontFamily: 'Heebo',
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 22,
    color: colors.ink,
    paddingVertical: 0,
    writingDirection: 'rtl',
  },
  list: {
    flex: 1,
    backgroundColor: colors.surface,
  },
  listContent: {
    flexGrow: 1,
    paddingBottom: spacing.lg,
  },
  errorWrap: {
    paddingHorizontal: spacing.page,
    paddingTop: spacing.lg,
  },
  loadMore: {
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  loadMoreLabel: {
    fontFamily: 'Heebo',
    fontSize: 14,
    fontWeight: '500',
    color: colors.brand,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  empty: {
    paddingTop: spacing.xl,
    fontFamily: 'Heebo',
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
})
