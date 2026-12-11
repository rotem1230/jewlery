import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { Metal } from '@/src/types/api'
import { StudioChips } from '@/src/components/studio/StudioChips'
import { StudioSlider } from '@/src/components/studio/StudioSlider'
import { CHAIN_STYLES, CLASPS, SHANK_PROFILES, chainAdvice, chainStyleDef, claspsFor, type ShankProfile } from '@/src/lib/jewelryCatalog.generated'
import { TODAYS_CHAIN, chainForStyle, metalHexFromCode, type StudioItemType, type StudioMetal } from '@/src/lib/studioParams'
import { useTranslation } from '@/src/i18n'
import { colors } from '@/src/theme/tokens'

type StudioMetalPanelProps = {
  metals: Metal[]
  /** The piece: a ring takes a band profile, a chain its clasp and chain, a stud its back. */
  itemType: StudioItemType
  /** Earrings' style ("stud" / "drop"; none is a stud, as the model draws it). */
  earringStyle?: string | null
  value: StudioMetal
  onChange: (next: StudioMetal) => void
  disabled?: boolean
  /** A necklace with stones or elements hanging on it: its chain is checked against the client's table. */
  carriesPendant?: boolean
}

/** The client's table offers its first chains first, then the second, each in the table's order. */
const OFFERED_CHAINS = [...CHAIN_STYLES.filter((style) => style.priority === 1), ...CHAIN_STYLES.filter((style) => style.priority === 2)]

/** "0.8 מ״מ". */
const mmText = (value: number, unit: string) => `${Math.round(value * 100) / 100} ${unit}`

