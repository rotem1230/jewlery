import { useEffect, useRef, useState } from 'react'
import { Alert, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native'
import * as Updates from 'expo-updates'
import { useNavigation } from '@react-navigation/native'
import type { NativeStackNavigationProp } from '@react-navigation/native-stack'
import { ChevronLeft, User } from 'lucide-react-native'
import { HomeHeader } from '@/src/components/home/HomeHeader'
import { Field } from '@/src/components/ui/Field'
import { PhoneField } from '@/src/components/auth/PhoneField'
import { Button } from '@/src/components/ui/Button'
import { colors } from '@/src/theme/tokens'
import { useTranslation } from '@/src/i18n'
import { useAppDispatch, useAppSelector } from '@/src/store/hooks'
import { listDesigns } from '@/src/api/designs'
import { listConversations } from '@/src/api/chat'
import { changePassword, deleteAccount, getMe, login, logout, updateMe } from '@/src/api/auth'
import { useAsyncData } from '@/src/hooks/useAsyncData'
import { displayName as formatDisplayName, splitFullName } from '@/src/lib/format'
import { parseApiError } from '@/src/lib/api'
import { profileMenuItems, roleToAdd, roleToSwitch, type MarketplaceRole, type ProfileMenuItem } from '@/src/lib/accountRoles'
import { sessionFromAuth } from '@/src/lib/session'
import { passwordIssue, toE164Phone } from '@/src/lib/validation'
import { addAccountRole, switchAccountRole } from '@/src/store/authActions'
import { clearSession, setSession } from '@/src/store/store'
import type { ProfileStackParamList } from '@/src/navigation/types'

type ProfileNav = NativeStackNavigationProp<ProfileStackParamList, 'ProfileHome'>

/** The app in the stores: Google Play by its id; the App Store's id is set once the app is published there. */
const ANDROID_PACKAGE = 'com.malinvoskyapp'
const APP_STORE_ID = ''
const PLAY_URL = `https://play.google.com/store/apps/details?id=${ANDROID_PACKAGE}`

/**
 * Figma פרופיל מעצב — curved header + avatar, stats, menu, logout.
 */
export function ProfileScreen() {
  const { t } = useTranslation()
  const navigation = useNavigation<ProfileNav>()
  const user = useAppSelector((s) => s.auth.user)
  const accessToken = useAppSelector((s) => s.auth.accessToken)
  const refreshToken = useAppSelector((s) => s.auth.refreshToken)
  const dispatch = useAppDispatch()

  const isJeweler = user?.activeRole === 'JEWELER'
  const menuItems = profileMenuItems(user?.activeRole, user?.roles)
  const isDemo = user?.id === 'demo'
  const displayName = isDemo
    ? t(isJeweler ? 'profileDemoNameJeweler' : 'profileDemoName')
    : formatDisplayName(user?.firstName, user?.lastName, t('profile'))
  const displayEmail = isDemo
    ? t(isJeweler ? 'profileDemoEmailJeweler' : 'profileDemoEmail')
    : (user?.email ?? '')

  const [fullName, setFullName] = useState(
    [user?.firstName, user?.lastName].filter(Boolean).join(' '),
  )
  const [phone, setPhone] = useState('')
  const [phoneError, setPhoneError] = useState<string>()
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [passwordError, setPasswordError] = useState<string>()
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (isDemo) return
    void getMe()
      .then((me) => {
        setFullName([me.firstName, me.lastName].filter(Boolean).join(' '))
        if (me.phone) setPhone(me.phone.replace(/^\+972/, ''))
      })
      .catch(() => undefined)
  }, [isDemo, accessToken])

  const designsQuery = useAsyncData(
    (signal) => listDesigns(undefined, signal),
    { deps: [accessToken], immediate: !isJeweler && !isDemo },
  )
  const chatsQuery = useAsyncData(
    (signal) => listConversations(undefined, signal),
    { deps: [accessToken], immediate: !isJeweler && !isDemo },
  )
  const designsCount = designsQuery.data?.tabCounts.all ?? designsQuery.data?.pagination.total ?? 0
  const dealsCount = chatsQuery.data?.pagination.total ?? 0

  const onSaveAccount = async () => {
    const e164 = phone.trim() ? toE164Phone(phone) : null
    if (phone.trim() && !e164) {
      setPhoneError(t('validationPhone'))
      return
    }
    if (!user || !accessToken || !refreshToken) return
    setBusy(true)
    try {
      const { firstName, lastName } = splitFullName(fullName)
      const updated = await updateMe({
        firstName: firstName || undefined,
        lastName,
        phone: e164 ?? undefined,
      })
      dispatch(
        setSession({
          user: {
            id: updated.id,
            email: updated.email,
            firstName: updated.firstName,
            lastName: updated.lastName,
            roles: updated.roles as typeof user.roles,
            activeRole: updated.activeRole as typeof user.activeRole,
          },
          accessToken,
          refreshToken,
        }),
      )
      Alert.alert(t('profileAccountSave'), t('profileAccountSaved'))
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err))
    } finally {
      setBusy(false)
    }
  }

  const otherRole = roleToSwitch(user)
  // PRD 5.1: a designer can also become a jeweler (and the other way round) at any time.
  const addableRole = isDemo || !user ? null : roleToAdd(user.roles)

  const switchTo = (role: MarketplaceRole) => {
    setBusy(true)
    dispatch(switchAccountRole(role))
      .catch((err: unknown) => Alert.alert(t('authErrorTitle'), parseApiError(err)))
      .finally(() => setBusy(false))
  }

  const onSwitchRole = () => {
    if (otherRole) switchTo(otherRole)
  }

  const addRoleToAccount = (role: MarketplaceRole) => {
    setBusy(true)
    dispatch(addAccountRole(role))
      .then(() => {
        // The active role stays as it was; switching now is offered, never forced.
        Alert.alert(t('shProfileRoleAddedTitle'), t('shProfileRoleAddedBody'), [
          { text: t('shProfileSwitchLater'), style: 'cancel' },
          { text: t('shProfileSwitchNow'), onPress: () => switchTo(role) },
        ])
      })
      .catch((err: unknown) => Alert.alert(t('authErrorTitle'), parseApiError(err)))
      .finally(() => setBusy(false))
  }

  const onAddRole = () => {
    if (!addableRole) return
    Alert.alert(
      t('shProfileJoinConfirmTitle'),
      t(addableRole === 'JEWELER' ? 'shProfileJoinConfirmJeweler' : 'shProfileJoinConfirmDesigner'),
      [
        { text: t('cancel'), style: 'cancel' },
        { text: t('shProfileJoinConfirmCta'), onPress: () => addRoleToAccount(addableRole) },
      ],
    )
  }

  const onChangePassword = async () => {
    const issue = passwordIssue(newPassword)
    if (!currentPassword.trim()) {
      setPasswordError(t('validationRequired'))
      return
    }
    if (issue === 'empty' || issue === 'short' || issue === 'letter' || issue === 'number') {
      setPasswordError(t('authPasswordTooShort'))
      return
    }
    if (!user?.email) return
    setBusy(true)
    try {
      await changePassword({ currentPassword, newPassword })
      const result = await login(user.email, newPassword)
      dispatch(setSession(sessionFromAuth(result)))
      setCurrentPassword('')
      setNewPassword('')
      setPasswordError(undefined)
      Alert.alert(t('profileChangePassword'), t('profilePasswordChanged'))
    } catch (err) {
      Alert.alert(t('authErrorTitle'), parseApiError(err))
    } finally {
      setBusy(false)
    }
  }

  const scrollRef = useRef<ScrollView>(null)

  /**
   * Deleting the account (QA 07.08; the client's messages 09.38 and 09.39): first that it does not
   * by itself cancel a store subscription (with the way to it), then the request received, signed out.
   */
  const onDeleteAccount = () => {
    Alert.alert(t('deleteAccountTitle'), t('deleteAccountBody'), [
      { text: t('deleteAccountManage'), onPress: () => navigation.navigate('Pricing') },
      {
        text: t('deleteAccountContinue'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setBusy(true)
            try {
              await deleteAccount()
              // Signed out at once (a deleted account must not be restored if the app closes now);
              // the message is the system's, it stays over the sign-in screen.
              dispatch(clearSession())
              Alert.alert(t('deleteAccountTitle'), t('deleteAccountDone'))
            } catch (err) {
              Alert.alert(t('authErrorTitle'), parseApiError(err))
            } finally {
              setBusy(false)
            }
          })()
        },
      },
      { text: t('deleteAccountBack'), style: 'cancel' },
    ])
  }

  /** What a menu item does (the client's settings menu, images §4). */
  const onMenu = (item: ProfileMenuItem) => {
    // While an account action runs (a deletion), the menu waits.
    if (busy) return
    if (item.route) {
      // A profile-stack screen without params (the menu's routes are typed so); the overloads of
      // navigate do not take the union itself.
      ;(navigation.navigate as (screen: string) => void)(item.route)
      return
    }
    if (item.tab) {
      navigation.getParent()?.navigate(item.tab)
      return
    }
    switch (item.action) {
      case 'profile':
        scrollRef.current?.scrollTo({ y: 0, animated: true })
        return
      case 'shareApp':
        void Share.share({ message: `${t('shareAppMessage')}\n${PLAY_URL}` }).catch(() => undefined)
        return
      case 'rateUs':
        if (Platform.OS === 'android') void Linking.openURL(`market://details?id=${ANDROID_PACKAGE}`).catch(() => Linking.openURL(PLAY_URL))
        else if (APP_STORE_ID) void Linking.openURL(`itms-apps://apps.apple.com/app/id${APP_STORE_ID}?action=write-review`)
        else Alert.alert(t('settingsRateUs'), t('rateUsSoon'))
        return
      case 'appVersion': {
        const update = Updates.updateId ? ` · ${Updates.updateId.slice(0, 8)}` : ''
        Alert.alert(t('settingsAppVersion'), `${Updates.runtimeVersion ?? ''}${update}`)
        return
      }
      case 'deleteAccount':
        onDeleteAccount()
        return
    }
  }

  const onLogout = async () => {
    const token = refreshToken
    dispatch(clearSession())
    if (token && token !== 'demo') {
      try {
        await logout(token)
      } catch {
        /* session already cleared */
      }
    }
  }

  return (
    <View style={styles.root}>
      <HomeHeader
        backdropColor="#EDF3FA"
        showLogo={false}
        center={
          <View style={styles.avatar}>
            <User size={40} color={colors.textInverse} strokeWidth={1.75} />
          </View>
        }
      />

      <ScrollView
        ref={scrollRef}
        style={styles.flex}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.column}>
          <View style={styles.identity}>
            <Text style={styles.name}>{displayName}</Text>
            <Text style={styles.email}>{displayEmail}</Text>
          </View>

          {isDemo ? null : (
            <View style={styles.accountForm}>
              <Field label={t('fullName')} value={fullName} onChangeText={setFullName} />
              <PhoneField
                label={t('phone')}
                value={phone}
                error={phoneError}
                onChangeText={(value) => {
                  setPhone(value)
                  setPhoneError(undefined)
                }}
              />
              <Button fullWidth disabled={busy} onPress={() => void onSaveAccount()}>
                {t('profileAccountSave')}
              </Button>
              <Field
                label={t('profileCurrentPassword')}
                value={currentPassword}
                onChangeText={(value) => {
                  setCurrentPassword(value)
                  setPasswordError(undefined)
                }}
                secureTextEntry
                autoCapitalize="none"
              />
              <Field
                label={t('profileNewPassword')}
                value={newPassword}
                error={passwordError}
                onChangeText={(value) => {
                  setNewPassword(value)
                  setPasswordError(undefined)
                }}
                secureTextEntry
                autoCapitalize="none"
              />
              <Button fullWidth disabled={busy} onPress={() => void onChangePassword()}>
                {t('profileChangePassword')}
              </Button>
              {otherRole ? (
                <Button fullWidth disabled={busy} onPress={onSwitchRole}>
                  {t(otherRole === 'JEWELER' ? 'profileSwitchToJeweler' : 'profileSwitchToDesigner')}
                </Button>
              ) : null}
              {addableRole ? (
                <Button fullWidth variant="outline" disabled={busy} onPress={onAddRole}>
                  {t(addableRole === 'JEWELER' ? 'shProfileJoinAsJeweler' : 'shProfileJoinAsDesigner')}
                </Button>
              ) : null}
            </View>
          )}

          {isJeweler ? null : (
            <View style={styles.statsRow}>
              <View style={styles.statCard}>
                <Text style={styles.statValue}>{isDemo ? '3' : String(dealsCount)}</Text>
                <Text style={styles.statLabel}>{t('profileStatDeals')}</Text>
              </View>
              <View style={styles.statCard}>
                <Text style={styles.statValue}>{isDemo ? '5' : String(designsCount)}</Text>
                <Text style={styles.statLabel}>{t('profileStatDesigns')}</Text>
              </View>
            </View>
          )}

          <View style={styles.menu}>
            {menuItems.map((item) => (
              <Pressable
                key={item.id}
                onPress={() => onMenu(item)}
                style={({ pressed }) => pressed && styles.pressed}
                accessibilityRole="button"
              >
                {/* The row is laid out by a plain View: NativeWind drops a Pressable style
                    function, which left the chevron stacked above its label. */}
                <View style={styles.menuRow}>
                  <View style={styles.chevronSlot}>
                    <ChevronLeft size={20} color="#767686" strokeWidth={1.75} />
                  </View>
                  <Text style={[styles.menuLabel, item.danger && styles.menuDanger]}>{t(item.labelKey)}</Text>
                </View>
              </Pressable>
            ))}
          </View>

          <Pressable
            onPress={() => void onLogout()}
            style={({ pressed }) => [styles.logoutPressable, pressed && styles.pressed]}
            accessibilityRole="button"
          >
            <Text style={styles.logout}>{t('logout')}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#EDF3FA',
  },
  flex: {
    flex: 1,
  },
  content: {
    flexGrow: 1,
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 32,
  },
  column: {
    width: '100%',
    maxWidth: 343,
    alignItems: 'center',
    gap: 28,
  },
  avatar: {
    width: 88,
    height: 88,
    marginTop: 40,
    borderRadius: 44,
    backgroundColor: colors.brand,
    borderWidth: 3,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  identity: {
    width: '100%',
    alignItems: 'center',
    gap: 6,
  },
  accountForm: {
    width: '100%',
    gap: 16,
  },
  name: {
    fontFamily: 'Heebo',
    fontSize: 22,
    fontWeight: '700',
    lineHeight: 28,
    color: colors.ink,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  email: {
    fontFamily: 'Heebo',
    fontSize: 14,
    fontWeight: '400',
    lineHeight: 20,
    color: '#767686',
    textAlign: 'center',
  },
  statsRow: {
    width: '100%',
    flexDirection: 'row',
    gap: 12,
  },
  statCard: {
    flex: 1,
    minHeight: 88,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 16,
    paddingHorizontal: 8,
    gap: 4,
  },
  statValue: {
    fontFamily: 'Heebo',
    fontSize: 28,
    fontWeight: '700',
    lineHeight: 34,
    color: colors.ink,
    textAlign: 'center',
  },
  statLabel: {
    fontFamily: 'Heebo',
    fontSize: 13,
    fontWeight: '400',
    lineHeight: 18,
    color: colors.ink,
    textAlign: 'center',
    writingDirection: 'rtl',
  },
  menu: {
    width: '100%',
    gap: 0,
  },
  pressed: {
    opacity: 0.75,
  },
  menuRow: {
    width: '100%',
    minHeight: 48,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 12,
  },
  chevronSlot: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuLabel: {
    flex: 1,
    fontFamily: 'Heebo',
    fontSize: 16,
    fontWeight: '400',
    lineHeight: 22,
    color: colors.ink,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
  logoutPressable: {
    width: '100%',
    paddingVertical: 12,
    alignItems: 'stretch',
  },
  menuDanger: {
    color: '#C0392B',
  },
  logout: {
    width: '100%',
    fontFamily: 'Heebo',
    fontSize: 16,
    fontWeight: '600',
    lineHeight: 22,
    color: colors.ink,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
})
