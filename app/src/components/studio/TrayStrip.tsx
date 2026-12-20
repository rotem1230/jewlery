import { useRef, type ReactNode } from 'react'
import { Pressable, StyleSheet, Text, View, type ImageSourcePropType } from 'react-native'
import { TrayPicture } from './TrayPicture'
import { GestureDetector, ScrollView, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler'
import { X } from 'lucide-react-native'
import { colors } from '@/src/theme/tokens'

/** How far up or down (points) a finger goes before it carries a tile; sideways it scrolls the strip. */
const LIFT = 12
const SIDEWAYS = 14

/** What a tile does when it is carried onto the model (x, y: the finger, in window points). */
export type TileDrag = {
  onStart: () => void
  onMove: (x: number, y: number) => void
  onEnd: (x: number, y: number) => void
  onCancel: () => void
}

export type TrayItem = {
  id: string
  label: string
  picture?: ImageSourcePropType | null
  settingCode?: string
  referenceCode?: string
  /** Something drawn in place of a picture (a personal element's shape, a sign). */
  drawing?: ReactNode
  /** A colour in place of a picture (a metal, a stone's colour). */
  swatch?: string
  selected?: boolean
  onPress?: () => void
  /** The tile can be carried onto the model. */
  drag?: TileDrag
  /** A small ✕ on the tile (what is already on the piece), and its spoken name. */
  onRemove?: () => void
  removeLabel?: string
  /** What a screen reader's activation does when the tile is for carrying (nothing to carry with). */
  onActivate?: () => void
}

/** A tray's row of pictures with their names under them; it scrolls sideways only (the client's notes of 17.12). */
export function TrayStrip({ title, items, testID }: { title?: string; items: readonly TrayItem[]; testID?: string }) {
  if (items.length === 0) return null
  return (
    <View style={styles.row}>
      {title ? <Text style={styles.title}>{title}</Text> : null}
      <ScrollView horizontal testID={testID} showsHorizontalScrollIndicator={false} contentContainerStyle={styles.strip} style={styles.flip}>
        {items.map((item) => (
          // The strip is turned over so it begins at the right, and each tile back again.
          <View key={item.id} style={styles.flip}>
            <Tile item={item} />
          </View>
        ))}
      </ScrollView>
    </View>
  )
}

function Tile({ item }: { item: TrayItem }) {
  const face = (
    <View style={styles.tile}>
      <View style={[styles.frame, item.selected && styles.frameOn]}>
        {item.picture ? (
          <TrayPicture source={item.picture} settingCode={item.referenceCode ?? item.settingCode} />
        ) : item.swatch ? (
          <View style={[styles.swatch, { backgroundColor: item.swatch }]} />
        ) : (
          item.drawing
        )}
      </View>
      <Text style={[styles.label, item.selected && styles.labelOn]} numberOfLines={2}>
        {item.label}
      </Text>
    </View>
  )
  return (
    <View>
      {item.drag ? (
        <Carried item={item}>{face}</Carried>
      ) : (
        <Pressable testID={`tile-${item.id}`} onPress={item.onPress} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ selected: Boolean(item.selected) }}>
          {face}
        </Pressable>
      )}
      {item.onRemove ? (
        <Pressable testID={`tile-remove-${item.id}`} onPress={item.onRemove} hitSlop={8} style={styles.remove} accessibilityRole="button" accessibilityLabel={item.removeLabel}>
          <X size={11} color="#FFFFFF" strokeWidth={3} />
        </Pressable>
      ) : null}
    </View>
  )
}

/** A tile a finger lifts off the strip and carries onto the model; a tap does what the tile says. */
function Carried({ item, children }: { item: TrayItem; children: ReactNode }) {
  const latest = useRef(item)
  latest.current = item
  const pan = usePanGesture({
    testID: `tile-drag-${item.id}`,
    disableReanimated: true,
    activeOffsetY: [-LIFT, LIFT],
    failOffsetX: [-SIDEWAYS, SIDEWAYS],
    onActivate: (event) => {
      latest.current.drag?.onStart()
      latest.current.drag?.onMove(event.absoluteX, event.absoluteY)
    },
    onUpdate: (event) => latest.current.drag?.onMove(event.absoluteX, event.absoluteY),
    onDeactivate: (event) => {
      if (event.canceled) latest.current.drag?.onCancel()
      else latest.current.drag?.onEnd(event.absoluteX, event.absoluteY)
    },
  })
  const tap = useTapGesture({ testID: `tile-tap-${item.id}`, disableReanimated: true, onActivate: () => latest.current.onPress?.() })
  const gesture = useExclusiveGestures(pan, tap)
  return (
    <GestureDetector gesture={gesture}>
      <View
        collapsable={false}
        testID={`tile-${item.id}`}
        accessible
        accessibilityRole="button"
        accessibilityLabel={item.label}
        accessibilityState={{ selected: Boolean(item.selected) }}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={() => (latest.current.onActivate ?? latest.current.onPress)?.()}
      >
        {children}
      </View>
    </GestureDetector>
  )
}

const styles = StyleSheet.create({
  row: { gap: 4 },
  title: { fontFamily: 'Heebo', fontSize: 12, fontWeight: '600', color: colors.textSecondary, textAlign: 'right', writingDirection: 'rtl' },
  flip: { transform: [{ scaleX: -1 }] },
  strip: { gap: 8, paddingVertical: 2 },
  tile: { width: 66, alignItems: 'center', gap: 3 },
  frame: {
    width: 58,
    height: 58,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.borderSubtle,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  frameOn: { borderColor: colors.brand, borderWidth: 2.5 },
  swatch: { width: 38, height: 38, borderRadius: 19, borderWidth: 1, borderColor: colors.borderSubtle },
  label: { fontFamily: 'Heebo', fontSize: 11, lineHeight: 13, color: colors.ink, textAlign: 'center', writingDirection: 'rtl' },
  labelOn: { color: colors.brand, fontWeight: '600' },
  remove: {
    position: 'absolute',
    top: -2,
    left: -2,
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: '#D92D20',
    alignItems: 'center',
    justifyContent: 'center',
  },
})
