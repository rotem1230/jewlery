import { useState } from 'react'
import { Modal, ScrollView, StyleSheet, Text, View } from 'react-native'
import { Button } from '@/src/components/ui/Button'
import { Checkbox } from '@/src/components/ui/Checkbox'
import { useTranslation } from '@/src/i18n'
import type { PurchaseDeclarations } from '@/src/api/subscriptions'
import { colors } from '@/src/theme/tokens'

export type PurchasePlan = { title: string; price: string; period: string; features: string[] }

type Props = {
  /** The plan to buy; null: closed. */
  plan: PurchasePlan | null
  /** A change of plan from the next renewal (said so). */
  switching?: boolean
  onConfirm: (declarations: PurchaseDeclarations) => void
  onClose: () => void
  onOpenTerms?: () => void
}

/**
 * Before a paid purchase (the client's QA 04.02, 04.03; message 09.27): the plan, its total price
 * and period, what it includes, the renewal and cancellation terms, and three declarations the user
 * ticks — none ticked in advance. Confirm works only with all three. Give it a `key` per opening:
 * each opening then starts with nothing ticked.
 */
export function PurchaseConfirmModal({ plan, switching, onConfirm, onClose, onOpenTerms }: Props) {
  const { t } = useTranslation()
  const [adult, setAdult] = useState(false)
  const [payment, setPayment] = useState(false)
  const [terms, setTerms] = useState(false)
  const all = adult && payment && terms

  const confirm = () => {
    if (!all) return
    onConfirm({ declareAdult: true, declarePaymentAuthorized: true, declarePurchaseTerms: true })
  }

  return (
    <Modal visible={plan !== null} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <ScrollView contentContainerStyle={styles.content}>
            <Text style={styles.title}>{t('purchaseTitle')}</Text>
            {plan ? (
              <>
                <Text style={styles.plan}>{plan.title}</Text>
                <Text style={styles.price}>{plan.period ? `${plan.price} / ${plan.period}` : plan.price}</Text>
                {plan.features.length > 0 ? (
                  <>
                    <Text style={styles.body}>{t('purchaseIncludes')}</Text>
                    {plan.features.map((line) => (
                      <Text key={line} style={styles.body}>{`• ${line}`}</Text>
                    ))}
                  </>
                ) : null}
              </>
            ) : null}
            {switching ? <Text style={styles.body}>{t('purchaseSwitchNote')}</Text> : null}
            <Text style={styles.body}>{t('purchaseRenewal')}</Text>
            {onOpenTerms ? (
              <Text style={styles.link} onPress={onOpenTerms}>
                {t('purchaseTermsLink')}
              </Text>
            ) : null}
            <Checkbox testID="declare-adult" checked={adult} onChange={setAdult} label={t('declareAdult')} />
            <Checkbox testID="declare-payment" checked={payment} onChange={setPayment} label={t('declarePayment')} />
            <Checkbox testID="declare-terms" checked={terms} onChange={setTerms} label={t('declareTerms')} />
          </ScrollView>
          <View style={styles.actions}>
            <Button testID="purchase-confirm" fullWidth disabled={!all} onPress={confirm}>
              {t('purchaseTitle')}
            </Button>
            <Button testID="purchase-back" variant="ghost" fullWidth onPress={onClose}>
              {t('back')}
            </Button>
          </View>
        </View>
      </View>
    </Modal>
  )
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(1, 43, 66, 0.45)', justifyContent: 'center', padding: 20 },
  sheet: { maxHeight: '90%', borderRadius: 16, backgroundColor: colors.surface, paddingVertical: 20 },
  content: { paddingHorizontal: 20, gap: 12 },
  title: { fontFamily: 'Heebo', fontSize: 20, fontWeight: '600', color: colors.navy, textAlign: 'center', writingDirection: 'rtl' },
  plan: { fontFamily: 'Heebo', fontSize: 17, fontWeight: '500', color: colors.navy, textAlign: 'right', writingDirection: 'rtl' },
  price: { fontFamily: 'Heebo', fontSize: 17, color: colors.navy, textAlign: 'right', writingDirection: 'rtl' },
  body: { fontFamily: 'Heebo', fontSize: 14, lineHeight: 20, color: colors.ink, textAlign: 'right', writingDirection: 'rtl' },
  link: { fontFamily: 'Heebo', fontSize: 14, color: colors.brand, textDecorationLine: 'underline', textAlign: 'right', writingDirection: 'rtl' },
  actions: { paddingHorizontal: 20, paddingTop: 12, gap: 8 },
})
