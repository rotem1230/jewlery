import { Platform } from 'react-native'

/** The Android store still offers plans. Existing account access applies on both platforms. */
export const canSellSubscriptions = () => Platform.OS === 'android'
