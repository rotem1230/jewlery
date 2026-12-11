import { useEffect } from 'react'
import { createNativeStackNavigator } from '@react-navigation/native-stack'
import { useAppSelector } from '@/src/store/hooks'
import { getPreferences } from '@/src/api/auth'
import { applyAccountRingSizeSystem, ringSizeSystemStamp, setRingSizeSystem } from '@/src/lib/ringSizes'
import { AuthStack } from './AuthStack'
import { DesignerTabs } from './DesignerTabs'
import { JewelerTabs } from './JewelerTabs'
import type { RootStackParamList } from './types'
import { AccessibilityScreen } from '@/src/screens/shared/AccessibilityScreen'

const Stack = createNativeStackNavigator<RootStackParamList>()

export function RootNavigator() {
  const user = useAppSelector((s) => s.auth.user)
  const role = user?.activeRole
  // The ring size system (units) is the signed-in account's: loaded when it signs in, the Israeli
  // one again when it signs out.
  const userId = user?.id
  useEffect(() => {
    if (!userId || userId === 'demo') {
      setRingSizeSystem('IL')
      return
    }
    const stamp = ringSizeSystemStamp()
    void getPreferences()
      .then((p) => applyAccountRingSizeSystem(p.preferredSizeStandard, stamp))
      .catch(() => undefined)
  }, [userId])

  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      {!user ? (
        <Stack.Screen name="Auth" component={AuthStack} />
      ) : role === 'JEWELER' ? (
        <Stack.Screen name="JewelerMain" component={JewelerTabs} />
      ) : (
        <Stack.Screen name="DesignerMain" component={DesignerTabs} />
      )}
      {/* Opened from the accessibility icon on every header, signed in or not. */}
      <Stack.Screen name="Accessibility" component={AccessibilityScreen} />
    </Stack.Navigator>
  )
}
