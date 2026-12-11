jest.mock('nativewind/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop/jsx-runtime', () => require('react/jsx-runtime'))
jest.mock('react-native-css-interop', () => ({ createInteropElement: require('react').createElement }))
jest.mock('../src/api/chat', () => ({
  getConversation: jest.fn(async () => ({ id: 'c1', blockedByMe: false })),
  reportConversation: jest.fn(async () => ({ ok: true })),
  blockConversation: jest.fn(async () => ({ blocked: true })),
  unblockConversation: jest.fn(async () => ({ blocked: false })),
}))

import { Alert, Text } from 'react-native'
import renderer, { act, type ReactTestRenderer } from 'react-test-renderer'
import { blockConversation, getConversation, reportConversation, unblockConversation } from '../src/api/chat'
import { ChatSafetyBar } from '../src/components/chats/ChatSafetyBar'
import { t } from '../src/i18n'
import { ApiError, knownApiErrorMessage } from '../src/lib/api'

jest.setTimeout(60_000)

const texts = (tree: ReactTestRenderer) => tree.root.findAllByType(Text).map((n) => [n.props.children].flat().join(''))
const pressText = (tree: ReactTestRenderer, label: string) =>
  tree.root.findAll((n) => typeof n.props.onPress === 'function' && n.findAll((c) => c.props.children === label).length > 0)[0].props.onPress()
const lastAlert = () => (Alert.alert as jest.Mock).mock.calls.at(-1) as [string, string, Array<{ text: string; onPress?: () => unknown }>]
const pressAlert = async (label: string) => {
  const button = lastAlert()[2].find((b) => b.text === label)
  if (!button) throw new Error(`no "${label}" in ${JSON.stringify(lastAlert())}`)
  await act(async () => {
    await button.onPress?.()
  })
}

async function open(onBlockedChange = jest.fn()) {
  let tree!: ReactTestRenderer
  await act(async () => {
    tree = renderer.create(<ChatSafetyBar conversationId="c1" onBlockedChange={onBlockedChange} />)
  })
  return { tree, onBlockedChange }
}

beforeEach(() => {
  jest.clearAllMocks()
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined)
})
afterEach(() => jest.restoreAllMocks())

describe('the chat\'s fixed note, report and block (the client\'s QA 05.08; messages 09.25, 09.44)', () => {
  it('always says not to send card details, passwords or sensitive details', async () => {
    const { tree } = await open()
    expect(texts(tree)).toContain('אין לשלוח פרטי אשראי, סיסמאות או מידע רגיש שאינו נחוץ.')
    expect(texts(tree)).toEqual(expect.arrayContaining([t('chatReport'), t('chatBlock')]))
  })

  it('reporting, once confirmed: 09.44, with blocking offered', async () => {
    const { tree, onBlockedChange } = await open()
    await act(async () => pressText(tree, t('chatReport')))
    expect(reportConversation).not.toHaveBeenCalled()
    await pressAlert(t('chatReport'))
    expect(reportConversation).toHaveBeenCalledWith('c1')
    expect(lastAlert()[1]).toBe('הדיווח התקבל וייבדק. ניתן לחסום פניות נוספות.')
    expect(lastAlert()[2].map((b) => b.text)).toEqual([t('close'), t('chatBlock')])
    await pressAlert(t('chatBlock'))
    expect(blockConversation).toHaveBeenCalledWith('c1')
    expect(onBlockedChange).toHaveBeenLastCalledWith(true)
  })

  it('blocking, once confirmed; then unblocking', async () => {
    const { tree, onBlockedChange } = await open()
    await act(async () => pressText(tree, t('chatBlock')))
    expect(blockConversation).not.toHaveBeenCalled()
    await pressAlert(t('chatBlock'))
    expect(blockConversation).toHaveBeenCalledWith('c1')
    expect(onBlockedChange).toHaveBeenLastCalledWith(true)
    expect(texts(tree)).toContain(t('chatUnblock'))
    await act(async () => pressText(tree, t('chatUnblock')))
    expect(unblockConversation).toHaveBeenCalledWith('c1')
    expect(onBlockedChange).toHaveBeenLastCalledWith(false)
  })

  it('a conversation already blocked opens blocked', async () => {
    ;(getConversation as jest.Mock).mockResolvedValueOnce({ id: 'c1', blockedByMe: true })
    const { tree, onBlockedChange } = await open()
    expect(onBlockedChange).toHaveBeenLastCalledWith(true)
    expect(texts(tree)).toContain(t('chatUnblock'))
  })

  it('a message the other side blocked says so', () => {
    const err = new ApiError(403, '/conversations/c1/messages', JSON.stringify({ code: 'BLOCKED', message: 'x' }))
    expect(knownApiErrorMessage(err)).toBe(t('chatBlockedSend'))
  })
})
