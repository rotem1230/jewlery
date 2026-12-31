// Pictures (require('./x.png')) inside an over-the-air update are kept by expo-updates under their
// hash; expo-asset points React Native's images at them. Expo's own entry loads it first; this app
// registers itself, so it loads it here (not all of 'expo', which also swaps the global fetch).
import 'expo-asset'
import 'react-native-gesture-handler'
import { AppRegistry, I18nManager } from 'react-native'
import './src/lib/displaySettings'
import App from './ScreenshotApp'
import { name as appName } from './app.json'

// Hebrew copy uses manual textAlign:'right'. Keep layout LTR so alignment is physical.
I18nManager.allowRTL(false)
I18nManager.swapLeftAndRightInRTL(false)
if (I18nManager.isRTL) {
  I18nManager.forceRTL(false)
}

AppRegistry.registerComponent(appName, () => App)
