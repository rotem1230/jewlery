import { Alert } from 'react-native'
import { t } from '../src/i18n'
import { confirmGalleryLicense, confirmJewelerEngagement, confirmJewelerHandoff, legalBlocks } from '../src/lib/legal'

describe('the terms as the CMS publishes them', () => {
  it('keeps each block with its kind, and the anchors of the parts', () => {
    const body = {
      blocks: [
        { type: 'heading', text: 'תקנון' },
        { type: 'section', text: "חלק ב'", id: 'privacy' },
        { type: 'subheading', text: '1. מידע' },
        { type: 'item', text: '1.1. פרטים' },
        { type: 'paragraph', text: 'פסקה' },
      ],
    }
    expect(legalBlocks(body)).toEqual([
      { type: 'heading', text: 'תקנון' },
      { type: 'section', text: "חלק ב'", id: 'privacy' },
      { type: 'subheading', text: '1. מידע' },
      { type: 'item', text: '1.1. פרטים' },
      { type: 'paragraph', text: 'פסקה' },
    ])
  })

  it('an unknown kind is a paragraph, an empty block is skipped, plain text is one paragraph, nothing is null', () => {
    expect(legalBlocks({ blocks: [{ type: 'quote', text: 'x' }, { type: 'item' }, { q: 'שאלה', a: 'תשובה' }] })).toEqual([
      { type: 'paragraph', text: 'x' },
      { type: 'paragraph', text: 'שאלה\nתשובה' },
    ])
    expect(legalBlocks('טקסט')).toEqual([{ type: 'paragraph', text: 'טקסט' }])
    expect(legalBlocks({ text: 'טקסט' })).toEqual([{ type: 'paragraph', text: 'טקסט' }])
    expect(legalBlocks(null)).toBeNull()
    expect(legalBlocks({ blocks: [] })).toBeNull()
  })
})

describe('before working with a jeweler (section 5.4 of the terms)', () => {
  const answer = (pick: 'continue' | 'cancel' | 'dismiss') =>
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons, options) => {
      if (pick === 'dismiss') options?.onDismiss?.()
      else buttons?.find((button) => (pick === 'continue' ? button.style !== 'cancel' : button.style === 'cancel'))?.onPress?.()
    })

  afterEach(() => jest.restoreAllMocks())

  it('shows the disclaimer of the terms and goes on only when the user continues', async () => {
    const alert = answer('continue')
    await expect(confirmJewelerEngagement(t)).resolves.toBe(true)
    expect(alert.mock.calls[0][1]).toBe('בכפתור זה אתה מועבר להתקשרות עצמאית מול צורף חיצוני. האפליקציה אינה אחראית לתוצר הסופי, בהתאם לסעיף 5.4 בתקנון.')
  })

  it('cancelling or closing the dialog stops', async () => {
    answer('cancel')
    await expect(confirmJewelerEngagement(t)).resolves.toBe(false)
    jest.restoreAllMocks()
    answer('dismiss')
    await expect(confirmJewelerEngagement(t)).resolves.toBe(false)
  })
})

describe('before publishing (the client\'s QA 03.01, message 09.18)', () => {
  const answer = (pick: 'accept' | 'private' | 'dismiss') =>
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons, options) => {
      if (pick === 'dismiss') options?.onDismiss?.()
      else buttons?.find((button) => (pick === 'accept' ? button.style !== 'cancel' : button.style === 'cancel'))?.onPress?.()
    })

  afterEach(() => jest.restoreAllMocks())

  it('shows the licence in the client\'s words, with "אני מאשר/ת פרסום ורישיון" and "שמירה פרטית"', async () => {
    const alert = answer('accept')
    await expect(confirmGalleryLicense(t)).resolves.toBe(true)
    const [, message, buttons] = alert.mock.calls[0]
    expect(message).toBe(
      'פרסום העיצוב הופך אותו לחלק ממאגר ההשראה והשיווק של MyJewel. את/ה מעניק/ה רישיון עולמי, לא בלעדי, ללא תמלוגים וללא הגבלת זמן, לרבות פרסום, התאמה ושימוש בחומרים שיווקיים ובמצגות משקיעים. שינוי דעת, סיום מנוי או מחיקת חשבון אינם מקנים כשלעצמם זכות להסרה. זכויות מחייבות לפי דין נשמרות. הבעלות בזכויותיך אינה מועברת.',
    )
    expect(buttons?.map((b) => b.text)).toEqual(['שמירה פרטית', 'אני מאשר/ת פרסום ורישיון'])
  })

  it('keeping it private, or closing, publishes nothing', async () => {
    answer('private')
    await expect(confirmGalleryLicense(t)).resolves.toBe(false)
    jest.restoreAllMocks()
    answer('dismiss')
    await expect(confirmGalleryLicense(t)).resolves.toBe(false)
  })
})

describe('before handing a design to a jeweler (the client\'s QA 05.03, message 09.23)', () => {
  afterEach(() => jest.restoreAllMocks())

  it('names the jeweler, what is handed over and that it is not an order; "אישור העברה" or "ביטול"', async () => {
    const alert = jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((b) => b.text === 'אישור העברה')?.onPress?.()
    })
    await expect(confirmJewelerHandoff(t, { jeweler: 'סטודיו זהב', design: 'טבעת ערב' })).resolves.toBe(true)
    const [, message, buttons] = alert.mock.calls[0]
    expect(message).toBe(
      'לצורך הצעת מחיר יועברו לסטודיו זהב שמך, אזור העיצוב והעיצוב "טבעת ערב". פרטי הקשר שלך אינם מועברים לצורף: הקשר מתנהל בצ׳אט, ולאחר שתאשר/י הצעת מחיר תקבל/י את פרטי הקשר של הצורף. הפנייה אינה הזמנה.',
    )
    expect(buttons?.map((b) => b.text)).toEqual(['ביטול', 'אישור העברה'])
  })

  it('cancelling or closing hands nothing over', async () => {
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, buttons) => {
      buttons?.find((b) => b.text === 'ביטול')?.onPress?.()
    })
    await expect(confirmJewelerHandoff(t, { jeweler: 'x', design: 'z' })).resolves.toBe(false)
    jest.restoreAllMocks()
    jest.spyOn(Alert, 'alert').mockImplementation((_title, _message, _buttons, options) => options?.onDismiss?.())
    await expect(confirmJewelerHandoff(t, { jeweler: 'x', design: 'z' })).resolves.toBe(false)
  })
})
