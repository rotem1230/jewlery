import { profileMenuItems } from '../src/lib/accountRoles'
import { t } from '../src/i18n'

/** The client's settings menu (images §4), in her order. */
describe('the settings menu', () => {
  it("a designer's: every item of the client's list, in order (favourites are not built yet)", () => {
    expect(profileMenuItems('DESIGNER', ['DESIGNER']).map((item) => item.id)).toEqual([
      'profile',
      'myDesigns',
      'subscription',
      'renderBalance',
      'notifications',
      'language',
      'units',
      'userGuide',
      'faq',
      'contact',
      'about',
      'privacy',
      'terms',
      'shareApp',
      'rateUs',
      'appVersion',
      'deleteAccount',
    ])
  })

  it("a jeweler's: without the designer's designs and renders; an admin's begins with the admin screens", () => {
    const jeweler = profileMenuItems('JEWELER', ['JEWELER']).map((item) => item.id)
    expect(jeweler).not.toContain('myDesigns')
    expect(jeweler).not.toContain('renderBalance')
    expect(jeweler).toContain('subscription')
    expect(profileMenuItems('DESIGNER', ['DESIGNER', 'ADMIN'])[0].id).toBe('admin')
  })

  it('each item goes somewhere or does something; deleting the account is marked as dangerous', () => {
    for (const item of profileMenuItems('DESIGNER', ['DESIGNER', 'ADMIN'])) {
      expect([item.id, Boolean(item.route || item.tab || item.action)]).toEqual([item.id, true])
      expect([item.id, t(item.labelKey).length > 0]).toEqual([item.id, true])
    }
    const byId = Object.fromEntries(profileMenuItems('DESIGNER', ['DESIGNER']).map((item) => [item.id, item]))
    expect(byId.deleteAccount).toMatchObject({ action: 'deleteAccount', danger: true })
    expect(byId.subscription.route).toBe('Pricing')
    expect(byId.privacy.route).toBe('PrivacyCenter')
    expect(byId.myDesigns.tab).toBe('MyDesigns')
    expect(t(byId.privacy.labelKey)).toBe('מדיניות פרטיות')
    expect(t(byId.deleteAccount.labelKey)).toBe('מחיקת חשבון')
  })
})
