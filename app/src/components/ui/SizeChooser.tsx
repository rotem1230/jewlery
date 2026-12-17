import { useMemo, useState } from 'react'
import { StyleSheet, Text, TextInput, View } from 'react-native'
import { SizeWheel } from '@/src/components/ui/SizeWheel'
import { ringSizeLabel } from '@/src/lib/ringSizes'
import { SIZE_WHEELS, typedSize, wheelIndex, wheelSizes, type SizedCategory } from '@/src/lib/sizeWheels'
import { useTranslation } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'

/** The range a size typed by hand may have, in words. */
export function useSizeRange(category: SizedCategory): string {
  const { t } = useTranslation()
  const { min, max } = SIZE_WHEELS[category]
  return t('sizeWheelRange').replace('{{min}}', String(min)).replace('{{max}}', String(max))
}

/**
 * A size from the wheel (every size and half size) or typed by hand (the client's notes of 17.12).
 * `onChange` gets null while what is typed is not a size.
 */
export function SizeChooser({ category, initial, onChange }: { category: SizedCategory; initial?: number; onChange: (size: number | null) => void }) {
  const { t } = useTranslation()
  const start = initial ?? SIZE_WHEELS[category].initial
  const sizes = useMemo(() => wheelSizes(category), [category])
  const [size, setSize] = useState(start)
  /** What is typed, while it is not (yet) a size the wheel follows. */
  const [text, setText] = useState(String(start))
  const typed = typedSize(category, text)
  const range = useSizeRange(category)
  const unit = category === 'ring' ? '' : ` ${t('sizeCm')}`

  const choose = (index: number) => {
    setSize(sizes[index])
    setText(String(sizes[index]))
    onChange(sizes[index])
  }
  const type = (value: string) => {
    setText(value)
    const next = typedSize(category, value)
    if (next !== null) setSize(next)
    onChange(next)
  }

  return (
    <View style={styles.root}>
      <SizeWheel
        testID="size-wheel"
        accessibilityLabel={t('sizeHeadingPrefix')}
        values={sizes}
        index={wheelIndex(category, size)}
        onChange={choose}
        format={(value) => `${value}${unit}`}
      />
      {category === 'ring' && typed !== null ? <Text style={styles.hint}>{ringSizeLabel({ standard: 'IL', sizeCode: String(typed) })}</Text> : null}
      <View style={styles.typeRow}>
        <Text style={styles.typeLabel}>{t('sizeTypeLabel')}</Text>
        <TextInput
          testID="size-input"
          value={text}
          onChangeText={type}
          accessibilityLabel={t('sizeTypeLabel')}
          keyboardType="decimal-pad"
          maxLength={5}
          style={[styles.input, typed === null && styles.inputBad]}
        />
        {unit ? <Text style={styles.typeLabel}>{t('sizeCm')}</Text> : null}
      </View>
      {typed === null ? <Text style={[styles.hint, styles.bad]}>{range}</Text> : null}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { width: '100%', gap: 14 },
  hint: { fontFamily: 'Heebo', fontSize: 13, color: colors.textSecondary, textAlign: 'center', writingDirection: 'rtl' },
  bad: { color: '#B42318' },
  typeRow: { flexDirection: 'row-reverse', alignItems: 'center', justifyContent: 'center', gap: 10 },
  typeLabel: { fontFamily: 'Heebo', fontSize: 14, color: colors.ink, writingDirection: 'rtl' },
  input: {
    width: 96,
    borderWidth: 1,
    borderColor: colors.formBorder,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontFamily: 'Heebo',
    fontSize: 18,
    fontWeight: '600',
    color: colors.ink,
    textAlign: 'center',
  },
  inputBad: { borderColor: '#B42318' },
})
