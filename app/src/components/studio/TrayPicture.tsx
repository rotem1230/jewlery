import { Image, StyleSheet, View, type ImageSourcePropType } from 'react-native'
import reference from '../../../assets/images/studio/settings-reference.jpg'
import gold from '../../../assets/images/studio/finish-gold.jpg'
import dropSheet from '../../../assets/images/studio/drop-clasps.jpg'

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

const dropViews: Readonly<Record<string, Bounds>> = {
  FISH_HOOK: [22, 59, 392, 468],
  KIDNEY_WIRE: [451, 36, 808, 468],
  LEVERBACK: [867, 40, 1210, 477],
  FRENCH_CLIP: [41, 649, 398, 1060],
  HINGED_HOOP: [449, 661, 805, 1059],
  ENGLISH_LOCK: [865, 645, 1201, 1064],
}
const goldViews: Readonly<Record<string, Bounds>> = {
  POLISHED: [2, 60, 357, 415],
  MATTE: [363, 60, 717, 414],
  SCRATCHED: [722, 60, 1078, 416],
}

export function TrayPicture({ source, settingCode, size = 52 }: { source: ImageSourcePropType; settingCode?: string; size?: number }) {
  if (settingCode && Object.prototype.hasOwnProperty.call(dropViews, settingCode)) {
    return <Detail code={settingCode} source={dropSheet} width={1254} height={1254} bounds={dropViews[settingCode]} size={size} />
  }
  if (settingCode && Object.prototype.hasOwnProperty.call(goldViews, settingCode)) {
    return <Detail code={settingCode} source={gold} width={1080} height={537} bounds={goldViews[settingCode]} size={size} />
  }
  const bounds = settingCode && Object.prototype.hasOwnProperty.call(views, settingCode) ? views[settingCode] : null
  if (!bounds) return <Image source={source} style={{ width: size, height: size }} resizeMode="contain" accessibilityIgnoresInvertColors />
  return <Detail code={settingCode!} source={reference} width={823} height={1650} bounds={bounds} size={size} />
}

function Detail({ code, source, width, height, bounds, size }: { code: string; source: ImageSourcePropType; width: number; height: number; bounds: Bounds; size: number }) {
  const [left, top, right, bottom] = bounds
  const scale = size / Math.max(right - left, bottom - top)
  // Centre the sheet, then move the selected detail to the centre. This also works in RTL.
  return (
    <View testID={`reference-${code}`} style={[styles.window, { width: (right - left) * scale, height: (bottom - top) * scale }]}>
      <Image
        source={source}
        accessibilityIgnoresInvertColors
        resizeMode="stretch"
        style={{
          width: width * scale,
          height: height * scale,
          transform: [{ translateX: (width - left - right) * scale / 2 }, { translateY: (height - top - bottom) * scale / 2 }],
        }}
      />
    </View>
  )
}

const styles = StyleSheet.create({
  window: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
})
