import { Pressable, StyleSheet, Text, View } from 'react-native'
import { StudioSlider } from '@/src/components/studio/StudioSlider'
import { EARRING_ORBIT_MAX_MM, MAX_ROTATION_DEG, type PlacementControls } from '@/src/lib/jewelryCatalog.generated'
import { earringXY, movedPlacement, placementFromEarringXY, type StudioPlacement } from '@/src/lib/studioParams'
import { useTranslation, type TranslationKey } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'

type StudioPlacementControlsProps = {
  /** On a ring the item moves around the ring; on a chain, along it. */
  ring?: boolean
  controls: PlacementControls
  placement: StudioPlacement
  /** The angle shown while the item is still in its automatic place. */
  shownAngleDeg: number
  /** A ring band's width: how far across it the item can go. */
  bandWidthMm: number
  onChange: (next: StudioPlacement) => void
  /** Dragging on the 3D model moves this item. */
  moving: boolean
  onToggleMove: () => void
  /** What to say where the item cannot be moved along the piece (default: at the earring's centre). */
  centreLabel?: string
  /** An earring item: where it is drawn now (earringDrawnPlace), so its sliders start there. */
  drawnPlace?: { angleDeg: number; offsetMm: number } | null
}

/**
 * Where an item sits: around the ring (or along the chain), across the band (or from the earring's
 * centre), and its turn on its own axis — named in plain words (the client's notes of 23.11).
 */
export function StudioPlacementControls({
  ring = false,
  controls,
  placement,
  shownAngleDeg,
  bandWidthMm,
  onChange,
  moving,
  onToggleMove,
  centreLabel,
  drawnPlace,
}: StudioPlacementControlsProps) {
  const { t } = useTranslation()
  const mm = t('studioMm')
  const half = Math.max(0, Math.round((bandWidthMm / 2) * 10) / 10)
  const angle = placement.angleDeg ?? shownAngleDeg
  // A stud's element put at the centre, behind the stone's head (the client's notes of 24.11).
  // Moving it around or out (the sliders below) takes it out from behind the head.
  const behindHead = Boolean(controls.behindHead) && placement.behindHead === true
  // An earring's item moves up / down and left / right of the earring's centre (the client's notes
  // of 7.12): from where it is now, so moving one slider keeps the other.
  const earring = controls.across === 'DISTANCE'
  const xy = behindHead
    ? { xMm: 0, yMm: 0 }
    : placement.angleDeg != null && placement.offsetMm > 0
      ? earringXY({ angleDeg: placement.angleDeg, offsetMm: placement.offsetMm })
      : drawnPlace
        ? earringXY(drawnPlace)
        : { xMm: 0, yMm: 0 }
  const auto = placement.angleDeg == null && !behindHead ? `${t('studioPositionAuto')} · ` : ''
  const towards = (value: number, plus: TranslationKey, minus: TranslationKey) =>
    Math.abs(value) < 0.05 ? `0 ${mm}` : `${Math.abs(value).toFixed(1)} ${mm} ${t(value > 0 ? plus : minus)}`

  return (
    <View style={styles.root}>
      <View style={styles.head}>
        <Text style={styles.title}>{t('studioPosition')}</Text>
        {controls.angle ? (
          <Pressable
            onPress={onToggleMove}
            style={[styles.move, moving && styles.moveOn]}
            accessibilityRole="button"
            accessibilityState={{ selected: moving }}
          >
            <Text style={[styles.moveLabel, moving && styles.moveLabelOn]}>
              {moving ? t('studioMoveDone') : t('studioMoveOnModel')}
            </Text>
          </Pressable>
        ) : null}
      </View>
      {moving ? <Text style={styles.hint}>{t('studioMoveOnModelOn')}</Text> : null}
      {controls.angle && earring ? (
        <>
          {behindHead ? <Text style={styles.hint}>{t('studioPositionBehindHead')}</Text> : null}
          <StudioSlider
            label={t('studioPositionUpDown')}
            valueLabel={auto + towards(xy.yMm, 'studioPositionUp', 'studioPositionDown')}
            value={xy.yMm}
            min={-EARRING_ORBIT_MAX_MM}
            max={EARRING_ORBIT_MAX_MM}
            step={0.5}
            onChange={(yMm) => onChange(placementFromEarringXY(placement, xy.xMm, yMm))}
          />
          <StudioSlider
            label={t('studioPositionLeftRight')}
            valueLabel={auto + towards(xy.xMm, 'studioPositionRight', 'studioPositionLeft')}
            // The slider's low end is on the right: dragging it right moves the item right.
            value={-xy.xMm}
            min={-EARRING_ORBIT_MAX_MM}
            max={EARRING_ORBIT_MAX_MM}
            step={0.5}
            onChange={(value) => onChange(placementFromEarringXY(placement, -value, xy.yMm))}
          />
        </>
      ) : controls.angle ? (
        <StudioSlider
          label={t(ring ? 'studioPositionAlongRing' : 'studioPositionAlong')}
          valueLabel={placement.angleDeg == null ? `${t('studioPositionAuto')} · ${Math.round(angle)}°` : `${Math.round(angle)}°`}
          value={angle}
          min={0}
          max={359}
          step={1}
          onChange={(angleDeg) => onChange(movedPlacement(placement, { angleDeg }))}
        />
      ) : (
        <Text style={styles.hint}>{centreLabel ?? t('studioPositionCentre')}</Text>
      )}
      {controls.across === 'BAND' && half > 0 ? (
        <StudioSlider
          label={t('studioPositionAcrossBand')}
          valueLabel={`${placement.offsetMm.toFixed(1)} ${mm}`}
          value={Math.min(half, Math.max(-half, placement.offsetMm))}
          min={-half}
          max={half}
          step={0.1}
          onChange={(offsetMm) => onChange({ ...placement, offsetMm })}
        />
      ) : null}
      {controls.behindHead ? (
        <Pressable
          onPress={() =>
            onChange({ angleDeg: placement.angleDeg ?? shownAngleDeg, offsetMm: 0, rotationDeg: placement.rotationDeg, behindHead: true })
          }
          style={[styles.move, styles.centre, behindHead && styles.moveOn]}
          accessibilityRole="button"
          accessibilityState={{ selected: behindHead }}
        >
          <Text style={[styles.moveLabel, behindHead && styles.moveLabelOn]}>{t('studioPositionCentreBehindHead')}</Text>
        </Pressable>
      ) : null}
      {controls.rotation ? (
        <StudioSlider
          label={t('studioPositionRotation')}
          valueLabel={`${Math.round(placement.rotationDeg)}°`}
          value={placement.rotationDeg}
          min={-MAX_ROTATION_DEG}
          max={MAX_ROTATION_DEG}
          step={5}
          onChange={(rotationDeg) => onChange({ ...placement, rotationDeg })}
        />
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { gap: 6 },
  head: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontFamily: 'Heebo',
    fontSize: 14,
    fontWeight: '600',
    color: colors.ink,
    writingDirection: 'rtl',
  },
  move: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: colors.brand,
  },
  moveOn: { backgroundColor: colors.brand },
  centre: { alignSelf: 'flex-end', minHeight: 36, justifyContent: 'center' },
  moveLabel: { fontFamily: 'Heebo', fontSize: 12, color: colors.brand, fontWeight: '600' },
  moveLabelOn: { color: colors.textInverse },
  hint: {
    fontFamily: 'Heebo',
    fontSize: 12,
    color: colors.textSecondary,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
})
