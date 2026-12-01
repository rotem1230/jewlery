import { useRef } from 'react'
import { StyleSheet, Text, View } from 'react-native'
import { GestureDetector, useExclusiveGestures, usePanGesture, useTapGesture } from 'react-native-gesture-handler'
import { colors } from '@/src/theme/tokens'

/** How long (ms) a finger holds an add chip before moving it drags the element (a quick swipe scrolls). */
export const ADD_CHIP_LONG_PRESS_MS = 250
/** How far (points) a held finger may wander and still count as a (slow) tap when let go. */
const SLOW_TAP_SLOP = 10

type DraggableAddChipProps = {
  /** The element's code: names the chip's gestures (`studio-add-tap-…`, `studio-add-drag-…`). */
  id: string
  label: string
  disabled?: boolean
  /** A tap: add the element in its automatic place. */
  onAdd: () => void
  /** A long press, then a move: the element is carried (x, y: the finger, in window points). */
  onDragStart: () => void
  onDragMove: (x: number, y: number) => void
  /** Let go: where the finger was (window points). */
  onDragEnd: (x: number, y: number) => void
  /** The drag was cut short (the system took the touch): nothing is let go. */
  onDragCancel: () => void
}

/**
 * An add chip of the elements tab (the notes of 1.12): a tap adds the element, as the plain chips
 * do; a long press and a drag carries it onto the 3D piece. The pan has priority (it waits for
 * the long press); a tap is what is left when it fails. Looks like the other chips.
 */
export function DraggableAddChip(props: DraggableAddChipProps) {
  const latest = useRef(props)
  latest.current = props
  /** Where the held finger started, and whether it has moved away since (a drag, not a slow tap). */
  const held = useRef({ x: 0, y: 0, moved: false })
  const { id, label, disabled = false } = props

  const pan = usePanGesture({
    testID: `studio-add-drag-${id}`,
    enabled: !disabled,
    disableReanimated: true,
    activateAfterLongPress: ADD_CHIP_LONG_PRESS_MS,
    onActivate: (event) => {
      held.current = { x: event.absoluteX, y: event.absoluteY, moved: false }
      latest.current.onDragStart()
      latest.current.onDragMove(event.absoluteX, event.absoluteY)
    },
    onUpdate: (event) => {
      const start = held.current
      if (Math.hypot(event.absoluteX - start.x, event.absoluteY - start.y) > SLOW_TAP_SLOP) start.moved = true
      latest.current.onDragMove(event.absoluteX, event.absoluteY)
    },
    onDeactivate: (event) => {
      if (event.canceled) latest.current.onDragCancel()
      else if (!held.current.moved) {
        // Held past the long press but let go where it was: a slow tap adds it, as a tap does.
        latest.current.onDragCancel()
        latest.current.onAdd()
      } else latest.current.onDragEnd(event.absoluteX, event.absoluteY)
    },
  })
  const tap = useTapGesture({
    testID: `studio-add-tap-${id}`,
    enabled: !disabled,
    disableReanimated: true,
    onActivate: () => latest.current.onAdd(),
  })
  const gesture = useExclusiveGestures(pan, tap)

  return (
    <GestureDetector gesture={gesture}>
      <View
        collapsable={false}
        style={[styles.chip, disabled && styles.chipOff]}
        accessible
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled }}
        accessibilityActions={[{ name: 'activate' }]}
        onAccessibilityAction={(event) => {
          if (event.nativeEvent.actionName === 'activate' && !disabled) latest.current.onAdd()
        }}
      >
        <Text style={styles.label}>{label}</Text>
      </View>
    </GestureDetector>
  )
}

const styles = StyleSheet.create({
  // The same look as StudioChips' chips.
  chip: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.formBorder,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 8,
    backgroundColor: colors.surface,
  },
  chipOff: {
    opacity: 0.45,
  },
  label: {
    fontFamily: 'Heebo',
    fontSize: 13,
    color: colors.ink,
  },
})
