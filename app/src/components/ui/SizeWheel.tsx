import { useEffect, useRef } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native'
import { colors } from '@/src/theme/tokens'

/** One size's height, and how many are in sight (the chosen one in the middle). */
export const WHEEL_ROW = 48
const SHOWN = 5

type SizeWheelProps = {
  testID?: string
  accessibilityLabel: string
  values: readonly number[]
  /** The place of the chosen size; a change from outside (a size typed) turns the wheel to it. */
  index: number
  onChange: (index: number) => void
  format: (value: number) => string
}

/**
 * A wheel of sizes (the client's notes of 17.12): scrolled or tapped, it stops on a size. A screen
 * reader moves it up and down by one.
 */
export function SizeWheel({ testID, accessibilityLabel, values, index, onChange, format }: SizeWheelProps) {
  const ref = useRef<ScrollView>(null)
  /** Where the wheel stands by the finger: it is turned only to a place it is not at. */
  const at = useRef(index)
  /** Given once: a new value while the wheel still spins would stop it (iOS). */
  const start = useRef({ x: 0, y: index * WHEEL_ROW }).current

  useEffect(() => {
    if (at.current === index) return
    at.current = index
    ref.current?.scrollTo({ y: index * WHEEL_ROW, animated: false })
  }, [index])

  const settle = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = Math.min(values.length - 1, Math.max(0, Math.round(event.nativeEvent.contentOffset.y / WHEEL_ROW)))
    at.current = next
    if (next !== index) onChange(next)
  }
  const step = (by: number) => onChange(Math.min(values.length - 1, Math.max(0, index + by)))

  return (
    <View
      style={styles.wrap}
      accessible
      accessibilityRole="adjustable"
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={{ text: format(values[index]) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={(event) => step(event.nativeEvent.actionName === 'increment' ? 1 : -1)}
    >
      <View style={styles.band} pointerEvents="none" />
      <ScrollView
        ref={ref}
        testID={testID}
        style={styles.scroll}
        contentContainerStyle={styles.content}
        contentOffset={start}
        showsVerticalScrollIndicator={false}
        snapToInterval={WHEEL_ROW}
        decelerationRate="fast"
        nestedScrollEnabled
        onMomentumScrollEnd={settle}
        onScrollEndDrag={settle}
      >
        {values.map((value, i) => (
          <Pressable key={value} onPress={() => onChange(i)} style={styles.row}>
            <Text style={[styles.value, i === index && styles.valueOn]}>{format(value)}</Text>
          </Pressable>
        ))}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { width: '100%', height: WHEEL_ROW * SHOWN, justifyContent: 'center' },
  band: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: WHEEL_ROW * ((SHOWN - 1) / 2),
    height: WHEEL_ROW,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.brand,
    backgroundColor: '#EFECF8',
  },
  scroll: { flex: 1 },
  content: { paddingVertical: WHEEL_ROW * ((SHOWN - 1) / 2) },
  row: { height: WHEEL_ROW, alignItems: 'center', justifyContent: 'center' },
  value: { fontFamily: 'Heebo', fontSize: 18, color: colors.textSecondary },
  valueOn: { fontSize: 24, fontWeight: '700', color: colors.brand },
})