export function StudioMetalPanel({ metals, itemType, earringStyle, value, onChange, disabled, carriesPendant = false }: StudioMetalPanelProps) {
  const { t, locale } = useTranslation()
  const selected = metals.find((metal) => metal.code === value.metalCode) ?? metals[0]
  const purities = selected?.purities ?? []
  const named = (item: { labelHe: string; labelEn: string }) => (locale === 'en' ? item.labelEn : item.labelHe)
  // The client's notes of 7.12 (notes 3, 6, 11): what is drawn until another is chosen is selected
  // (a flat band, a spring ring and today's cable chain; a stud has no back).
  const chained = itemType === 'NECKLACE' || itemType === 'BRACELET'
  const clasps = claspsFor(itemType, earringStyle ?? undefined)
  const clasp = value.claspCode ?? (chained ? 'SPRING_RING' : null)
  // Until a chain of the client's table is chosen the piece keeps today's chain: none is marked and
  // its sizes are not offered (moving one would save a chain of the table, drawn otherwise).
  const chain = value.chain ?? null
  const chainStyle = chain ? chainStyleDef(chain.styleCode) ?? chainStyleDef('CABLE')! : null
  const setChain = (sizes: { widthMm?: number; thicknessMm?: number }) =>
    chain && chainStyle ? onChange({ ...value, chain: chainForStyle(chainStyle.code, { ...chain, ...sizes }) }) : undefined
  const advice = chained ? chainAdvice(itemType, chainStyle?.code ?? TODAYS_CHAIN.styleCode, carriesPendant, locale === 'en' ? 'en' : 'he') : null
  // The client's tables (11.12): what the clasp or back chosen suits, and its size.
  const claspDef = CLASPS.find((item) => item.code === clasp && clasps.includes(item.code))
  const claspSize = claspDef ? `${claspDef.sizeMm.min}–${claspDef.sizeMm.max} ${t('studioMm')}` : null
  // Its use is in the table's Hebrew only: in English, its size alone.
  const claspNote = claspDef ? (locale === 'en' ? claspSize : `מתאים ל: ${claspDef.useHe} · ${claspSize}`) : null

  return (
    <View style={styles.root}>
      <View style={styles.swatches}>
        {metals.map((metal) => {
          const on = metal.code === value.metalCode
          return (
            <Pressable
              key={metal.code}
              disabled={disabled}
              onPress={() => {
                const purityCode = metal.purities[0]?.code ?? value.purityCode
                // Another metal keeps the band, clasp and chain chosen.
                onChange({ ...value, metalCode: metal.code, purityCode })
              }}
              style={styles.swatchItem}
            >
              <View
                style={[
                  styles.swatch,
                  { backgroundColor: metalHexFromCode(metal.code) },
                  on && styles.swatchOn,
                ]}
              />
              <Text style={[styles.swatchLabel, on && styles.swatchLabelOn]} numberOfLines={2}>
                {locale === 'en' && metal.labelEn ? metal.labelEn : metal.labelHe}
              </Text>
            </Pressable>
          )
        })}
      </View>
      {purities.some((purity) => /K$/i.test(purity.code)) ? (
        <>
          <Text style={styles.sub}>{t('studioKaratLabel')}</Text>
          <StudioChips
            disabled={disabled}
            items={purities.map((purity) => ({
              id: purity.code,
              label: purity.labelHe ?? purity.code,
              selected: purity.code === value.purityCode,
            }))}
            onSelect={(purityCode) => onChange({ ...value, purityCode })}
          />
        </>
      ) : null}
      {itemType === 'RING' ? (
        <>
          <Text style={styles.sub}>{t('studioProfileLabel')}</Text>
          <StudioChips
            disabled={disabled}
            items={SHANK_PROFILES.map((profile) => ({
              id: profile.code,
              label: named(profile),
              selected: profile.code === (value.shankProfile ?? 'FLAT'),
            }))}
            onSelect={(code) => onChange({ ...value, shankProfile: code as ShankProfile })}
          />
        </>
      ) : null}
      {clasps.length > 0 ? (
        <>
          <Text style={styles.sub}>{t(chained ? 'studioClaspLabel' : 'studioBackLabel')}</Text>
          <StudioChips
            disabled={disabled}
            items={CLASPS.filter((item) => clasps.includes(item.code)).map((item) => ({
              id: item.code,
              label: named(item),
              selected: item.code === clasp,
            }))}
            onSelect={(claspCode) => onChange({ ...value, claspCode })}
          />
          {claspNote ? <Text style={styles.advice}>{claspNote}</Text> : null}
        </>
      ) : null}
      {chained ? (
        <>
          <Text style={styles.sub}>{t('studioChainLabel')}</Text>
          <StudioChips
            disabled={disabled}
            wrap
            items={OFFERED_CHAINS.map((style) => ({ id: style.code, label: named(style), selected: style.code === chainStyle?.code }))}
            onSelect={(styleCode) => onChange({ ...value, chain: chainForStyle(styleCode) })}
          />
          {advice ? (
            <Text style={styles.advice} accessibilityRole="alert">
              {advice}
            </Text>
          ) : null}
          {chain && chainStyle ? (
            <>
              <StudioSlider
                label={t('studioChainWidthLabel')}
                valueLabel={mmText(chain.widthMm, t('studioMm'))}
                value={chain.widthMm}
                min={chainStyle.widthMm.min}
                max={chainStyle.widthMm.max}
                step={0.1}
                disabled={disabled}
                onChange={(widthMm) => setChain({ widthMm })}
              />
              <StudioSlider
                label={t('studioChainThicknessLabel')}
                valueLabel={mmText(chain.thicknessMm, t('studioMm'))}
                value={chain.thicknessMm}
                min={chainStyle.thicknessMm.min}
                max={chainStyle.thicknessMm.max}
                step={0.1}
                disabled={disabled}
                onChange={(thicknessMm) => setChain({ thicknessMm })}
              />
            </>
          ) : (
            <Text style={styles.advice}>{t('studioChainPickHint')}</Text>
          )}
        </>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  advice: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 18,
    textAlign: 'right',
  },
  swatches: {
    flexDirection: 'row-reverse',
    justifyContent: 'space-between',
    gap: 4,
  },
  swatchItem: {
    flex: 1,
    alignItems: 'center',
    gap: 6,
  },
  swatch: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.borderSubtle,
  },
  swatchOn: {
    borderWidth: 2,
    borderColor: colors.brand,
  },
  swatchLabel: {
    fontFamily: 'Heebo',
    fontSize: 11,
    lineHeight: 14,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  swatchLabelOn: {
    color: colors.brand,
    fontWeight: '500',
  },
  sub: {
    fontFamily: 'Heebo',
    fontSize: 13,
    color: colors.textSecondary,
    textAlign: 'right',
    writingDirection: 'rtl',
  },
})
