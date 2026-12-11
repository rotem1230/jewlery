import './global.css'
import { useEffect, useState } from 'react'
import { AppState, StatusBar, View } from 'react-native'
import { NavigationContainer } from '@react-navigation/native'
import { GestureHandlerRootView } from 'react-native-gesture-handler'
import { SafeAreaProvider } from 'react-native-safe-area-context'
import { StoreProvider } from '@/src/store/Provider'
import { RootNavigator } from '@/src/navigation/RootNavigator'
import { navigationRef } from '@/src/navigation/navigationRef'
import { warmUpBackend } from '@/src/lib/api'
import { setAccessibilityOpener } from '@/src/lib/accessibilityLink'
import { colors } from '@/src/theme/tokens'
import { applyStoredLocale } from '@/src/lib/appLocale'
import { analytics } from '@/src/lib/analytics'

export default function App() {
  // The language chosen in the settings is set before any screen reads its texts.
  const [localeReady, setLocaleReady] = useState(false)
  useEffect(() => {
    // At most a second: a storage that does not answer leaves the app in Hebrew, not blank.
    const timer = setTimeout(() => setLocaleReady(true), 1000)
    void applyStoredLocale().finally(() => {
      clearTimeout(timer)
      setLocaleReady(true)
    })
    return () => clearTimeout(timer)
  }, [])

  // The hosted API sleeps when idle: start waking it while the session is being restored.
  useEffect(() => {
    void warmUpBackend()
  }, [])

  // What the app reports (the client's images §8): app opens and screens viewed, sent every half
  // minute and when the app goes to the background.
  useEffect(() => {
    analytics.track('app_open')
    const timer = setInterval(() => void analytics.flush(), 30_000)
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') analytics.track('app_open')
      else if (state === 'background') void analytics.flush()
    })
    return () => {
      clearInterval(timer)
      sub.remove()
    }
  }, [])

  // The accessibility icon on every header opens the accessibility page.
  useEffect(() => {
    setAccessibilityOpener(() => {
      if (navigationRef.isReady()) navigationRef.navigate('Accessibility')
    })
    return () => setAccessibilityOpener(null)
  }, [])

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StoreProvider>
          <StatusBar barStyle="dark-content" backgroundColor={colors.surface} />
          <NavigationContainer
            ref={navigationRef}
            onReady={() => {
              const name = navigationRef.getCurrentRoute()?.name
              if (name) analytics.screen(name)
            }}
            onStateChange={() => {
              const name = navigationRef.getCurrentRoute()?.name
              if (name) analytics.screen(name)
            }}
          >
            <View style={{ flex: 1 }}>{localeReady ? <RootNavigator /> : null}</View>
          </NavigationContainer>
        </StoreProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  )
}
