import { Alert } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { ContactSupportScreen } from '../src/screens/shared/settings/ContactSupportScreen'
import { sendSupportRequest } from '../src/api/support'
import { ApiError } from '../src/lib/api'
import { t } from '../src/i18n'

jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }) }))
jest.mock('lucide-react-native', () => new Proxy({}, { get: (_target, key) => (key === '__esModule' ? false : () => null) }))
const mockGoBack = jest.fn()
jest.mock('@react-navigation/native', () => ({ useNavigation: () => ({ goBack: mockGoBack }) }))
jest.mock('../src/store/hooks', () => ({
  useAppSelector: (select: (state: unknown) => unknown) => select({ auth: { user: { id: 'u1', email: 'dana@example.test', firstName: 'דנה', lastName: 'לוי' } } }),
}))
jest.mock('../src/api/support', () => ({ sendSupportRequest: jest.fn(async () => ({ id: 'r1' })) }))
jest.mock('../src/components/auth/PhoneField', () => ({ PhoneField: (props: object) => require('react').createElement('PhoneField', props) }))
jest.mock('../src/components/ui/Field', () => ({ Field: (props: object) => require('react').createElement('Field', props) }))

/** Contact and support is a form the server mails (the client's notes of 17.12). */
describe('the contact form', () => {
  let alert: jest.SpyInstance
  let tree: ReactTestRenderer
  beforeEach(async () => {
    jest.clearAllMocks()
    alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
    await act(async () => {
      tree = renderer.create(<ContactSupportScreen />)
    })
  })
  afterEach(async () => {
    await act(async () => tree.unmount())
    alert.mockRestore()
  })
  const type = (label: string, value: string) => act(async () => tree.root.find((n) => n.props.label === label).props.onChangeText(value))
  const write = (value: string) => act(async () => tree.root.find((n) => n.props.testID === 'contact-message' && n.props.onChangeText).props.onChangeText(value))
  const send = () => act(async () => tree.root.find((n) => n.props.testID === 'contact-send' && n.props.onPress).props.onPress())

  it('knows the name and e-mail; sends name, phone, e-mail and the message, then goes back', async () => {
    await type(t('phone'), '050-1234567')
    await write('  הטבעת לא נשמרה ')
    await send()
    expect(sendSupportRequest).toHaveBeenCalledWith({ name: 'דנה לוי', phone: '+972501234567', email: 'dana@example.test', message: 'הטבעת לא נשמרה' })
    const [, body, buttons] = alert.mock.calls[0] as [string, string, Array<{ onPress: () => void }>]
    expect(body).toBe(t('contactSent'))
    buttons[0].onPress()
    expect(mockGoBack).toHaveBeenCalled()
  })

  it('nothing is sent without a phone and a message', async () => {
    await send()
    expect(sendSupportRequest).not.toHaveBeenCalled()
  })

  it('a refusal keeps what was typed, and too many requests are said in plain words', async () => {
    jest.mocked(sendSupportRequest).mockRejectedValueOnce(new ApiError(429, '/support/requests', '{}'))
    await type(t('phone'), '0501234567')
    await write('עזרה')
    await send()
    expect(alert.mock.calls[0][1]).toBe(t('contactTooMany'))
    expect(tree.root.find((n) => n.props.testID === 'contact-message' && n.props.onChangeText).props.value).toBe('עזרה')
    expect(mockGoBack).not.toHaveBeenCalled()
  })
})
