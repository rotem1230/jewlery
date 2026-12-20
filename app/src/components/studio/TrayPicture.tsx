import { Image, StyleSheet, View, type ImageSourcePropType } from 'react-native'
import reference from '../../../assets/images/studio/settings-reference.jpg'

// Pixel bounds in the client's 823 × 1650 silver setting sheet, excluding the English captions.
// Both the curved and the straight view fit in the window. Other styles keep their own pictures.
type Bounds = readonly [number, number, number, number]
const views: Readonly<Record<string, Bounds>> = {
  ILLUSION: [549, 708, 823, 948],
  BAND_CHANNEL: [2, 1324, 159, 1441],
  BAND_BEAD_BRIGHT_CUT: [165, 1324, 332, 1441],
  BAND_SCALLOP: [336, 1324, 491, 1441],
  BAND_FISHTAIL: [496, 1324, 653, 1441],
  PAVE: [658, 1324, 823, 1441],
  BAND_SURFACE_PRONG: [0, 1482, 162, 1603],
  BAND_SHARED_PRONG: [164, 1482, 328, 1603],
  BAND_BAR: [330, 1482, 494, 1603],
  BAND_BEZEL: [496, 1482, 662, 1603],
  BAND_GYPSY_FLUSH: [666, 1482, 823, 1603],
}

export function TrayPicture({ source, settingCode }: { source: ImageSourcePropType; settingCode?: string }) {
  const bounds = settingCode && Object.prototype.hasOwnProperty.call(views, settingCode) ? views[settingCode] : null
  if (!bounds) return <Image source={source} style={styles.picture} resizeMode="contain" accessibilityIgnoresInvertColors />
  const [left, top, right, bottom] = bounds
  const scale = 52 / Math.max(right - left, bottom - top)
  // Centre the sheet, then move the selected detail to the centre. This also works in RTL.
  return (
    <View testID={`reference-${settingCode}`} style={[styles.window, { width: (right - left) * scale, height: (bottom - top) * scale }]}>
      <Image
        source={reference}
        accessibilityIgnoresInvertColors
        resizeMode="stretch"
        style={{
          width: 823 * scale,
          height: 1650 * scale,
          transform: [{ translateX: (823 - left - right) * scale / 2 }, { translateY: (1650 - top - bottom) * scale / 2 }],
        }}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  picture: { width: 52, height: 52 },
  window: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
})
