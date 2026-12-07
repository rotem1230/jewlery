/**
 * Pictures inside the app (the home hero ring, the logo, the category art) load when the app runs
 * an over-the-air update. expo-updates keeps an update's files by hash (its `localAssets`); only
 * expo-asset's source transformer points React Native's images at them, and Expo's own entry loads
 * it first. Without it the home hero card showed only its purple fade on white (7.12).
 */
const mockUpdateFile = 'file:///data/user/0/com.malinvoskyapp/files/.expo-internal/hero-ring-hash.png'

// The app runs a downloaded update: expo-updates is on and lists the update's files by hash.
jest.mock('expo-modules-core', () => ({
  Platform: { OS: 'android' },
  requireOptionalNativeModule: (name: string) =>
    name === 'ExpoUpdates'
      ? { isEnabled: true, isUsingEmbeddedAssets: false, localAssets: { 'hero-ring-hash': mockUpdateFile } }
      : null,
  requireNativeModule: (name: string) => {
    if (name === 'ExpoGo') throw new Error('not Expo Go')
    return {}
  },
}))
jest.mock('expo-constants', () => ({ __esModule: true, default: {} }))
jest.mock('../App', () => () => null)
jest.mock('react-native-gesture-handler', () => ({}))

it('a picture of the app is read from the files of the running update', () => {
  require('../index')
  // How Metro registers a picture of the bundle (the hash is the one in the update's file list).
  const { registerAsset } = require('@react-native/assets-registry/registry')
  const heroRing = registerAsset({
    __packager_asset: true,
    fileSystemLocation: '/app/assets/images/home',
    httpServerLocation: '/assets/assets/images/home',
    width: 512,
    height: 512,
    scales: [1],
    hash: 'hero-ring-hash',
    fileHashes: ['hero-ring-hash'],
    name: 'hero-ring',
    type: 'png',
  })
  // What <Image source={require(...)}> asks (Image.resolveAssetSource is this function).
  const resolveAssetSource = require('react-native/Libraries/Image/resolveAssetSource').default
  expect(resolveAssetSource(heroRing)?.uri).toBe(mockUpdateFile)
})
