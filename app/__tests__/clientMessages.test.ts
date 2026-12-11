import { t } from '../src/i18n'

/** The client's short messages (images, §10), in her words. */
describe("the client's short messages (11.12)", () => {
  it('render in progress, render failure, deleting a design, and the empty list of designs', () => {
    expect(t('studioInspirationGenerating')).toBe('העיצוב שלך מתעורר לחיים...')
    expect(t('studioInspirationGenerateFailed')).toBe('משהו השתבש בדרך. אפשר לנסות שוב.')
    expect([t('designDeleteConfirmTitle'), t('designDeleteConfirmBody')]).toEqual(['למחוק את העיצוב?', 'לא ניתן יהיה לשחזר אותו.'])
    expect(t('designsEmpty')).toBe('כאן יופיעו התכשיטים שתעצבו. זה הזמן להתחיל ליצור!')
  })
})
