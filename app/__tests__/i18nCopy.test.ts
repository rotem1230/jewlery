import { setLocale, t } from '../src/i18n'

// The app has no Node typings; only reading the strings file is needed.
type Fs = { readFileSync: (path: string, encoding: 'utf8') => string }
type PathModule = { join: (...parts: string[]) => string }
declare const __dirname: string
const { readFileSync } = require('fs') as Fs
const { join } = require('path') as PathModule

afterEach(() => setLocale('he'))

/**
 * QA: the studio told users "מודל לדוגמה — נחליף ב-Tripo בהמשך. הלשוניות האחרות לא קוראות ל-AI."
 * Copy shown to users never carries notes from the developers (vendor names, build steps).
 */
describe('copy shown to users', () => {
  it('the inspiration hint says the AI makes an inspiration picture, from what, and where it goes', () => {
    expect(t('studioInspirationSampleHint')).toBe(
      'הבינה המלאכותית יוצרת תמונת השראה לפי ההערה שכתבת, ואם יש תמונת השראה, גם לפיה. התמונה החדשה הופכת לתמונת ההשראה ותישלח לצורף. היצירה לוקחת כמה שניות.',
    )
    setLocale('en')
    expect(t('studioInspirationSampleHint')).toBe(
      'AI creates an inspiration picture from your note, and from your inspiration picture when there is one. The new picture becomes your inspiration picture and goes to the jeweler. It takes a few seconds.',
    )
  })

  it('no text names a vendor, a build step or a sample stand-in', () => {
    const source = readFileSync(join(__dirname, '..', 'src', 'i18n', 'index.ts'), 'utf8')
    // `key: 'text',`, or the text alone on the line after a long key.
    const strings = [...source.matchAll(/^\s+(?:\w+:\s*)?(['"])(.*)\1,?$/gm)].map((match) => match[2])
    expect(strings.length).toBeGreaterThan(500)
    const developerNotes = strings.filter((text) =>
      /Tripo|Gemini|נחליף|בשלב 5|בשלב הבא|step 5|(next|later) step|will be built|יושלם בהמשך|sample model|מודל לדוגמה|call AI|קוראות ל-AI/i.test(text),
    )
    expect(developerNotes).toEqual([])
  })
})

describe('help on the home screen (note 12 of 7.12)', () => {
  it('says where to start and that the atelier is further down, in Hebrew and English', () => {
    const key = (name: 'helpHomeTitle' | 'helpHomeBody') => t(name)
    expect(key('helpHomeTitle')).toBe('מאיפה מתחילים?')
    expect(key('helpHomeBody')).toContain('התחלת עיצוב חדש')
    expect(key('helpHomeBody')).toContain('גוללים למטה')
    setLocale('en')
    expect(key('helpHomeTitle')).toBe('Where do I start?')
    expect(key('helpHomeBody')).toContain('Start a new design')
    expect(key('helpHomeBody')).toContain('Scroll down')
  })
})

describe('the collection card on the home screen is the atelier (7.12, in the meeting)', () => {
  it('the card and the home help call it the atelier, in Hebrew and English', () => {
    expect(t('fullGallery')).toBe('אטליה תכשיטים מלאה')
    expect(t('helpHomeBody')).toContain('גוללים למטה לאטליה התכשיטים')
    expect(t('helpHomeBody')).not.toContain('גלריית')
    // The home has no recent updates any more (they are in the chats, with the number on the tab).
    expect(t('helpHomeBody')).not.toContain('עדכונים')
    setLocale('en')
    expect(t('fullGallery')).toBe('Full jewelry atelier')
    expect(t('helpHomeBody')).toContain('Scroll down for the jewelry atelier')
    expect(t('helpHomeBody')).not.toContain('gallery')
    expect(t('helpHomeBody')).not.toContain('updates')
  })
})

describe('the atelier, not the marketplace (the meeting of 7.12, notes 11-12)', () => {
  it('the design buttons say "publish to the atelier" and "send to a jeweler"', () => {
    expect(t('publishMarketplace')).toBe('פרסום לאטליה')
    expect(t('orderJewelers')).toBe('העברה לצורף')
    setLocale('en')
    expect(t('publishMarketplace')).toBe('Publish to the atelier')
    expect(t('orderJewelers')).toBe('Send to a jeweler')
  })

  it('no text says marketplace, in Hebrew or in English', () => {
    const source = readFileSync(join(__dirname, '..', 'src', 'i18n', 'index.ts'), 'utf8')
    const strings = [...source.matchAll(/^\s+(?:\w+:\s*)?(['"])(.*)\1,?$/gm)].map((match) => match[2])
    expect(strings.filter((text) => /מרקטפלייס|marketplace/i.test(text))).toEqual([])
  })
})
