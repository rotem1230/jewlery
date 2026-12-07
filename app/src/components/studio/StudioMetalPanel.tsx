import { Pressable, StyleSheet, Text, View } from 'react-native'
import type { Metal } from '@/src/types/api'
import { StudioChips } from '@/src/components/studio/StudioChips'
import { StudioSlider } from '@/src/components/studio/StudioSlider'
import { CHAIN_STYLES, CLASPS, SHANK_PROFILES, chainStyleDef, claspsFor, type ShankProfile } from '@/src/lib/jewelryCatalog.generated'
import { chainForStyle, metalHexFromCode, type StudioItemType, type StudioMetal } from '@/src/lib/studioParams'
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
}

/** "0.8 מ״מ". */
const mmText = (value: number, unit: string) => `${Math.round(value * 100) / 100} ${unit}`

export function StudioMetalPanel({ metals, itemType, earringStyle, value, onChange, disabled }: StudioMetalPanelProps) {
  const { t, locale } = useTranslation()
  const selected = metals.find((metal) => metal.code === value.metalCode) ?? metals[0]
  const purities = selected?.purities ?? []
  const named = (item: { labelHe: string; labelEn: string }) => (locale === 'en' ? item.labelEn : item.labelHe)
  // The client's notes of 7.12 (notes 3, 6, 11): what is drawn until another is chosen is selected
  // (a flat band, a spring ring and a cable chain 0.8 / 3.1; a stud has no back).
  const chained = itemType === 'NECKLACE' || itemType === 'BRACELET'
  const clasps = claspsFor(itemType, earringStyle ?? undefined)
  const clasp = value.claspCode ?? (chained ? 'SPRING_RING' : null)
  const chain = value.chain ?? chainForStyle('CABLE')
  const chainStyle = chainStyleDef(chain.styleCode) ?? chainStyleDef('CABLE')!
  const setChain = (sizes: { wireMm?: number; linkWidthMm?: number }) =>
    onChange({ ...value, chain: chainForStyle(chainStyle.code, { ...chain, ...sizes }) })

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
        </>
      ) : null}
      {chained ? (
        <>
          <Text style={styles.sub}>{t('studioChainLabel')}</Text>
          <StudioChips
            disabled={disabled}
            wrap
            items={CHAIN_STYLES.map((style) => ({ id: style.code, label: named(style), selected: style.code === chainStyle.code }))}
            onSelect={(styleCode) => onChange({ ...value, chain: chainForStyle(styleCode) })}
          />
          {chainStyle.wireMm && chain.wireMm !== undefined ? (
            <StudioSlider
              label={t('studioChainWireLabel')}
              valueLabel={mmText(chain.wireMm, t('studioMm'))}
              value={chain.wireMm}
              min={chainStyle.wireMm.min}
              max={Math.min(chainStyle.wireMm.max, chain.linkWidthMm / 2)}
              step={0.1}
              disabled={disabled}
              onChange={(wireMm) => setChain({ wireMm })}
            />
          ) : null}
          <StudioSlider
            label={t('studioChainWidthLabel')}
            valueLabel={mmText(chain.linkWidthMm, t('studioMm'))}
            value={chain.linkWidthMm}
            min={chainStyle.linkWidthMm.min}
            max={chainStyle.linkWidthMm.max}
            step={0.1}
            disabled={disabled}
            onChange={(linkWidthMm) => setChain({ linkWidthMm })}
          />
        </>
      ) : null}
    </View>
  )
}

const styles = StyleSheet.create({
  root: { gap: 12 },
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
